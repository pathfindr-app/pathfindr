'use strict';
const crypto = require('node:crypto');
const Renderer = require('../render.js');
const Products = require('../product-catalog.js');
const StudioEditions = require('../studio-editions.js');
const catalog = {
  '8x10': { sku: 'GLOBAL-FAP-8X10', width: 2400, height: 3000 },
  '12x16': { sku: 'GLOBAL-FAP-12X16', width: 3600, height: 4800 },
  '18x24': { sku: 'GLOBAL-FAP-18X24', width: 5400, height: 7200 },
  '20x24': { sku: 'GLOBAL-FAP-20X24', width: 6000, height: 7200 },
  '20x28': { sku: 'GLOBAL-FAP-20X28', width: 6000, height: 8400 },
  '24x24': { sku: 'GLOBAL-FAP-24X24', width: 7200, height: 7200 },
  '24x28': { sku: 'GLOBAL-FAP-24X28', width: 7200, height: 8400 },
  '36x42': { sku: 'GLOBAL-FAP-36X42', width: 10800, height: 12600 }
};
const countries = ['US', 'GB', 'CA', 'AU', 'DE', 'FR'];
function environment(env = process.env) {
  const mode = env.PRINTS_MODE || 'disabled';
  if (!['sandbox', 'live'].includes(mode)) throw Object.assign(Error('Print ordering opens soon. Save your design in the meantime.'), { status: 503 });
  for (const key of ['PRODIGI_API_KEY', 'STRIPE_SECRET_KEY', 'PRINTS_STRIPE_WEBHOOK_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'PRINTS_ORIGIN']) if (!env[key]) throw Object.assign(Error('Print ordering is being connected. Your artwork can still be saved.'), { status: 503 });
  if ((mode === 'live') !== env.STRIPE_SECRET_KEY.startsWith('sk_live_')) throw Error('Print payment environment does not match fulfillment environment.');
  const origin = new URL(env.PRINTS_ORIGIN).origin;
  if (mode === 'live' && !origin.startsWith('https://')) throw Error('Live printing requires HTTPS.');
  return { mode, origin, base: mode === 'live' ? 'https://api.prodigi.com/v4.0' : 'https://api.sandbox.prodigi.com/v4.0' };
}
function product(size, country, format='print', frameColor='brown', paperType='fine-art') { if (!Object.hasOwn(catalog, size) || !countries.includes(country)) throw Object.assign(Error('Choose an available print size and delivery country.'), { status: 400 }); if(!['print','digital','framed','canvas'].includes(format)||!['brown','black','white','natural'].includes(frameColor))throw Object.assign(Error('Choose an available print finish.'),{status:400});if(!['fine-art','cotton'].includes(paperType)||paperType==='cotton'&&format!=='print')throw Object.assign(Error('Cotton rag is available as an unframed art print.'),{status:400});const selected={...catalog[size],sku:format==='digital'?'DIGITAL-PNG':format==='canvas'?'GLOBAL-CAN-'+size.toUpperCase():format==='framed'?'GLOBAL-CFP-'+size.toUpperCase():paperType==='cotton'?'GLOBAL-HPR-'+size.toUpperCase():catalog[size].sku,attributes:format==='framed'?{color:frameColor}:format==='canvas'?{wrap:'ImageWrap'}:{},...(format==='canvas'?{mime:'image/jpeg',extension:'jpg'}:{})}; if(format!=='digital'){const area=require('./supplier-products.cjs').printArea(selected.sku,country,selected.attributes);selected.printArea=area;if(format!=='canvas'){selected.width=area.width;selected.height=area.height;}}return selected; }
function quotePrice(quote, env = process.env) {
  const items = quote?.costSummary?.items, shipping = quote?.costSummary?.shipping;
  if (items?.currency !== 'USD' || shipping?.currency !== 'USD') throw Error('The print supplier did not return a USD quote.');
  const cost = Number(items.amount), delivery = Number(shipping.amount), multiplier = Number(env.PRINTS_MARKUP || 2.5);
  if (![cost, delivery, multiplier].every(Number.isFinite) || cost <= 0 || delivery < 0 || multiplier < 1 || multiplier > 10) throw Error('The print quote could not be validated.');
  const item = Math.ceil(cost * multiplier) * 100, shippingCents = Math.ceil(delivery * 100);
  return { item, shipping: shippingCents, total: item + shippingCents, supplierCost: Math.ceil((cost + delivery) * 100) };
}
// Discounts are calculated on the server, before tax; supplier funding is unchanged.
function applyCoupon(price, value) {
  if (value == null || value === '') return price;
  if (typeof value !== 'string' || value.length > 64) throw Object.assign(Error('Enter a valid coupon code.'), { status: 400 });
  const code = value.trim().toUpperCase();
  if (!code) return price;
  if (code === 'BESTPARENTS') {
    if (!Number.isSafeInteger(price.supplierCost) || price.supplierCost <= 0) throw Object.assign(Error('BESTPARENTS is available for physical prints only.'), { status: 400 });
    if (price.supplierCost <= price.shipping || price.supplierCost > price.total) throw Error('This print is currently unavailable at this price and destination.');
    return { ...price, item: price.supplierCost - price.shipping, total: price.supplierCost, discount: price.total - price.supplierCost, coupon: code };
  }
  const percent = code === 'MAHALO20' ? 20 : code === 'AQUAADVENTURE' ? 25 : 0;
  if (!percent) throw Object.assign(Error('That coupon code is not valid.'), { status: 400 });
  const discount = Math.round(price.item * percent / 100);
  return { ...price, item: price.item - discount, total: price.total - discount, discount, coupon: code };
}
function hash(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function recipient(session) {
  const shipping = session.collected_information?.shipping_details || session.shipping_details, a = shipping?.address;
  if (!shipping?.name || !a?.line1 || !a?.city || !a?.country || !a?.postal_code) throw Error('The paid order is missing a complete delivery address.');
  return { name: shipping.name, email: session.customer_details?.email, address: { line1: a.line1, ...(a.line2?.trim() ? { line2: a.line2.trim() } : {}), postalOrZipCode: a.postal_code, countryCode: a.country, townOrCity: a.city, ...(a.state?.trim() ? { stateOrCounty: a.state.trim() } : {}) } };
}
function fulfillmentPayload(order, session, assetUrl) {
  if (session.payment_status !== 'paid' || session.metadata?.print_order_id !== order.id || session.id !== order.stripe_session_id || session.currency !== 'usd' || session.amount_subtotal !== order.total) throw Error('Payment does not match this print order.');
  const delivery = recipient(session); if (delivery.address.countryCode !== order.country) throw Error('Delivery country does not match the print quote.');
  return { merchantReference: `pathfindr:${order.id}`, idempotencyKey: order.id, shippingMethod: 'Standard', recipient: delivery, items: [{ merchantReference: order.id, sku: order.sku, copies: 1, sizing: 'fillPrintArea', attributes: product(order.size,order.country,order.design.deliveryFormat||'print',order.design.frameColor||'brown',order.design.paperType||'fine-art').attributes, assets: [{ printArea: 'default', url: assetUrl }] }], metadata: { channel: 'pathfindr', designHash: order.design_hash } };
}
function createService({ env = process.env, fetcher = fetch, db, stripe, rasterize, loadMap, authorizeFunding, sendReceipt, sendReview, sendShipping } = {}) {
  const settings = environment(env);
  const reviewRequired = settings.mode === 'live' || env.PRINTS_REQUIRE_REVIEW === 'true';
  function controlKey(kind, order) { return crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update(kind+':'+order.id+':'+order.design_hash).digest('hex'); }
  function validKey(kind,order,key) { const expected=controlKey(kind,order);return typeof key==='string'&&/^[a-f0-9]{64}$/.test(key)&&crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(key)); }
  async function notifyOnce(session,key,send) {
    const current=await stripe.checkout.sessions.retrieve(session.id);
    if(current.metadata?.[key])return;
    await send();
    await stripe.checkout.sessions.update(session.id,{metadata:{[key]:new Date().toISOString()}});
  }

  function attributionMeta(input) {
    const out = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      if (typeof input.attribution?.[k] === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(input.attribution[k])) out[k] = input.attribution[k];
    }
    if (typeof input.attribution?.fbp === 'string' && /^[a-zA-Z0-9_.-]{1,120}$/.test(input.attribution.fbp)) out.meta_fbp = input.attribution.fbp;
    if (typeof input.attribution?.fbc === 'string' && /^[a-zA-Z0-9_.-]{1,200}$/.test(input.attribution.fbc)) out.meta_fbc = input.attribution.fbc;
    return out;
  }
  function orderContentId(order) {
    return order.design.studioEdition ? `${order.design.city}_${order.design.studioEdition}` : `${order.design.city}_${order.design.memoryLayout ? 'atlas' : 'map'}`;
  }
  async function sendMetaCapiPurchase(order, session) {
    if (settings.mode !== 'live' || !env.META_CAPI_ACCESS_TOKEN) return;
    const pixelId = env.META_PIXEL_ID || '2536987270098224';
    const amountTotal = Number(session.amount_total);
    if (!Number.isSafeInteger(amountTotal) || amountTotal <= 0 || session.currency !== 'usd') return;
    const eventId = 'print_' + hash(order.stripe_session_id || session.id).slice(0, 32);
    const email = session.customer_details?.email?.trim().toLowerCase();
    const zip = (session.collected_information?.shipping_details?.address?.postal_code || session.shipping_details?.address?.postal_code || '').trim().toLowerCase().replace(/\s+/g, '');
    const country = (session.collected_information?.shipping_details?.address?.country || session.shipping_details?.address?.country || order.country || '').trim().toLowerCase();
    const user_data = {
      ...(email ? { em: [hash(email)] } : {}),
      ...(zip ? { zp: [hash(zip)] } : {}),
      ...(country ? { country: [hash(country)] } : {}),
      ...(session.metadata?.meta_fbp ? { fbp: session.metadata.meta_fbp } : {}),
      ...(session.metadata?.meta_fbc ? { fbc: session.metadata.meta_fbc } : {}),
    };
    const body = {
      data: [{
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: 'website',
        event_source_url: `${settings.origin}/prints/receipt`,
        user_data,
        custom_data: {
          value: amountTotal / 100,
          currency: 'USD',
          content_ids: [orderContentId(order)],
          content_type: 'product',
          order_id: order.id,
        },
      }],
    };
    const res = await fetcher(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(env.META_CAPI_ACCESS_TOKEN)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw Error(`Meta CAPI HTTP ${res.status}`);
  }

  function assertAvailable(city) {
    const enabled=(env.PRINTS_LIVE_CITIES||'maui').split(',').map(s=>s.trim()).filter(Boolean);
    if(settings.mode==='live'&&!enabled.includes(city))throw Object.assign(Error('Ordering for this location is not open yet. Maui is our first release.'),{status:503});
  }
  async function prodigi(path, body) {
    if (path === '/orders' && body && settings.mode === 'live' && env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Error('Live supplier orders are disabled.');
    const response = await fetcher(`${settings.base}${path}`, { method: body ? 'POST' : 'GET', headers: { 'X-API-Key': env.PRODIGI_API_KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw Error(`Print supplier request failed (${response.status}). Please try again.`);
    return response.json();
  }
  async function quote(size, country,format='print',frameColor='brown',coupon,paperType='fine-art',edition='map',studioEditionId=null) {
    if(studioEditionId){
      const studio=StudioEditions.validateSelection({studioEdition:studioEditionId,size,deliveryFormat:format,frameColor,paperType});
      const p=product(studio.size,country,studio.deliveryFormat,studio.frameColor,studio.paperType);
      const result=await prodigi('/quotes',{shippingMethod:'Standard',destinationCountryCode:country,currencyCode:'USD',items:[{sku:p.sku,copies:1,attributes:p.attributes,assets:[{printArea:'default'}]}]});
      const match=result.quotes?.find(q=>q.shipmentMethod?.toLowerCase()==='standard');
      if(!match)throw Error('This print is currently unavailable for the selected destination.');
      const price=quotePrice(match,env);
      if(studio.deliveryFormat==='framed'){
        price.item=Math.max(price.item,studio.retailCents);
      }else{
        price.item=studio.retailCents;
        if(country==='US')price.shipping=0;
      }
      price.total=price.item+price.shipping;
      const final=applyCoupon({...price,sandbox:settings.mode==='sandbox'},coupon);
      if(final.total<price.supplierCost||(final.total===price.supplierCost&&final.coupon!=='BESTPARENTS'))throw Error('This print is currently unavailable at this price and destination.');
      return final;
    }
    if(!['map','atlas'].includes(edition))throw Object.assign(Error('Choose a valid map edition.'),{status:400});
    const digitalPrice=Products.retailCents(edition,'digital',size);
    const p=product(size,country,format,frameColor,paperType);if(format==='digital')return applyCoupon({item:digitalPrice,shipping:0,total:digitalPrice,supplierCost:0,sandbox:settings.mode==='sandbox'},coupon);
    const result = await prodigi('/quotes', { shippingMethod: 'Standard', destinationCountryCode: country, currencyCode: 'USD', items: [{ sku: p.sku, copies: 1, attributes: p.attributes, assets: [{ printArea: 'default' }] }] });
    const match = result.quotes?.find(q => q.shipmentMethod?.toLowerCase() === 'standard');
    if (!match) throw Error('This print is currently unavailable for the selected destination.');
    const price = quotePrice(match, env);
    if(format==='framed'){
      const retail = Number(env['PRINTS_RETAIL_' + size.toUpperCase()] || 0);
      if (!Number.isFinite(retail) || retail < 0) throw Error('Print retail pricing is unavailable.');
      price.item=Math.max(price.item,Math.round(retail*100),Products.retailCents(edition,'framed',size));
    }else if(format!=='canvas'){
      price.item=Products.retailCents(edition,'print',size,paperType);
      if(country==='US')price.shipping=0;
    }
    price.total=price.item+price.shipping;
    const final=applyCoupon({...price,sandbox:settings.mode==='sandbox'},coupon);
    if(final.total<price.supplierCost||(final.total===price.supplierCost&&final.coupon!=='BESTPARENTS'))throw Error('This print is currently unavailable at this price and destination.');
    return final;
  }

  async function ensureArtwork(order) {
    const existing = await db.storage.from('print-artwork').createSignedUrl(order.asset_path, 60 * 60 * 24 * 7);
    if (!existing.error) return existing.data.signedUrl;
    if (order.design?.studioEdition) throw Error('Studio print master is unavailable. Contact help@pathfindr.world before printing.');
    const map = await loadMap(order.design.city, order.design);
    if (order.design.city === 'custom' && (!order.design.mapRevision || map.revision !== order.design.mapRevision)) throw Error('Map data has changed. Contact help@pathfindr.world so we can review your artwork before production.');
    const selected=product(order.size,order.country,order.design.deliveryFormat||'print',order.design.frameColor||'brown',order.design.paperType||'fine-art');
    const artwork=await rasterize(Renderer.render(map,order.design),selected,order.design);
    const uploaded = await db.storage.from('print-artwork').upload(order.asset_path, artwork, { contentType:selected.mime||'image/png', upsert: false });
    if (uploaded.error) {
      const retry = await db.storage.from('print-artwork').createSignedUrl(order.asset_path, 60 * 60 * 24 * 7);
      if (retry.error) throw Error('Artwork could not be saved. Contact help@pathfindr.world with your payment receipt.');
      return retry.data.signedUrl;
    }
    const ready = await db.storage.from('print-artwork').createSignedUrl(order.asset_path, 60 * 60 * 24 * 7);
    if (ready.error) throw Error('Print artwork is unavailable.');
    return ready.data.signedUrl;
  }
  async function checkout(input) {
    if (!input.proofApproved || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(input.requestId || '')) throw Object.assign(Error('Review and approve your artwork before checkout.'), { status: 400 });
    if (input.studioEdition) {
      if (settings.mode === 'live' && env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Object.assign(Error('Ordering opens after final verification.'), { status: 503 });
      const studio = StudioEditions.validateSelection({ studioEdition: input.studioEdition, size: input.size, deliveryFormat: input.deliveryFormat || 'print', frameColor: input.frameColor || 'natural', paperType: input.paperType || 'fine-art' });
      assertAvailable(studio.edition.city);
      const p = product(studio.size, input.country, studio.deliveryFormat, studio.frameColor, studio.paperType);
      if (p.width !== studio.sizeSpec.width || p.height !== studio.sizeSpec.height) throw Error('Studio print dimensions do not match the verified supplier print area.');
      const design = { studioEdition: studio.edition.id, city: studio.edition.city, title: studio.edition.title, subtitle: studio.edition.region, size: studio.size, deliveryFormat: studio.deliveryFormat, frameColor: studio.frameColor, paperType: studio.paperType, legend: false, memoryLayout: false };
      const frozen = JSON.stringify(design), id = input.requestId, token = crypto.createHmac('sha256', env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:' + input.requestId).digest('hex');
      const price = await quote(studio.size, input.country, studio.deliveryFormat, studio.frameColor, input.coupon, studio.paperType, 'map', studio.edition.id);
      const order = { id, token_hash: hash(token), design, design_hash: hash(frozen), size: studio.size, sku: p.sku, country: input.country, total: price.total, item_total: price.item, shipping_total: price.shipping, supplier_budget: price.supplierCost, mode: settings.mode, status: 'awaiting_payment', asset_path: studio.assetPath };
      const inserted = await db.from('print_orders').insert(order); if (inserted.error) throw Error('This checkout could not be reserved. Please try again.');
      const session = await stripe.checkout.sessions.create({
        mode: 'payment', client_reference_id: id,
        branding_settings: { display_name: 'Pathfindr Prints', background_color: '#f5eee3', button_color: '#30473e', font_family: 'lora', border_style: 'rectangular' },
        metadata: { product_type: 'pathfindr_print', print_order_id: id, studio_edition: studio.edition.id, ...(price.coupon ? { coupon_code: price.coupon, discount_cents: String(price.discount) } : {}), ...attributionMeta(input) },
        line_items: [
          { price_data: { currency: 'usd', unit_amount: price.item, product_data: { tax_code: 'txcd_99999999', name: `Pathfindr · ${studio.edition.title} · ${studio.deliveryFormat === 'framed' ? 'Framed print' : 'Art print'} · ${studio.sizeSpec.label}`, description: studio.deliveryFormat === 'framed' ? `Classic wood frame in ${studio.frameColor}. No mat. Acrylic glazing.` : studio.paperType === 'cotton' ? 'Unframed Hahnemühle Photo Rag print. 308 gsm, 100% cotton.' : 'Unframed enhanced matte fine art print. 200 gsm.', ...(price.coupon ? { metadata: { coupon_code: price.coupon } } : {}) } }, quantity: 1 },
          ...(price.shipping ? [{ price_data: { currency: 'usd', unit_amount: price.shipping, product_data: { name: 'Standard print delivery', tax_code: 'txcd_92010001' } }, quantity: 1 }] : [])
        ],
        billing_address_collection: 'required',
        shipping_address_collection: { allowed_countries: [input.country] },
        automatic_tax: { enabled: true },
        success_url: `${settings.origin}/prints/receipt?id=${id}&token=${token}`,
        cancel_url: `${settings.origin}/prints/studio?edition=${encodeURIComponent(studio.edition.id)}&checkout=cancelled`,
        expires_at: Math.floor(Date.now() / 1000) + 1800
      }, { idempotencyKey: `print-checkout:${id}` });
      const updated = await db.from('print_orders').update({ stripe_session_id: session.id }).eq('id', id);
      if (updated.error) { await stripe.checkout.sessions.expire(session.id); throw Error('Checkout could not be saved. No payment has been taken.'); }
      return { url: session.url, orderId: id, token };
    }
    if (settings.mode === 'live' && (input.design?.deliveryFormat==='digital'?env.PRINTS_ALLOW_DIGITAL_ORDERS:env.PRINTS_ALLOW_LIVE_ORDERS) !== 'true') throw Object.assign(Error('Ordering opens after final verification.'), { status: 503 });
    const design = Renderer.normalize(input.design);
    // The owner will stamp source credits by hand. Keep this preset out of
    // direct-to-customer supplier fulfillment until that handoff is arranged.
    const productHold=Products.checkoutHold(Products.editionForDesign(design),design.deliveryFormat);if(productHold)throw Object.assign(Error(productHold),{status:503});
    if(settings.mode==='live'&&design.deliveryFormat==='canvas'&&env.PRINTS_ALLOW_CANVAS_ORDERS!=='true')throw Object.assign(Error('Wrapped canvas ordering opens after canvas sample verification.'),{status:503});
    assertAvailable(design.city);
    const p = product(design.size, input.country,design.deliveryFormat,design.frameColor,design.paperType);
    if(design.legend&&design.markers.some(m=>!Renderer.placeHeadingFits(m.label)))throw Object.assign(Error('Shorten a place heading before checkout so it fits without shrinking.'),{status:400});
    if(design.legend&&design.memoryLayout&&design.markers.some(m=>Renderer.memoryCopyFit(m.description,m.note,design.markers.length).overflow))throw Object.assign(Error('Shorten the places text to fit your artwork before checkout.'),{status:400});
    const frozen = JSON.stringify(design), id = input.requestId, token = crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:'+input.requestId).digest('hex');
    // Custom maps must be checked before payment because the live map source can change.
    if (design.city === 'custom') {
      const map = await loadMap(design.city, design);
      if (!design.mapRevision || map.revision !== design.mapRevision) throw Error('Map data has changed. Reopen the place and review the updated artwork before checkout.');
    }
    const price = await quote(design.size, input.country,design.deliveryFormat,design.frameColor,input.coupon,design.paperType,design.legend&&design.memoryLayout?'atlas':'map');
    const order = { id, token_hash: hash(token), design, design_hash: hash(frozen), size: design.size, sku: p.sku, country: input.country, total: price.total, item_total: price.item, shipping_total: price.shipping, supplier_budget: design.deliveryFormat==='digital'?null:price.supplierCost, mode: settings.mode, status: 'awaiting_payment', asset_path: `${id}/artwork.${p.extension||'png'}` };
    const inserted = await db.from('print_orders').insert(order); if (inserted.error) throw Error('This checkout could not be reserved. Please try again.');
    const session = await stripe.checkout.sessions.create({
      // Checkout selects eligible payment methods from Stripe Dashboard settings.
      mode: 'payment', client_reference_id: id,
      branding_settings:{display_name:'Pathfindr Prints',background_color:'#f5eee3',button_color:'#30473e',font_family:'lora',border_style:'rectangular'},
      metadata: { product_type: 'pathfindr_print', print_order_id: id, ...(price.coupon?{coupon_code:price.coupon,discount_cents:String(price.discount)}:{}), ...attributionMeta(input) },
      line_items: [
        {price_data:{currency:'usd',unit_amount:price.item,product_data:{tax_code:design.deliveryFormat==='digital'?'txcd_10505001':'txcd_99999999',name:`Pathfindr · ${design.title} · ${design.deliveryFormat==='digital'?'Digital artwork':design.deliveryFormat==='framed'?'Framed print':design.deliveryFormat==='canvas'?'Wrapped canvas':'Art print'} · ${Renderer.sizes[design.size].label}`,description:design.deliveryFormat==='digital'?'High-resolution PNG artwork. Personal use.':design.deliveryFormat==='canvas'?'38 mm stretched canvas. Solid palette-colored edges keep the full artwork on the front. No outer frame.':design.deliveryFormat==='framed'?`Classic wood frame in ${design.frameColor}. No mat. Acrylic glazing.`:design.paperType==='cotton'?'Unframed Hahnemühle Photo Rag print. 308 gsm, 100% cotton.':'Unframed fine art matte print.',...(price.coupon?{metadata:{coupon_code:price.coupon}}:{})}},quantity:1},
        ...(price.shipping?[{price_data:{currency:'usd',unit_amount:price.shipping,product_data:{name:'Standard print delivery',tax_code:'txcd_92010001'}},quantity:1}]:[])
      ],
      billing_address_collection:'required',
      ...(design.deliveryFormat==='digital'?{}:{shipping_address_collection:{allowed_countries:[input.country]}}),
      automatic_tax: { enabled: true },
      success_url: `${settings.origin}/prints/receipt?id=${id}&token=${token}`, cancel_url: `${settings.origin}/prints/builder?island=${encodeURIComponent(design.city)}&product=${design.atlasPreset?'curated':design.memoryLayout?'atlas':'map'}${/^[a-f0-9-]{36}$/.test(input.draftId||'')?'&draft='+input.draftId:''}&checkout=cancelled`,
      expires_at: Math.floor(Date.now() / 1000) + 1800
    }, { idempotencyKey: `print-checkout:${id}` });
    const updated = await db.from('print_orders').update({ stripe_session_id: session.id }).eq('id', id);
    if (updated.error) { await stripe.checkout.sessions.expire(session.id); throw Error('Checkout could not be saved. No payment has been taken.'); }
    return { url: session.url, orderId: id, token };
  }
  async function fulfill(session, { approved = false } = {}) {
    if (session.metadata?.product_type !== 'pathfindr_print' || session.payment_status !== 'paid') return { skipped: true };
    const result = await db.from('print_orders').select('*').eq('id', session.metadata.print_order_id).single(); if (result.error || !result.data) throw Error('Print order not found.');
    const order = result.data;
    if(settings.mode==='live'&&order.design.deliveryFormat==='canvas'&&env.PRINTS_ALLOW_CANVAS_ORDERS!=='true')throw Object.assign(Error('Canvas production is awaiting sample verification.'),{status:503});
    if (order.mode !== settings.mode) throw Error('Order environment mismatch.');
    if(order.design.deliveryFormat==='digital'){
      if(session.id!==order.stripe_session_id||session.currency!=='usd'||session.amount_subtotal!==order.total)throw Error('Payment does not match this digital order.');
      const already=order.status==='submitted';
      if(!already){await ensureArtwork(order);const saved=await db.from('print_orders').update({status:'submitted',paid_at:new Date().toISOString()}).eq('id',order.id);if(saved.error)throw Error('Digital payment could not be recorded.');}
      if(sendReceipt){const token=crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:'+order.id).digest('hex');await sendReceipt({to:session.customer_details?.email,id:order.id,url:`${settings.origin}/prints/receipt?id=${order.id}&token=${token}`,title:order.design.title,summary:`${order.design.memoryLayout?'Personal atlas':'Island map'} · ${Renderer.sizes[order.size]?.label||order.size} · ${Renderer.themes[order.design.theme]?.name||order.design.theme} · ${order.design.deliveryFormat||'print'}${order.design.deliveryFormat==='framed'?' · '+order.design.frameColor+' frame':''}${order.design.deliveryFormat==='canvas'?' · 38 mm canvas · Solid palette-colored edges':order.design.deliveryFormat==='digital'?'':' · '+(order.design.paperType==='cotton'?'Cotton rag':'Fine art matte')}`,sandbox:settings.mode==='sandbox'});}
      return already?{duplicate:true}:{fulfilled:true,digital:true};
    }
    async function physicalReceipt(waiting=false){if(sendReceipt){const token=crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:'+order.id).digest('hex');const editionLabel=order.design.studioEdition?'Studio geology edition':order.design.memoryLayout?'Personal atlas':'Island map';const sizeLabel=Renderer.sizes[order.size]?.label||StudioEditions.sizeLabel(order.size)||order.size;const themeLabel=order.design.studioEdition?'Archival relief':(Renderer.themes[order.design.theme]?.name||order.design.theme);await sendReceipt({to:session.customer_details?.email,id:order.id,url:`${settings.origin}/prints/receipt?id=${order.id}&token=${token}`,title:order.design.title,summary:`${editionLabel} · ${sizeLabel} · ${themeLabel} · ${order.design.deliveryFormat||'print'}${order.design.deliveryFormat==='framed'?' · '+order.design.frameColor+' frame':''}${order.design.deliveryFormat==='canvas'?' · 38 mm canvas · Solid palette-colored edges':order.design.deliveryFormat==='digital'?'':' · '+(order.design.paperType==='cotton'?'Cotton rag':'Fine art matte')}`,sandbox:settings.mode==='sandbox',physical:true,waiting});}}
    if (order.prodigi_order_id) { if(!reviewRequired)await physicalReceipt(); return { duplicate: true }; }
    fulfillmentPayload(order,session,'pending-artwork');
    const assetUrl = await ensureArtwork(order);
    const payload = fulfillmentPayload(order, session, assetUrl);
    // Retries (including concurrent webhooks) always reuse Prodigi's permanent idempotency key.
    const status = await db.from('print_orders').update({ status: 'paid', paid_at: order.paid_at || new Date().toISOString() }).eq('id', order.id).is('prodigi_order_id',null); if (status.error) throw Error('Payment state could not be persisted.');
    if (settings.mode === 'live' && env.META_CAPI_ACCESS_TOKEN) {
      try { await notifyOnce(session, 'pf_meta_capi', () => sendMetaCapiPurchase(order, session)); }
      catch (e) { console.error('Meta CAPI purchase event failed (non-blocking):', e.message); }
    }
    if (reviewRequired && !approved) {
      if(!sendReceipt||!sendReview)throw Error('Order review notifications are not configured.');
      await notifyOnce(session,'pf_receipt',()=>physicalReceipt(true));
      await notifyOnce(session,'pf_review',()=>sendReview({id:order.id,title:order.design.title,size:order.size,sandbox:settings.mode==='sandbox',url:`${settings.origin}/prints/order-review#id=${order.id}&key=${controlKey('review',order)}`}));
      return { awaitingReview:true };
    }
    payload.callbackUrl=`${settings.origin}/api/print-shipping?id=${order.id}&key=${controlKey('shipping',order)}`;
    try {
      if (settings.mode === 'live') {
        if (env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Error('Live supplier orders are disabled.');
        if (!authorizeFunding) throw Error('Order funding controls are not configured.');
        await authorizeFunding(order);
      }
      const response = await prodigi('/orders', payload); if (!response.order?.id) throw Error('Print supplier returned no order ID.');
      const saved = await db.from('print_orders').update({ status: response.outcome?.toLowerCase() === 'createdwithissues' ? 'needs_attention' : 'submitted', prodigi_order_id: response.order.id }).eq('id', order.id);
      if (saved.error) throw Error('Supplier order could not be recorded.');
      if(!reviewRequired)await physicalReceipt();
      return { fulfilled: true };
    } catch (e) { await db.from('print_orders').update({ status: 'needs_attention' }).eq('id', order.id).is('prodigi_order_id', null); throw e; }
  }
  async function status(input) {
    if (!/^[\da-f-]{36}$/i.test(input.id || '') || !/^[\da-f]{64}$/i.test(input.token || '')) throw Object.assign(Error('Order not found.'), { status: 404 });
    const result = await db.from('print_orders').select('*').eq('id', input.id).eq('token_hash', hash(input.token)).single(); if (!result.data) throw Object.assign(Error('Order not found.'), { status: 404 });
    const order = result.data;
    if(settings.mode==='live'&&order.design.deliveryFormat==='canvas'&&env.PRINTS_ALLOW_CANVAS_ORDERS!=='true')throw Object.assign(Error('Canvas production is awaiting sample verification.'),{status:503});
    let tracking=[],supplierStage=null;
    let message = { preparing: 'Your artwork is being prepared.', awaiting_payment: 'Payment has not been confirmed. If you just paid, refresh in a moment.', paid: 'Payment received. We’re checking your artwork before printing. We’ll email you when it ships.', needs_attention: 'Payment received. Your print needs a studio review. Contact help@pathfindr.world with your payment receipt.', submitted: 'Payment received. Your print has been submitted to our production partner.' }[order.status] || 'Your order is being reviewed.';
    if(order.prodigi_order_id){try{const latest=await prodigi(`/orders/${encodeURIComponent(order.prodigi_order_id)}`);supplierStage=latest.order?.status?.stage;
      tracking=(latest.order?.shipments||[]).map(s=>{let url=null;try{const parsed=new URL(s.tracking?.url);if(parsed.protocol==='https:')url=parsed.href;}catch{}return {status:s.status||'',url,number:s.tracking?.number||''};});
      if(tracking.some(s=>s.status==='Shipped'))message='Your print has shipped. Follow the carrier link below when tracking is available.';
      else if(supplierStage==='Complete')message='Production is complete. Tracking is shown below when supplied by the carrier.';
      if(supplierStage==='Cancelled')message='Production was cancelled. Contact us to confirm your refund status.';
    }catch{/* The saved order remains available if supplier tracking is temporarily unavailable. */}}

    if (order.mode === 'sandbox') message = `TEST ORDER — no physical print will be produced. ${message}`;
    let purchase=null,artworkUrl=null,receiptUrl=null;
    if(order.mode==='live'&&order.stripe_session_id){
      try{
        const session=await stripe.checkout.sessions.retrieve(order.stripe_session_id,{expand:['payment_intent.latest_charge']});
        const charge=session.payment_intent?.latest_charge;
        if(session.livemode===true&&session.payment_status==='paid'&&session.client_reference_id===order.id&&session.metadata?.print_order_id===order.id&&charge&&charge.paid===true&&!charge.refunded&&!charge.disputed&&!charge.amount_refunded&&Number.isSafeInteger(session.amount_total)&&session.amount_total>0&&session.currency==='usd'){
          try{const signed=await db.storage.from('print-artwork').createSignedUrl(order.asset_path,300);if(!signed.error)artworkUrl=signed.data.signedUrl;}catch{}
          if(charge.receipt_url?.startsWith('https://'))receiptUrl=charge.receipt_url;
          purchase={eventId:'print_'+hash(order.stripe_session_id).slice(0,32),value:session.amount_total/100,currency:'USD',content_ids:[orderContentId(order)]};
        }
      }catch{ /* Receipt stays usable if advertising measurement cannot be verified. */ }
    }
    if(order.design.deliveryFormat==='digital'&&order.status==='submitted')message='Your digital artwork is ready to download.';return { status: order.status, message, digital:order.design.deliveryFormat==='digital',ready:order.status==='submitted'||Boolean(order.paid_at),purchase,artworkUrl,receiptUrl,tracking,supplierStage,summary:{island:order.design.title,edition:order.design.studioEdition?'Studio geology edition':order.design.memoryLayout?'Personal atlas':'Island map',size:Renderer.sizes[order.size]?.label||StudioEditions.sizeLabel(order.size)||order.size,palette:order.design.studioEdition?'Archival relief':(Renderer.themes[order.design.theme]?.name||order.design.theme),format:order.design.deliveryFormat||'print',paper:order.design.paperType||'fine-art',frame:order.design.deliveryFormat==='framed'?order.design.frameColor:null,totalBeforeTax:order.total,currency:'USD'} };
  }
  async function download(input){
    const state=await status(input);if(!state.ready)throw Object.assign(Error('Your paid artwork is not ready.'),{status:403});
    const result=await db.from('print_orders').select('*').eq('id',input.id).eq('token_hash',hash(input.token)).single();
    const paid=await stripe.checkout.sessions.retrieve(result.data.stripe_session_id,{expand:['payment_intent.latest_charge']});const charge=paid.payment_intent?.latest_charge;if(paid.payment_status!=='paid'||!charge||charge.refunded||charge.disputed||charge.amount_refunded>0)throw Object.assign(Error('This payment is not eligible for a download. Contact help@pathfindr.world.'),{status:403});
    const ext=result.data.asset_path?.endsWith('.jpg')||result.data.design.deliveryFormat==='canvas'?'jpg':'png';
    const asset=await db.storage.from('print-artwork').createSignedUrl(result.data.asset_path,300,{download:`pathfindr-${result.data.design.studioEdition||result.data.design.city}-${result.data.size}-${result.data.id}.${ext}`});if(asset.error)throw Error('Download temporarily unavailable.');return{url:asset.data.signedUrl};
  }

  async function controlledOrder(input,kind) {
    if(!input||!/^[a-f0-9-]{36}$/i.test(input.id||''))throw Object.assign(Error('Invalid order link.'),{status:403});
    const result=await db.from('print_orders').select('*').eq('id',input.id).single();const order=result.data;
    if(result.error||!order||order.mode!==settings.mode||!validKey(kind,order,input.key))throw Object.assign(Error('Invalid order link.'),{status:403});
    return order;
  }
  async function reviewOrder(input) {
    const order=await controlledOrder(input,'review');
    if(!order.paid_at||order.design.deliveryFormat==='digital')throw Object.assign(Error('This order is not awaiting print review.'),{status:409});
    const session=await stripe.checkout.sessions.retrieve(order.stripe_session_id,{expand:['payment_intent.latest_charge']});
    const charge=session.payment_intent?.latest_charge;
    if(session.payment_status!=='paid'||!charge||charge.refunded||charge.disputed||charge.amount_refunded>0)throw Object.assign(Error('Payment is refunded, disputed, or unpaid. Do not print.'),{status:409});
    fulfillmentPayload(order,session,'review');
    if(input.action==='approve') {
      if(input.confirmed!==true)throw Object.assign(Error('Confirm the artwork before printing.'),{status:400});
      const asset=await db.storage.from('print-artwork').createSignedUrl(order.asset_path,300);if(asset.error)throw Error('Saved artwork is unavailable. Do not print.');
      await stripe.checkout.sessions.update(session.id,{metadata:{pf_approved_at:new Date().toISOString(),pf_approved_design:order.design_hash}});
      return fulfill(session,{approved:true});
    }
    const asset=await db.storage.from('print-artwork').createSignedUrl(order.asset_path,300);if(asset.error)throw Error('Saved artwork is unavailable.');
    return {id:order.id,title:order.design.title,size:order.size,finish:order.design.deliveryFormat,paper:order.design.paperType,frame:order.design.frameColor,status:order.status,submitted:!!order.prodigi_order_id,artwork:asset.data.signedUrl,customer:recipient(session),total:session.amount_total,currency:session.currency};
  }
  async function shipment(input) {
    const order=await controlledOrder(input,'shipping');if(!order.prodigi_order_id)throw Error('Supplier submission is still being recorded. Retry.');
    const result=await prodigi('/orders/'+encodeURIComponent(order.prodigi_order_id));const remote=result.order;
    if(!remote||remote.id!==order.prodigi_order_id)throw Error('Supplier order mismatch.');
    const shipped=(remote.shipments||[]).filter(s=>s.status==='Shipped'&&s.id);
    if(!shipped.length)return {pending:true};
    if(!sendShipping)throw Error('Shipping email is not configured.');
    const session=await stripe.checkout.sessions.retrieve(order.stripe_session_id);
    for(const item of shipped){let tracking;try{const url=new URL(item.tracking?.url);if(url.protocol==='https:')tracking=url.href;}catch{}
      await notifyOnce(session,'pf_ship_'+hash(item.id).slice(0,16),()=>sendShipping({id:order.id,shipmentId:item.id,to:session.customer_details?.email,title:order.design.title,tracking,number:item.tracking?.number,sandbox:settings.mode==='sandbox'}));
    }
    return {checked:true};
  }
  return { quote, checkout, fulfill, status, download, assertAvailable, reviewOrder, shipment };
}
module.exports = { applyCoupon, product, catalog, countries, environment, quotePrice, fulfillmentPayload, createService, hash };
