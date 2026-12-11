'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const A=require('../scripts/lib/print-artwork.cjs');
test('marketing uses supplier renders with current canonical artwork and matching destinations',async()=>{
 const registry=require('../scripts/lib/supplier-media.cjs').check();
 for(const name of ['frame-natural.jpg','frame-black.jpg','frame-white.jpg','frame-brown.jpg','paper-matte.jpg','paper-cotton.jpg','maui-moss-atlas-canvas-angled.jpg','maui-moss-atlas-canvas-headon.jpg','maui-moss-atlas-canvas-corner.jpg'])assert.ok(registry.media.some(m=>m.path.endsWith('/'+name)),name+' must have verified provenance');
 const campaign=require('../output/maui-memories-carousel-v1/cards.json');
 assert.deepEqual(campaign.cards.map(c=>c.theme),['moss','rosewood','linen','clay']);
 assert.deepEqual(campaign.cards.map(c=>c.format),['framed','print','framed','print']);
 for(const card of campaign.cards){
  const item=registry.media.find(i=>i.artwork&&i.artwork.startsWith(card.theme==='clay'?'terracotta':card.theme)&&i.sku===(card.format==='framed'?'GLOBAL-CFP-18X24':'GLOBAL-FAP-18X24'));
  assert.ok(item,card.id+' supplier source');
  const expected=await sharp(path.join(A.root,item.path)).raw().toBuffer(),actual=await sharp(path.join(A.root,'output/maui-memories-carousel-v1',card.image)).raw().toBuffer();assert.deepEqual(actual,expected,card.id+' must not be composited or retouched');
  const url=new URL(card.url);assert.equal(url.searchParams.get('format'),card.format);assert.equal(url.searchParams.get('theme'),card.theme);
 }
 assert.equal(campaign.canvasImages.length,3);
 assert.ok(campaign.canvasImages.every(i=>i.size==='18x24'&&i.image.startsWith('/prints/assets/supplier/')));
});
