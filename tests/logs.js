'use strict';
// Dependency-free log plotting regression. Run with node tests/logs.js.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = name=>fs.readFileSync(__dirname+'/../public/assets/'+name+'.js','utf8');
const { LogPlots:m, logChart, ImportModel:im }=vm.runInNewContext(source('logs')+'\n'+source('importer')+
  '\n({LogPlots,logChart,ImportModel})',{esc:String,fmt:String,sig:String,window:{addEventListener(){}}});
const ids=fs.readFileSync(__dirname+'/../src/Bulk.php','utf8').split('const LOG_TYPES=[')[1].split('];')[0].match(/[a-z]+/g);
assert.deepEqual(ids,Object.keys(m.types));
const headers=['MD (ft)','Vendor_1 (ohm.m)','vendor_2 (ohm.m)','RHOB (g/cm³)','NPHI (%)'];
const cols=headers.map(h=>im.column('logs',h));
cols[1].main=cols[2].main='deep';
const {payload}=im.prepare('logs',cols,[['4000','1','10','2.4','21'],['4001','0','100','2.45','18']],
  {field:1, policy:'insert', fixedWell:5, logName:'A'});
assert.equal(payload.types.VENDOR_1,payload.types.VENDOR_2);
assert.equal(payload.rows[0].values.VENDOR_2,10);
const list=m.curves(payload);
const panel=m.preset(list,'triple');
assert.equal(panel.length,4);
assert.equal(panel[0].track,panel[1].track);
const axis=m.axis(panel[0],payload.rows);
assert.equal(axis.scale,'log'); assert.equal(axis.dropped,1); assert.equal(axis.at(0),null);
assert.ok(Math.abs((axis.at(10)-axis.at(1))-(axis.at(100)-axis.at(10)))<1e-12);
assert.equal(m.axis(list[3],payload.rows).left,45);
assert.equal(m.axis(list[2],payload.rows).left,1.95);
assert.equal(m.defaults('RT','deep','mV').scale,'linear');
assert.equal(m.valid({...panel[0],left:0,right:10}),false);
assert.equal(m.valid({...panel[0],left:10,right:1}),true);
const t=m.save('Repeat',panel);
assert.ok(!JSON.stringify(t).includes('4000'));
const refit=m.restore(t.axes,m.curves({units:{ILD:'ohm.m',VENDOR_1:'ohm.m',TNPH:'v/v'},types:{VENDOR_1:'deep'}}));
assert.equal(refit.missing,1);assert.equal(refit.reset,1);
assert.equal(refit.selected[0].code,'VENDOR_1');assert.equal(refit.selected[1].code,'ILD');
const plot=logChart(payload.rows,panel,1,'ft',0);
assert.ok(plot.includes('Nonpositive values omitted') && plot.includes('VENDOR_2') && !plot.includes('NaN'));
console.log('Well log main types, log axes, overlays and template rematching passed.');
