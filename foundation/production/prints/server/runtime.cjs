'use strict';
const { createClient } = require('@supabase/supabase-js');
const Stripe = require('stripe');
const sharp = require('sharp');
const { environment, createService } = require('./commerce.cjs');
const maps = { ...require('./edition-maps.cjs'), oahu: () => require('../data/oahu.json'), kauai: () => require('../data/kauai.json'), hawaii: () => require('../data/hawaii.json'), molokai: () => require('../data/molokai.json'), lanai: () => require('../data/lanai.json'), niihau: () => require('../data/niihau.json'), kahoolawe: () => require('../data/kahoolawe.json'), maui: () => require('../data/maui.json'), miami: () => require('../data/miami.json'), paris: () => require('../data/paris.json') };
function runtime() {
  const settings = environment();
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const service = createService({ db, stripe, sendReceipt:require('./mail.cjs').sendReceipt, sendReview:require('./mail.cjs').sendReview, sendShipping:require('./mail.cjs').sendShipping, authorizeFunding: require('./funding.cjs').createFunding({db}), loadMap: async (city, design) => city === 'custom' ? require('./places.cjs').map(design.location) : maps[city](), rasterize: (svg, product) => { const image=sharp(Buffer.from(svg), { limitInputPixels: 50_000_000 }).resize(product.width, product.height).withMetadata({ density: 300 });return (product.mime==='image/jpeg'?image.flatten({background:'#ffffff'}).jpeg({quality:100,chromaSubsampling:'4:4:4'}):image.png()).toBuffer(); } });
  return { settings, db, stripe, service };
}
module.exports = { runtime };
