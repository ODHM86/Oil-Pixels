'use strict';
// Run with node tests/production13.js. No database or browser required.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const read = (file) => fs.readFileSync(path.join(__dirname,'../public/assets/',file+'.js'),'utf8');
const app = read('app');
const math = app.slice(app.indexOf('const fmt ='),app.indexOf('const obj ='));
const graph = app.slice(app.indexOf('function roundMax('),app.indexOf('function statusCard('));
const engineering = read('engineering').split('let engineeringDisplay')[0];
const io = { addEventListener() {} };
const code = [math,graph,engineering,read('workspace'),read('importer'),
  '({ productionBuckets, operationUnits, productionHeaders, productionValues, ImportModel, chart })'].join('\n');
const { productionBuckets, operationUnits, productionHeaders, productionValues, ImportModel, chart } =
  vm.runInNewContext(code,{ window:io, document:io, guard:f=>f, esc:String, $:()=>({}) });
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' ≠ '+b);
const rows = [
  {day:'2023-12-31',oil:1,water:1,gas:0,whp:null},
  {day:'2024-01-01',oil:100,water:0,gas:50,whp:100,whp_n:1},
  {day:'2024-01-06',oil:300,water:100,gas:450,whp:200,whp_n:3},
  {day:'2024-01-22',oil:0,water:0,gas:4,whp:null},
  {day:'2024-02-29',oil:2,water:1,gas:0,whp:null},
];
const bins = (interval) => productionBuckets(rows,'2023-12-31','2024-02-29',interval);
assert.equal(bins('day').length,61);
const week = bins('week');
assert.equal(week[0].end, '2023-12-31');
assert.equal(week[1].day, '2024-01-01');
assert.equal(week[1].end, '2024-01-07');
assert.equal(week[1].values.oil,400);
assert.equal(week[1].values.gor,1250);
assert.equal(week[1].values.wcut,20);
assert.equal(week[1].values.whp,175);
assert.equal(week[2].values,null);
assert.equal(week[4].values.wcut,null);
assert.equal(week[4].values.gor,null);
assert.equal(bins('month')[1].values.gas,504);
assert.equal(bins('year')[1].values.np,403);
assert.equal(bins('year')[1].end,'2024-02-29');
assert.equal(productionBuckets([], '1900-01-01','2099-12-31','day').length,73049);
assert.equal(productionBuckets([], '2099-12-31','2099-12-31','day').length,1);
const metric = operationUnits(true);
for (const k of ['tvd','md','tubing_id','api','gas_sg','pr','pi','rsb','temp_f','oil','gas','water','whp']) {
  near(metric.base(k,metric.show(k,123.456)),123.456);
}
near(metric.show('temp_f',32),0);
near(metric.show('gas',1),28.316846592);
near(metric.show('oil',1),.158987294928);
assert.equal(metric.show('whp',null),null);
assert.equal(operationUnits(false).unit('water',true),'bbl');
const headers = productionHeaders(metric);
const sample = {well:'A',day:'2024-01-02',oil:100,gas:200,water:10,hours:8,whp:100};
const prepare = (multiplier) => ImportModel.prepare('production',
  headers.map(h=>ImportModel.column('production',h)), [productionValues(sample,metric)], {field:1,multiplier});
const scaled = prepare(1000);
assert.equal(scaled.errors.length,0);
const first = scaled.payload.rows[0];
for (const k of ['oil','gas','water']) near(first[k],1000*sample[k]);
near(first.gor,2000);
near(first.whp,100);
near(first.hours,8);
near(first.wcut,100/11);
near(prepare(1).payload.rows[0].oil,100);
assert.throws(()=>prepare(10));
for (const type of ['bar','area','line','scatter']) {
  const el = {id:'chart',clientWidth:550,clientHeight:225};
  const dates = bins('month').map(b=>b.day);
  chart(el,[{color:'#123',points:[[0,5],null,[2,3]]}],{ type,dates });
  assert.match(el.innerHTML,/<svg/);
  assert.doesNotMatch(el.innerHTML,/NaN|Infinity|undefined/);
}
// Check field projections independently of the reservoir solver.
const geo = vm.runInNewContext(read('geomodel') + '\ngeoProjection(false)',{window:{}});
for (const k of ['pressure','rate','volume','pi','ct','velocity','length']) {
  near(geo.read(k,geo.show(k,34)),34);
}
near(geo.show('length',.3048),1);
near(geo.show('pressure',.06894757293168),1);
near(geo.show('volume',.158987294928),1);
near(geo.show('pi',3)*geo.show('pressure',10),geo.show('rate',30));
near(geo.show('ct',.1)*geo.show('pressure',10),1);
const history = geo.history([{day:5,mean_bar:100,cell_bar:50,rate_m3_d:2,cumulative_m3:1000,balance_m3:1}]);
near(history[0].mean_psia,geo.show('pressure',100));
near(history[0].rate_rb_d,geo.show('rate',2));
near(history[0].cumulative_rb,geo.show('volume',1000));
console.log('Passed production grouping, 73,049-day range, metric round trips, scaling and plot checks.');
