'use strict';
// No website or vendor software required. Run node tests/course-lift.js.
const assert=require('node:assert/strict');
const items=require('../public/assets/course-lift.js');
const defaults=item=>Object.fromEntries(Object.entries(item.inputs).map(([id,v])=>[id,v[2]]));
const run=(id,change={})=>{
  const item=items.find(t=>t.id===id || t.id==='lift-'+id);
  return item.run({...defaults(item),...change}).rows.map(r=>r[2]);
};
function close(a,b,tol=1e-7) {
  assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' vs '+b);
}
assert.equal(new Set(items.map(x=>x.id)).size,22);
for (const item of items){
  const data=defaults(item);
  for (const [label,unit,value,min,max] of Object.values(item.inputs)){
    assert.ok(label.includes('|') || ['Bypass 2⅜ in','Bypass 2⅞ in'].includes(label),item.id+label);
    if (unit!=='text') assert.ok(value>=min && value<=max,item.id+label);
  }
  const result=item.run(data);
  for (const [label,unit,v] of result.rows) {
    assert.ok(label && typeof unit==='string' && (typeof v==='string' || Number.isFinite(v)),item.id+label);
  }
  if(result.plot)result.plot[4].forEach(([x,y],i,points)=>{
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && (!i || x>points[i-1][0]),item.id);
  });
}
const t=run('turner');
close(t[1],11.459568); close(t[3],1020.1127456);
close(run('turner',{id:4.882})[3],4*t[3]);
assert.throws(()=>run('turner',{rho:1}));
assert.ok(run('map',{q:200,g:1400})[1].includes('PL'));
assert.equal(run('map',{q:1000,g:400,dl:0,dg:0})[1],run('map',{q:1000,g:400,dl:0,dg:0})[4]);
const aff=run('affinity',{hp:400});
close(aff[0],1000*4/3); close(aff[1],500*16/9);close(aff[3],400*64/27);
close(run('hydraulics')[0],70);assert.throws(()=>run('hydraulics',{od:5.5}));
const duty=run('duty');
[1000,3025,2025,2025/.35,311,5793.93,96.41].forEach((v,i)=>close(duty[i],v));
assert.equal(run('duty',{pr:5000})[4],0);
assert.throws(()=>run('duty',{q:3400}));
close(run('curve',{q:1600})[0],(21+18.63)/2);
assert.throws(()=>run('curve',{q:2250}));
assert.throws(()=>run('curve',{data:'1000,21,1\n1000,20,1'}));
assert.throws(()=>run('curve',{data:'1000,,1\n2000,20,1'}));
assert.equal(run('gvf',{sep:100})[1],0);
assert.ok(run('gvf')[1]>run('gvf')[2]);
assert.equal(run('motor',{a:90,b:90,i:50,j:50})[4],null);
assert.deepEqual(run('injection').slice(0,3),[1200,600,240]);
assert.equal(run('injection',{max:400})[1],300);
const tr=run('unloading',{d:5000});
close(tr[0],2440);close(tr[3],1916.23735938);
assert.ok(tr.slice(3).every((v,i,arr)=>v<=5000 && (!i || v>arr[i-1])));
const ipo=run('ipo');
close(run('ipo',{pc:ipo[2]})[5],0);
assert.throws(()=>run('ipo',{port:1}));
assert.deepEqual(run('tracer'),[5960,2,420,180]);assert.throws(()=>run('tracer',{data:'100,90'}));
assert.equal(run('lagl')[0],27);assert.equal(run('lagl',{pt:9000})[1],null);
close(run('sagl')[2],1116);
close(run('dosing')[0],6.51);close(run('dosing')[1],6.0125);
assert.equal(run('dosing',{q:0})[2],null); assert.throws(()=>run('dosing',{on:16}));
close(run('meter-economics')[0],1975);
close(run('srp')[0],5);close(run('srp',{eff:0})[5],0);
assert.deepEqual(run('card',{spm:10,data:'0,100\n0,300\n12,300\n12,100'}).slice(3),[200,2000/33000]);
assert.equal(run('card')[2],342);
close(run('fluid-level',{level:0,intake:0})[3],150+8000*.32);
assert.throws(()=>run('fluid-level',{level:7500}));
assert.ok(run('plunger-range')[1].startsWith('Outside'));
const cyc=run('plunger-cycle',{miss:0});close(cyc[0],8000/700);close(cyc[6],1440/(2*8000/700+12));
assert.equal(run('plunger-cycle',{timeout:1})[6],null);
assert.equal(run('plunger-history')[0],1);
assert.equal(run('plunger-history',{data:'0\n0'})[2],null);
console.log('Passed '+items.length+' artificial lift and plunger workflow examples and boundary checks.');
