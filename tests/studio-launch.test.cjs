'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {validate}=require('../scripts/lib/studio-launch.cjs');
const seed=()=>JSON.parse(JSON.stringify(require('../studio/launch.json')));
test('unknown metrics remain null and publication requires evidence',()=>{let d=seed();assert.equal(validate(d).posts[0].reach,null);d.posts[0].status='published';assert.throws(()=>validate(d),/URL and date/);});
test('rejects unsourced metrics, unsafe URLs and duplicate channels',()=>{let d=seed();d.ads.spend=20;assert.throws(()=>validate(d),/window and source/);d=seed();d.posts[0].url='javascript:alert(1)';assert.throws(()=>validate(d));d=seed();d.posts[1]=d.posts[0];assert.throws(()=>validate(d),/channel/);});
test('accepts sourced zero and real metrics without confusing missing values',()=>{let d=seed();Object.assign(d.ads,{spend:0,clicks:0,source:'Meta export',window:'Oct 4, 2026'});const v=validate(d);assert.equal(v.ads.spend,0);assert.equal(v.ads.revenue,null);});
