'use strict';
const assert=require('node:assert/strict'),p=require('../public/assets/pta'),
  exchange=require('../public/assets/exchange'),units=require('../public/assets/studies');
const rel=(v,x,t)=>assert.ok(Math.abs(v-x)<=Math.max(1e-10,Math.abs(x)*t),v+' vs '+x);
// SPE 6014 Table 1, dimensionless well pressure at the six published F_CD values.
// Independent checkpoints, unlike the subsequent synthetic recovery tests.
for(const [t,row] of [[.001,[.5449,.2443,.1732,.0866,.0718,.0590]],[.005,[.7926,.3633,.2632,.1553,.1392,.1256]]]){
  [.2,1,2,10,20,100].forEach((f,i)=>rel(p.pressure(t,{fc:f*Math.PI}),row[i],.01));
}
for(const family of ['hf','wr','slab','combined']){
  const b={q:240,mu:1.2,h:60,B:1.15,p0:4500,tp:0,k:5,L:p.isFrac(family)?150:.3,omega:.05,
    lambda:family==='combined'?.1:1e-5,fc:Math.PI,ct:.000012,phi:.18,family};
  const c=p.curve(b);
  const rows=Array.from({length:45},(_,i)=>{const t=10**(-1+i/10);return [t,p.predict(c,5,b.L,b,t)]});
  const fit=p.fit(rows,{...b,k:4,L:p.isFrac(family)?130:.3});
  rel(fit.variants[0].k,5,.01);rel(fit.variants[0].L,b.L,.01);
  assert.equal(fit.obs[0],null);
  assert.ok(Number.isNaN(p.lookup(c,1e-14)));
  assert.throws(()=>p.fit(rows,{...b,ct:0}),/domain/);
}
assert.throws(()=>p.parse('1,4300\n1,4200',{p0:4500,tp:0}),/samples/);
assert.throws(()=>p.parse('1,4200',{p0:4500,tp:0}),/count/);
assert.equal(p.parse('t,p\n1,4010\n2,4020\n4,4030\n8,4040\n16,4050',{p0:4000,tp:120})[0][1],10);
const las=exchange.lasFile('EXAMPLE','m',['GR','RT'],{GR:'API',RT:'ohm.m'},[['A',100,60,4],['A',101,null,7]]);
const parsed=exchange.parseLAS(las);
assert.equal(+parsed[1][1],60);assert.equal(parsed[2][1],'');assert.equal(+parsed[2][2],7);
assert.throws(()=>exchange.parseLAS(las.replace('WRAP. NO','WRAP. YES')));
const items=['base','surface','lift'].flatMap(kind=>require('../public/assets/course-'+kind));
assert.equal(new Set(items.map(x=>x.id)).size,69);
for(const item of items){
  const values={};
  for(const [name,[,u,x]] of Object.entries(item.inputs)){
    const c=units.convert(u,true);
    if(typeof x==='number') rel(c.base(c.show(x)),x,1e-10);
    values[name]=x;
  }
  const result=item.run(values);
  assert.ok(result.rows.length>0,item.id);
  for(const [,u,v] of result.rows)if(typeof v==='number')assert.ok(Number.isFinite(units.convert(u,true).show(v)),item.id);
}
console.log('12 published pressure points, 4 fit families, LAS round trip and 69 workflow defaults passed.');
