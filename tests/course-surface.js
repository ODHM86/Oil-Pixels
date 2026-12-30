'use strict';
// Offline reference tests. No production data, uploads or gateway access.
const assert = require('node:assert/strict');
const items = require('../public/assets/course-surface');
const byId = Object.fromEntries(items.map(s=>[s.id,s]));
const run=(id,overrides={})=>{
  const item=byId[id], d=Object.fromEntries(Object.entries(item.inputs).map(([k,v])=>[k,v[2]]));
  const r=item.run({...d,...overrides});
  for(const [label,,number] of r.rows) {
    assert.ok(label.includes('|'),label);
    assert.ok(number===null || Number.isFinite(number),id+' '+label);
  }
  if(r.plot)assert.ok(r.plot[4].every(([x,y],i)=>Number.isFinite(x+y) && (!i||x>r.plot[4][i-1][0])));
  return r.rows.map(row=>row[2]);
};
const close=(x,y,e=1e-8)=>assert.ok(Number.isFinite(x) && Math.abs(x-y)<e,`${x} ≠ ${y}`);
for(const s of items)run(s.id);
assert.equal(Object.keys(byId).length,23);
assert.deepEqual(run('stress-plane'),[5e6,0.25,2e6,6000]);
close(run('sonic-closure',{dtp:50,dts:100})[2],1/3);
assert.throws(()=>run('sonic-closure',{dtp:100,dts:120}));
assert.deepEqual(run('step-test'),[4,5450,0,0.6375,400]);
assert.throws(()=>run('step-test',{points:'1,2\n2,4\n3,6\n4,8\n5,10\n6,12'}));
close(run('frac-power',{q:40.8,dp:3000})[0],3000);
assert.deepEqual(run('proppant-qc').slice(0,3),[2,92,6]);
assert.throws(()=>run('proppant-qc',{sieves:'1,0\n2,1\n0,4'}));
close(run('gel-rheology',{t1:5,t2:25})[2],50);
const contact=run('frac-contact');
assert.equal(contact[0],2000000);
close(contact[4],40);
close(run('frac-contact',{k:4})[6],Math.log(0.33/500)+1.65);
assert.equal(run('frac-contact',{k:500})[6],null);
assert.throws(()=>run('frac-contact',{stress:6001}));
close(run('slot-transport',{q:20})[4],2*run('slot-transport')[4]);
close(run('slurry-yield')[1],12.06,0.005);
close(run('dead-string')[2],2749.72);
for(const id of ['oil-completion','gas-completion']){
  const v=run(id);
  assert.ok(v[4]>v[5]&&v[5]>v[6]);
  close(run(id,{lg:0})[6],v[5]);
  close(v[0],1.5*Math.log(1.5/0.33));
  assert.throws(()=>run(id,{hp:70}));
}
const alloc=run('sales-allocation');
close(alloc[1],0.83);
assert.deepEqual([alloc[9],alloc[12],alloc[15],alloc[18]],[332,249,166,83]);
[2,5,8].forEach(i=>close(alloc[i],0));
for (const data of ['1,1,24,2,3,4','1,1,25,2,4,1','1,,24,2,3,2','0,1,24,0,0,0','1,1,24,2,3,-3'])assert.throws(()=>run('sales-allocation',{data}));
const adj=run('meter-reconciliation',{data:'10,1\n20,2',vol:40});
close(adj[2],12);close(adj[3],28);close(adj[4],0);
assert.throws(()=>run('meter-reconciliation',{data:'1,10\n20,0',vol:2}));
close(run('phase-meter',{vo:2,vw:2,vg:2})[6],55);
close(run('cyclone-g',{area:8})[1]*4,run('cyclone-g')[1]);
close(run('coriolis-cut')[0],75,0.03);
close(run('coriolis-cut')[1],75.84,0.01);
close(run('meter-comparison',{data:'100,102\n100,98'})[1],2);
assert.deepEqual(run('boost-point',{curves:'0,200,150,50\n300,50,150,50'}),[1,100,1,200,100]);
const gas=run('gas-compression',{n:1.3,eff:100,loss:0});
close(gas[3],gas[4]);close(gas[4],gas[5]);close(gas[5],gas[7]);
close(run('pd-balance',{out:195})[4],0);
const b=run('parallel-boost',{gas:0,n:2});
close(b[1],0);close(b[2],1500);close(b[3],3000);
assert.throws(()=>run('parallel-boost',{n:1.5}));
assert.equal(run('boost-field',{wear:0,other:0,seal:0,q:0})[6],null);
console.log('23 surface and completion workflows passed numerical, balance and invalid-input checks.');
