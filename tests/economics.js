'use strict';
// Recompute independent identities and synthetic A&D scenarios without a
// network, a production database or customer inputs.
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const A=require('../public/assets/economics.js');
const close=(x,y,eps=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<eps,`${x} ≠ ${y}`);
const d=A.defaults();
const r=A.run(d);
assert.equal(A.groups.length,7);
assert.equal(r.quality.flags.length,0);
assert.equal(r.latest,500);
close(r.nri,.64);
close(A.interest({...d,nri:55}),.55);
close(A.decline({...d,b:0},2),Math.exp(-.6));
close(A.decline({...d,b:1,terminal:0},2),1/1.6);
const switched={...d,b:1,decline:50,terminal:25};
close(A.decline(switched,3),.5*Math.exp(-.25));
close(r.bid,21636101.334264994,0.01);
close(r.limit,27045126.66783124,0.01);
close(r.coverage,83.13133090829992);
close(r.npv,r.base.led.reduce((total,row)=>total+row.pv,0),1e-5);
close(r.base.streams.reduce((s,x)=>s+x.part,0),r.base.pv,1e-5);
close(r.base.led.reduce((s,x)=>s+x.net/(1+r.irr/100)**(x.month/12),0),0,1e-5);
for(const row of r.base.led){
  close(row.cash,row.revenue-row.taxes-row.loe-row.capex-row.aro);
  close(row.net,row.cash-row.buy);
}
const npvAtBreak=A.value(d,{oil:r.breakeven}).pv-d.bid;
close(npvAtBreak,0,.01);
assert.ok(r.range.p90<r.range.p50&&r.range.p50<r.range.p10);
assert.deepEqual(r.range,A.simulate(d));
assert.notDeepEqual(r.range,A.simulate({...d,seed:1}));
assert.equal(A.irr([-5,-1,-4]),null);
close(A.irr([-100,...Array(11).fill(0),110]),10);
assert.equal(A.irr([-100,...Array(11).fill(0),230,...Array(11).fill(0),-132]),null);
const one={...d,restarts:0,newWells:0,wells:1,oil:1,discount:0,horizon:12,wi:100,royalty:0,sev:0,adval:0,aro:1500,
  low:10,base:10,high:10,basis:0,wc:0,growth:0,fixed:0,variable:0,disposal:0,gor:0,decline:0,terminal:0};
const test=A.run(one);
close(test.base.pv,3652.5-1500);
close(test.base.led[12].aro,1500);
close(test.base.led[12].oil,365.25/12);
const loss=A.run({...one,fixed:500});
assert.equal(loss.base.streams[0].limit,1);
assert.equal(loss.base.led[1].aro,1500);
assert.equal(loss.base.pv,-1500);
assert.equal(loss.bid,0);
assert.equal(loss.payout,null);
const wet=A.run({...one,disposal:50,growth:75});
assert.ok(wet.base.streams[0].limit>1&&wet.base.streams[0].limit<12);
const dry=A.run({...one,newWells:1,newPos:0,dc:1000,restarts:1,restartPos:0,restartCost:500});
close(dry.base.pv,test.base.pv-1000-500-1500);
for(const invalid of [{wi:0},{wi:60,nri:70},{high:25},{trials:2001},{newWells:1.2},{seed:NaN},{decline:5},{sev:95,adval:6}])
  assert.throws(()=>A.run({...d,...invalid}));
for(const invalid of ['2019-99,4','2020-01,1\n2020-01,2','2020-02,1,1,1,30','2025-02,1,,','2025-02,-3'])
  assert.throws(()=>A.parse(invalid));
const partial=A.aggregate([{day:'2025-02-01',oil:35,gas:20,water:2},{day:'2025-02-02',oil:30,gas:null,water:5}]);
assert.equal(partial,'2025-02,65,,7,2');
assert.equal(A.parse(partial)[0].gas,null);
assert.equal(A.parse('2025-02,1,0,1')[0].gas,0);
assert.throws(()=>A.run({...d,gor:''}),/Gas is unknown/);
const qc=A.qc({...d,history:'2025-03,2000\n2025-01,100'});
assert.ok(qc.flags.some(x=>x.includes('missing'))&&qc.flags.some(x=>x.includes('jump')));
assert.deepEqual(A.inspectLAS('~Version\n~Curve\nDEPT.ft\nGR.API\nGR.API\n~A\n1000 22 21'),{curves:['DEPT.ft','GR.API','GR.API'],duplicates:1});
assert.throws(()=>A.inspectLAS('no data'));
const source={FieldID:'partition:field:1',WellID:'partition:well:2',ReportDate:'2025-01-01',MappingVersion:1,
  OilVolume:100,GasVolume:160,WaterVolume:200,Units:{OilVolume:'STB',GasVolume:'Mscf',WaterVolume:'bbl'}};
const metric={...source,OilVolume:15.8987294928,GasVolume:160*28.316846592,WaterVolume:31.7974589856,
  Units:{OilVolume:'m³',GasVolume:'Sm³',WaterVolume:'m³'}};
assert.equal(A.osdu([{data:metric}]).history,A.osdu([{data:source}]).history);
assert.throws(()=>A.osdu([{data:metric},{data:source}]));
for(const input of [source,metric]){
  // GasVolume must be present in both mappings. Only v2 permits null.
  const v2={...input,MappingVersion:2};
  assert.equal(A.osdu([{data:v2}]).history,'2025-01,100,160,200,1');
  assert.equal(A.osdu([{data:{...v2,GasVolume:0}}]).history,'2025-01,100,0,200,1');
  assert.equal(A.osdu([{data:{...v2,GasVolume:null}}]).history,'2025-01,100,,200,1');
  assert.equal(A.osdu([{data:v2},{data:{...v2,WellID:'other',GasVolume:null}}]).history,'2025-01,200,,400,1');
  assert.throws(()=>A.osdu([{data:{...input,GasVolume:null}}]));
  for(const MappingVersion of [1,2]){
    for(const GasVolume of [undefined,'0',false,-1])assert.throws(()=>A.osdu([{data:{...input,MappingVersion,GasVolume}}]));
  }
  for(const MappingVersion of [0,3,'2',null])assert.throws(()=>A.osdu([{data:{...input,MappingVersion}}]));
}
assert.throws(()=>A.osdu([{data:{...source,Units:{}}}]));
(async()=>{
  const pkg=await A.pack(d,'Test',{}),clone=JSON.parse(JSON.stringify(pkg));
  assert.equal(pkg.run_id,crypto.createHash('sha256').update(A.canonical(pkg.snapshot)).digest('hex'));
  assert.equal((await A.verify(clone)).sha256,pkg.sha256);
  assert.equal((await A.pack(d,'Test',{},'METRIC')).run_id,pkg.run_id);
  const invalidRef=await A.pack(d,'Test',{las:{name:'example',curves:['GR.API','RT.'],duplicates:'invalid'}});
  await assert.rejects(()=>A.verify(invalidRef));
  clone.results.bid=0;
  await assert.rejects(()=>A.verify(clone));
  const {sha256,...rest}=clone;
  await assert.rejects(()=>A.verify({...rest,sha256:awaitableDigest(rest)}));
  function awaitableDigest(data){return crypto.createHash('sha256').update(A.canonical(data)).digest('hex');}
  console.log('Acquisition valuation, QC, handoff, risk, fiscal, cash-flow, retirement and replay checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
