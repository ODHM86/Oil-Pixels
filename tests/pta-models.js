'use strict';
// Run with node tests/pta-models.js. Synthetic model checks use no field
// records, worker, network or private configuration.
const assert=require('node:assert/strict');
const M=require('../public/assets/pta-models');
const {abs,log,PI,sqrt}=Math;
function close(y,x,tol=1e-5) {
  assert.ok(Number.isFinite(y)&&abs(y-x)<=tol*abs(x)+1e-11,
    'Expected '+x+' ± '+tol*100+'%, got '+y);
}
const sample={k:12,h:60,phi:.18,ct:.000012,mu:1.2,B:1.15};
assert.equal(M.catalog.length,38);
assert.equal(new Set(M.catalog.map(m=>m.id)).size,M.catalog.length);
for(const m of M.catalog){
  assert.ok(m.name.includes('|')&&m.note.includes('|')&&m.group.includes('|')&&m.equation,m.id);
  assert.deepEqual(Object.keys(M.defaults(m.id)),m.params);
  assert.ok(m.fit.includes('k')&&m.fit.every(k=>k==='k'||m.params.includes(k)));
  const step=M.prepare(m.id,sample);
  assert.equal(step(0),0);
  assert.throws(()=>step(-1),/domain/);
  assert.throws(()=>step(NaN),/domain/);
  for(const k of m.params)assert.throws(()=>M.prepare(m.id,{...sample,[k]:NaN}),/domain/);
  const ys=Array.from({length:71},(_,i)=>step(10**(-3+i/10)));
  assert.ok(ys.every(x=>Number.isFinite(x)&&x>0),m.id);
  // Finite-order Laplace inversion can ring slightly at a plateau.
  assert.ok(ys.every((v,i)=>!i||v>ys[i-1]*.9995),m.id);
  close(step(1),M.response(m.id,{...sample,...M.defaults(m.id)},1),1e-11);
  // Model switching cannot leak a previous well's irrelevant controls.
  const all=Object.fromEntries(Object.entries(M.fields).filter(([k])=>!m.params.includes(k)).map(([k,s])=>[k,s[2]]));
  close(step(2),M.response(m.id,{...sample,...all},2),1e-11);
}
for(const key of Object.keys(sample))assert.throws(()=>M.prepare('radial',{...sample,[key]:0}),/domain/);
assert.throws(()=>M.prepare('fault',{...sample,rw:.3,dx:1}),/domain/);
assert.throws(()=>M.prepare('multihf',{...sample,stages:3.5}),/domain/);
assert.throws(()=>M.prepare('radial',{...sample,phi:1.1}),/domain/);
assert.throws(()=>M.prepare('unknown',sample),/domain/);

// These inputs make both α and 141.2 B μ/(k h) exactly one.
// 17 independent checks using de Hoog inverse Laplace integration
// (mpmath 1.3.0, 25 decimal places, degree 18). See docs/pta-models.md.
const norm={B:1,h:141.2,mu:1,k:1,phi:.5,ct:.0005274,rw:1,L:1,dx:10,dy:30,C:50/24};
const kernel=(id,changes={})=>M.prepare(id,{...norm,...changes});
for(const [id,points] of Object.entries({
  radial:[[.01,.108102615980116],[.1,.31423410794409],[1,.802145166603299],[10,1.65089470482532],[1000,3.86059059557862]],
  storage:[[.01,.000199990285465],[1,.0199197430445162],[100,1.58298344347846],[1000,5.36266603532468]],
  wr:[[3000,5.64929473263218],[1e4,5.87706061528606],[1e5,6.2615894179632]],
  sphere:[[1000,4.83929722774502],[1e4,5.56383538336297]],
  circle:[[10,1.65096759331893],[100,3.61448828996428],[1000,21.796306594219]]
})){
  const g=kernel(id);
  for(const [t,v] of points)close(g(t),v,3e-5);
}
// Published FCD benchmarks, SPE 6014 Table 1, ordered by dimensionless
// conductivity. The 1% tolerance includes tabulation and panel discretization.
for(const [t,row] of [[.001,[.5449,.2443,.1732,.0866,.0718,.0590]],[.005,[.7926,.3633,.2632,.1553,.1392,.1256]]]){
  [.2,1,2,10,20,100].forEach((f,i)=>close(kernel('hf',{fc:f*PI})(t),row[i],.01));
}

