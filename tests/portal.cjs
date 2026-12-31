'use strict';
// Run from the checkout root. The public catalog works locally without a web server.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({viewport:{width:1330,height:1000},acceptDownloads:true});
 p.setDefaultTimeout(5000);
 const errors=[],external=[];
 p.on('request',x=>{if(x.url().startsWith('http'))external.push(x.url())});p.on('pageerror',e=>errors.push(e.message));
 await p.goto(pathToFileURL('portal/oil-pixels-app-store-v3.html').href+'?lang=en');
 assert.equal(await p.locator('article').count(),17);

 const download=async sel=>{const [d]=await Promise.all([p.waitForEvent('download'),p.click(sel)]);return fs.readFileSync(await d.path());};
 for(const name of ['automated-pta','production-check','well-drawdown','pore-volume']){
 const bytes=await download('[data-download="'+name+'"]');assert.deepEqual(bytes,fs.readFileSync('public/samples/'+name+'.opmodule.json'));
 }
 await p.click('#about');assert.equal(await p.locator('#info').isVisible(),true);
 const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync('public/samples/automated-pta.opmodule.json')).digest('hex');
 assert.ok((await p.innerText('#hash')).includes(hash));await p.click('#close');
 await p.selectOption('#access','install');assert.equal(await p.locator('article').count(),4);
 await p.check('[value="automated-pta"]');await p.click('#lang');await p.selectOption('#access','core');await p.fill('#search','caracterizacion');assert.equal(await p.locator('article').count(),1);
 await p.check('[value="eos-pvt-lab"]');
 const bundle=JSON.parse(await download('#bundle'));assert.equal(bundle.modules.length,2);
 assert.equal(bundle.modules.find(x=>x.manifest.id==='automated-pta').package.models.length,38);
 await p.click('#clear');assert.ok(await p.locator('#bundle').isDisabled());
 await p.fill('#search','xxx-none');await p.click('#reset');assert.equal(await p.locator('article').count(),17);
 for(const width of [375,320]){
 await p.setViewportSize({width,height:870});
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));await p.click('#about');assert.ok(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth));await p.click('#close');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('Passed desktop/mobile, bilingual search, filters, exact downloads, manifest and bundle with no network.');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
