'use strict';
// Synthetic fixtures exercise the same gate for rules, editable JSON and
// browser model proposals. There is no live database or model dependency.
const assert=require('node:assert/strict');
const Q=require('../public/assets/queries.js');
const ctx={field:12,end:'2025-03-31',wells:[{id:7,name:'Delta'},{id:8,name:'North'},{id:9,name:'West'}]};
const en=Q.parse('Show me the top 5 wells with the highest WOR increase over the last 90 days and plot oil vs. water rate.');
const es=Q.parse('Muestre los 5 pozos con mayor aumento de RAA en los últimos 90 días y grafique el caudal de aceite contra el de agua.');
assert.deepEqual(en,es);
assert.deepEqual(en,{view:'scatter',days:90,rank:'rise',metric:'wor',limit:5,cadence:'day'});
assert.equal(Q.parse('Plot monthly GOR for 365 days').cadence,'month');
assert.equal(Q.parse('Grafique el corte de agua mensual').metric,'wcut');
assert.equal(Q.parse('Caudal de aceite por mes durante 2 años').days,730);
assert.equal(Q.parse('Plot gas decline last year').days,365);
assert.equal(Q.parse('presión en cabeza').metric,'whp');
assert.equal(Q.parse('Plot WOB this week').metric,'wob');
assert.equal(Q.parse('Top 2 wells by GOR decrease').rank,'fall');
const p=Q.plan(en,ctx);
assert.deepEqual(p.filters,{field:12,start:'2025-01-01',end:'2025-03-31',well:0,export:true});
const row=(well_id,day,oil,water,gas=40)=>({well_id,day,oil,water,gas});
const records=[row(7,'2025-03-31',10,10),row(8,'2025-03-31',10,30,0),row(9,'2025-03-31',0,20),
  row(7,'2025-01-01',10,5,null),row(8,'2025-01-01',20,5),row(9,'2025-01-01',10,10)];
const r=Q.production(p,records,ctx.wells);
assert.deepEqual(r.series.map(s=>s.id),[8,7]);
assert.equal(r.series[0].delta,2.75);
assert.equal(r.series[1].delta,.5);
assert.equal(r.series[1].points[0].gor,null);
assert.equal(r.series[0].points[1].gor,0);
const monthly=Q.plan(Q.parse('Monthly gas'),ctx);
const combined=Q.production(monthly,[...records,row(8,'2025-01-03',10,30)],ctx.wells);
const jan=combined.series[0].points[0];
assert.equal(jan.gas,null);
assert.equal(jan.gor,null);
assert.equal(jan.oil,25);
assert.equal(jan.wor,1);
assert.equal(jan.wcut,50);
assert.equal(jan.days,2);
assert.equal(jan.reports,4);
assert.throws(()=>Q.production(p,[...records,records[0]],ctx.wells));
assert.throws(()=>Q.production(p,[row(7,'2025-01-01',10,5,-1)],ctx.wells));
assert.throws(()=>Q.production(p,[row(7,'2025-01-01',10,5,'N/A')],ctx.wells));
assert.throws(()=>Q.production(p,[row(99,'2025-01-01',10,10)],ctx.wells));
assert.throws(()=>Q.plan(en,{...ctx,well:999}));
for(const bad of ['DELETE well oil','Borrar agua','SELECT oil','oil; update','gas 0 days','water 9999 days','top 19 wells gas','weather','oil vs gas','drilling 10 days','']){
  assert.throws(()=>Q.parse(bad));
}
for(const bad of [{action:'production'},{well:1},{days:'8'},{metric:'__proto__'},{url:'example'}, {rank:'sql'},{days:1.1},{limit:0},{view:'track'}])
  assert.throws(()=>Q.validate({...en,...bad}));
const drilling=Q.parse('ROP for 7 days');
assert.throws(()=>Q.plan(drilling,ctx));
const tp=Q.plan(drilling,{...ctx,well:7});
const tr=Q.track(tp,{now:700000,rows:[
  {t:1,quality:'good',values:{md_ft:1400,rop_ft_h:1}},
  {t:699995,quality:'bad',values:{md_ft:1700,rop_ft_h:30}},
  {t:700000,quality:'good',values:{md_ft:1800,rop_ft_h:20}}
]},'Delta');
assert.equal(tr.series[0].points.length,2);
assert.equal(tr.series[0].points[0].rop,null);
assert.equal(tr.series[0].points[1].depth,1800);
(async()=>{
  const offsets=[];
  const out=await Q.execute(en,ctx,async(action,filters,ms)=>{
    assert.equal(action,'production');
    assert.ok(ms>0&&ms<=20000);
    offsets.push(filters.offset);
    return {total:{n:6},rows:records.slice(filters.offset,filters.offset+2)};
  });
  assert.deepEqual(offsets,[0,2,4]);assert.deepEqual(out.result,r);
  let reads=0;
  await assert.rejects(()=>Q.execute({...en,action:'logout'},ctx,()=>reads++));
  assert.equal(reads,0);
  await assert.rejects(()=>Q.execute(en,ctx,()=>({total:{n:20001},rows:[]})),/20,000/);
  await assert.rejects(()=>Q.execute(en,ctx,()=>({total:{n:5},rows:[]})),/source changed/);
  console.log('Query parser, read-only plans, bounded reads, rankings, missing gas, monthly ratios and drilling tracks passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