// Shape and scaling checks independent of the inversion implementation.
const slope=(f,t)=> (f(1.01*t)-f(t/1.01))/(2*log(1.01));
const radial=kernel('radial'),line=kernel('linesource');
close(line(.25),.10969196719776014);
close(kernel('skin')(1)-radial(1),2);
close(kernel('storage')(1e-6),1e-6/50,1e-4);
for(const id of ['composite','commingled'])
  for(const t of [1,100,1e5])close(kernel(id,{mobility:1,diffusivity:1})(t),radial(t),1e-7);
close(slope(kernel('composite'),1e7),.5/.4,.001);
close(slope(kernel('commingled'),1e7),.5/(.4+.6*.4),.001);
assert.ok(abs(slope(kernel("leaky"),1e6))<1e-6); // Allow inversion noise on a plateau.

for(const id of ['wr','sphere','slab','triple']){
  close(kernel(id,{lambda:1e-12})(10),radial(10/.05),.001);
  close(kernel(id,{lambda:10})(1e5),radial(1e5),.0001);
}
close(kernel('wr_storage',{lambda:10})(1e5),kernel('storage')(1e5),.0001);
close(kernel('slab_storage',{lambda:10})(1e5),kernel('storage')(1e5),.0001);
close(kernel('wr_fault',{lambda:10})(1e5),kernel('fault')(1e5),.0001);
close(kernel('wr_closed',{lambda:10})(1e4),kernel('circle')(1e4),.0001);
close(kernel('support')(1e7),log(20),.0001);
close(kernel('circle_open')(1e6),log(10),.0001);
for(const [id,v] of [['linesource',.5],['fault',1],['corner',2],['wedge60',3]])
  close(slope(kernel(id),1e7),v,.001);
for(const id of ['open_corner','mixed_corner','box_open','open_channel','mixed_channel','horizontal_open','leaky']){
  const g=kernel(id);
  close(g(1e7),g(1e6),.0002);
}
for(const [id,area] of [['circle',99*PI],['box',4*10*30],['limited_line',10*30]])
  close((kernel(id)(2e6)-kernel(id)(1e6))/1e6,2*PI/area,.0001);
close(slope(kernel('channel'),1e6),.5*sqrt(PI*1e6)/10,.0001);
// For mixed walls equidistant from the well, odd images cancel.
for(const t of [1,40,1000])close(kernel('mixed_channel',{dy:10})(t),kernel('open_channel',{dx:20})(t),.00001);
for(const id of ['horizontal','partial','ufrac','ifrac','multihf','combined'])
  close(slope(kernel(id),1e9),.5,.003);
close(slope(kernel('partial'),100),.5/.3,.015);
close(slope(kernel('horizontal'),100),.5*norm.h/(800*sqrt(.1)),.015);
close(kernel('spherical')(1e8),norm.h/2,.001);
close(kernel('ufrac')(1e-6),sqrt(PI*1e-6));
close(kernel('multihf')(1),kernel('ufrac')(1)/5);
close(kernel('hf',{fc:1e5})(.2),kernel('ifrac')(.2),.0002);
close(kernel('combined',{lambda:10})(1e4),kernel('hf')(1e4),.001);
const drawdown=M.prepare('radial',sample);
close(drawdown(1)*240,335.306,.00001);
console.log('Passed 38 PTA kernels, 17 independent Laplace checks, 12 published fracture points, geometry, transfer and asymptote checks.');
