'use strict';
// Run with node tests/pta-fit.js. Field units, positive withdrawal rates.
// Independent kernel benchmarks live in tests/pta-models.js.
const assert=require('node:assert/strict');
const F=require('../public/assets/pta-fit'), M=require('../public/assets/pta-models');
const p={...F.initial(),k:12},id='radial';
function near(actual,want,tol=1e-6) {
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,`${actual} vs ${want}`);
}
const g=M.prepare(id,p);
const times=Array.from({length:61},(_,i)=>10**(-2+i/12));
const rates=[[0,240],[12,360],[24,0]];
const superposed=F.response(id,p,'history',rates);
near(superposed(0),0);
near(superposed(12),240*g(12));
near(superposed(30),240*g(30)+120*g(18)-360*g(6));
near(superposed(30),70.105,.001);
near(F.response(id,p,'history',[[0,-240]])(1),-335.306,.001);
near(F.response(id,p,'buildup')(1),240*(g(1000)+g(1)-g(1001)));
function synthetic(mode,rw=.3,ts=times){
  const curve=F.response(id,{...p,rw},mode,rates);
  const rows=ts.map(t=>[t,p.p0-F.sign(mode)*curve(t)]);
  return {p:{...p,k:8,rw},rows,rates:mode==='history'?rates:[],mode};
}
const run=(data,options={})=>F.run({data,ids:[id],method:'refine',params:{},keys:['k'],...options}).ranking[0];
for(const mode of Object.keys(F.modes)){
  const data=synthetic(mode);
  const fit=run(data);
  near(fit.p.k,12,.0001);
  near(fit.rmse,0,.0001);
  const s=F.series(F.test(data),id,fit.p);
  s.residual.forEach(v=>near(v,0,.0001));
  near(s.x[24],F.shut(mode)?1000/1001:1);
  if(mode==='history')assert.deepEqual(s.segments,[]);
  const wrong=mode==='falloff'||mode==='drawdown'?'injection':'drawdown';
  if(mode!=='history')assert.throws(()=>run({...data,mode:wrong}),/direction/);
}
const data=synthetic('drawdown',.55);
const fit=run({...data,from:.1,to:10},{method:'screen'});
near(fit.p.k,12,.0001);
near(fit.p.rw,.55);
assert.equal(fit.n,25);
const fixed=run(data,{method:'fixed'});
assert.equal(fixed.iterations,0);
near(fixed.p.k,8);
assert.ok(fixed.rmse>1);
const many=synthetic('drawdown',.3,Array.from({length:501},(_,i)=>(i+1)/10));
const full=run(many,{method:'screen'});
assert.equal(full.n,501);assert.equal(full.optimizedOn,84);
near(full.p.k,12,.0001);
const uneven=[0,.01,.13,.137,.212,.88,1.3,5,110,540];
const deriv=F.derivative(uneven,uneven.map(t=>3+7*Math.log(t)),.21);
assert.equal(deriv[0],null);assert.equal(deriv[1],null);assert.equal(deriv.at(-1),null);
deriv.slice(2,-1).forEach(v=>near(v,7,1e-10));
for(const [s,label] of [[0,'radial'],[.25,'bilinear'],[.5,'linear'],[1,'unit'],[-.5,'spherical']])
  assert.equal(F.regimes(times,times.map(t=>t**s))[0].label,label);
near(F.score(10,10,1),4+12/7);assert.equal(F.score(5,4,2),null);
assert.deepEqual(F.parse('tiempo;caudal\n0;-20\n1;0',true),[[0,-20],[1,0]]);
assert.throws(()=>F.parse('1,2\n1,3'),/time/);
assert.throws(()=>F.parse('1,'),/columns/);
assert.throws(()=>F.parse('h,psia\n1,0'),/pressure/);
assert.throws(()=>F.parse('1,5',true),/rates/);
assert.throws(()=>run({...data,to:.02}),/count/);
assert.throws(()=>run({...data,rows:[[0,4500],...data.rows.slice(0,7)]}),/count/);
assert.throws(()=>run({...data,from:2,to:1}),/range/);
assert.throws(()=>run({...data,p:{...p,q:-1}}),/inputs/);
assert.throws(()=>run({...data,p:{...p,rw:0}}),/inputs/);
assert.throws(()=>run({...data,mode:'history',rates:[[0,1],[1000,5]]}),/rates/);
assert.throws(()=>run(data,{keys:['k','k']}),/free/);
assert.throws(()=>run(data,{ids:['skin'],params:{skin:-1}}),/bounds/);
// Keep the two published CSV files and the tutorial answer in sync.
const readFixture=(name,isRate=false)=>F.parse(require('node:fs').readFileSync(
  require('node:path').join(__dirname,'../examples/pta',name+'.csv'),'utf8'),isRate);
const fixture={mode:'history',p,rows:readFixture('pressure'),rates:readFixture('rates',true)};
const checked=run(fixture,{method:'fixed'});
assert.ok(checked.rmse<.001);
near(F.series(F.test(fixture),id,checked.p).pressure.at(-1),4429.8955,.0001);
console.log('PTA test directions, superposition, derivatives, bounded fitting, scoring and invalid inputs verified.');
