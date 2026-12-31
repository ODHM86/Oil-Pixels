'use strict';
// All numerical operations use the field units in common and PTAModels.fields.
// A test consists of absolute pressures, an independently supplied reference,
// and, for a history, total signed rates at the START of each interval.
const PTAFit = ((M) => {
  const common={
    p0:['Reference pressure|Presión de referencia','psia',4500,.01,100000],
    q:['Rate magnitude|Magnitud del caudal','STB/d',240,.0001,1e7],
    tp:['Prior flowing time|Tiempo de flujo previo','h',1000,.0001,1e7],
    k:['Permeability|Permeabilidad','md',8,.00001,1e5],
    rw:M.fields.rw,
    h:['Net pay|Espesor neto','ft',60,.1,1e5],
    phi:['Porosity|Porosidad','fraction',.18,.0001,1],
    ct:['Total compressibility|Compresibilidad total','1/psi',.000012,1e-10,.01],
    mu:['Viscosity|Viscosidad','cP',1.2,.0001,1e4],
    B:['Volume factor|Factor volumétrico','RB/STB',1.15,.01,10],
  };
  const fields={...common,...M.fields};
  const initial=()=>Object.fromEntries(Object.entries(common).map(([k,s])=>[k,s[2]]));
  const modes={drawdown:'Drawdown|Abatimiento',buildup:'Buildup|Restauración',injection:'Injection|Inyección',
    falloff:'Falloff|Declinación tras inyección',history:'Rate history|Historial de caudal'};
  const shut=mode=>mode==='buildup'||mode==='falloff';
  const sign=mode=>mode==='buildup'||mode==='injection'?-1:1;
  const pick=id=>M.catalog.find(m=>m.id===id);
  const fail=code=>{throw Error(code);};
  const valid=(key,value)=>fields[key] && Number.isFinite(value) && value>=fields[key][3] && value<=fields[key][4]
    && (key!=='stages'||Number.isInteger(value));
  // Do not turn empty cells, malformed records or repeated times into zeros.
  function parse(text,rate=false) {
    if(typeof text!=='string'||text.length>500000) fail('size');
    const records=[];
    const numeric=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
    let first=true;
    for(const line of text.trim().split(/\r?\n/)){
      if(!line.trim()) continue;
      const f=line.trim().split(/[,;\t]/);
      const parts=(f.length===1?f[0].split(/\s+/):f).map(x=>x.trim().replace(/^"([^"]*)"$/,'$1'));
      if(first && /^(time|tiempo|t|h|hours?|hr|elapsed|start|hora|inicio)(?:\b|_)/i.test(parts[0])){first=false;continue;}
      first=false;
      if(parts.length!==2||!parts.every(x=>numeric.test(x)&&Number.isFinite(+x)))fail(rate?'rates':'columns');
      const [t,v]=parts.map(Number);
      if(t<0||t>1e7||(records.length && t<=records.at(-1)[0]))fail('time');
      if(rate?Math.abs(v)>1e7:!(v>0&&v<=1e5))fail(rate?'rates':'pressure');
      records.push([t,v]);
    }
    if(rate && (records.length<1||records.length>100||records[0][0]!==0||
        !records.some(r=>r[1]!==0)))fail('rates');
    if(!rate&&(records.length<8||records.length>5000))fail('count');
    return records;
  }
  function test({mode,p,rows,rates=[],from=0,to=1e7,spacing=.15}) {
    if(!Object.hasOwn(modes,mode))fail('inputs');
    for(const key of Object.keys(common)){
      if(key==='tp'&&!shut(mode)||key==='q'&&mode==='history')continue;
      if(!valid(key,p[key]))fail('inputs');
    }
    if(![from,to,spacing].every(Number.isFinite)||from<0||to<=from||spacing<0||spacing>1)fail('range');
    if(!Array.isArray(rows)||!rows.length||rows.length>5000||!rows.every(([t,v],i)=>Number.isFinite(t)&&t>=0&&t<=1e7&&(!i||t>rows[i-1][0])&&Number.isFinite(v)&&v>0&&v<=1e5))fail('columns');
    if(mode==='history'){
      if(!Array.isArray(rates)||!rates.length||rates.length>100||!rates.some(r=>r[1]!==0)||
        !rates.every(([t,v],i)=>Number.isFinite(t)&&(i?t>rates[i-1][0]:t===0)&&t<rows.at(-1)[0]&&Number.isFinite(v)&&Math.abs(v)<=1e7))fail('rates');
    } else rates=[];
    const idx=[];
    rows.forEach(([t],i)=>{if(t>0&&t>=from&&t<=to)idx.push(i);});
    if(idx.length<8)fail('count');
    const obs=rows.map(([,pressure])=>sign(mode)*(p.p0-pressure));
    if(mode!=='history'&&!idx.some(i=>obs[i]>0)) fail('direction');
    return {mode,p,rows,rates,from,to,spacing,idx,obs};
  }
  // A step at the exact instant of a gauge sample has zero elapsed duration.
  // Pumping pressure before shut-in is the reference for recovery modes.
  function response(id,p,mode,rates=[]){
    const G=M.prepare(id,p);
    if(shut(mode)){
      const before=G(p.tp);
      return t=>t===0?0:p.q*(before+G(t)-G(p.tp+t));
    }
    if(mode!=='history')return t=>t===0?0:p.q*G(t);
    const steps=rates.map(([t,q],i)=>[t,q-(rates[i-1]?.[1]||0)]).filter(([,q])=>q!==0);
    return t=>{
      let total=0;
      for(const [time,increment] of steps){
        if(time>=t)break;
        total+=increment*G(t-time);
      }
      return total;
    };
  }
  // Bourdet-style centered log derivative on nonuniform times. Neighbors
  // extend to the requested decimal-log distance or the nearest endpoint.
  function derivative(x,y,spacing) {
    const lx=x.map(Math.log10);
    return x.map((v,i)=>{
      if(!i||i+1===x.length||!(v>0)||!(x[i-1]>0))return null;
      let a=i-1,b=i+1;
      while(a>0 && x[a-1]>0 && lx[i]-lx[a]<spacing-1e-12)a--;
      while(b+1<x.length && lx[b]-lx[i]<spacing-1e-12)b++;
      const l=Math.log(v/x[a]),r=Math.log(x[b]/v);
      if(!(l>0&&r>0)||![y[a],y[i],y[b]].every(Number.isFinite))return null;
      return ((y[i]-y[a])*r/l+(y[b]-y[i])*l/r)/(l+r);
    });
  }
  // Describe sustained slopes, not unique diagnoses. Mixed-rate superposition
  // invalidates constant-rate slope labels so those are omitted for history.
  function regimes(x,d) {
    const bands=[[0,'radial'],[.25,'bilinear'],[.5,'linear'],[1,'unit'],[-.5,'spherical']];
    const result=[];
    let active;
    for(let i=1;i+1<x.length;i++){
      const slope=d[i-1]>0&&d[i]>0&&d[i+1]>0 ? Math.log(d[i+1]/d[i-1])/Math.log(x[i+1]/x[i-1]):NaN;
      const label=bands.find(([m])=>Math.abs(m-slope)<.085)?.[1];
      if(!label){active=null;continue;}
      if(active?.label!==label){active={label,start:x[i],end:x[i],n:0};result.push(active);}
      active.end=x[i];active.n++;
    }
    return result.filter(r=>r.n>=3 && r.end/r.start>=2);
  }
  function series(T,id,p){
    const f=response(id,p,T.mode,T.rates),sg=sign(T.mode);
    const prediction=T.rows.map(([t])=>{try{const x=f(t);return Number.isFinite(x)?x:null;}catch{return null;}});
    const pressure=prediction.map(v=>v===null?null:p.p0-sg*v);
    const x=T.rows.map(([t])=>shut(T.mode)?p.tp*t/(p.tp+t):t);
    const obsD=derivative(x,T.obs,T.spacing),modelD=derivative(x,prediction,T.spacing);
    const residual=pressure.map((v,i)=>v===null?null:T.rows[i][1]-v);
    const segments=T.mode==='history'?[]:regimes(x,obsD);
    return {prediction,pressure,x,obsD,modelD,residual,segments};
  }
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  // Small, damped normal equations with partial pivoting. At most six fitted
  // parameters. The diagonal damping keeps unconstrained directions finite.
  function solve(a){
    const n=a.length;
    for(let c=0;c<n;c++){
      let j=c;
      for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[j][c]))j=r;
      [a[c],a[j]]=[a[j],a[c]];
      const pivot=a[c][c];
      if(Math.abs(pivot)<1e-24)return null;
      for(let k=c;k<=n;k++)a[c][k]/=pivot;
      for(let i=0;i<n;i++)if(i!==c){
        const f=a[i][c];
        for(let k=c;k<=n;k++)a[i][k]-=f*a[c][k];
      }
    }
    return a.map(r=>r[n]);
  }
  function sample(indices,max){
    if(indices.length<=max)return indices;
    return Array.from({length:max},(_,i)=>indices[Math.round(i*(indices.length-1)/(max-1))]);
  }
  // RSS is always re-evaluated on every in-window observation for comparison.
  // Model variance counts as one parameter. The floor is in field psi squared.
  function score(ss,n,d){
    const m=d+1;
    return n<=m+1 ? null : n*Math.log(Math.max(ss/n,1e-12))+2*m+2*m*(m+1)/(n-m-1);
  }
  function fitOne(T,id,params,keys,refine=false) {
    const def=pick(id);
    if(!def||!Array.isArray(keys)||new Set(keys).size!==keys.length||keys.length>6||keys.length+2>=T.idx.length)fail('free');
    if(!keys.every(k=>k==='k'||(def.params.includes(k)&&k!=='stages')))fail('free');
    const p={...M.defaults(id),...T.p,...params};
    for(const k of ['k',...def.params])if(!valid(k,p[k]))fail('bounds');
    const seed=keys.map(k=>p[k]);
    const bounds=keys.map((k,i)=>{
      const [,,,lo,hi]=fields[k];
      const tr=v=>lo>0?Math.log(v):Math.asinh(v);
      const a=tr(seed[i]),span=k==='k'?Math.log(100):Math.log(1000);
      return {a,lo:Math.max(tr(lo),a-span),hi:Math.min(tr(hi),a+span),
        decode:x=>clamp(lo>0?Math.exp(x):Math.sinh(x),lo,hi)};
    });
    const subset=sample(T.idx,Math.max(12,Math.ceil((refine?360:84)/Math.sqrt(Math.max(1,T.rates.length)))));
    const limit=x=>x.map((v,i)=>clamp(v,bounds[i].lo,bounds[i].hi));
    const evaluate=(x,indices=subset)=>{
      try{
        const values={...p};
        keys.forEach((k,i)=>values[k]=bounds[i].decode(x[i]));
        const predict=response(id,values,T.mode,T.rates);
        let ss=0;const r=[];
        for (const i of indices){
          const e=predict(T.rows[i][0])-T.obs[i];
          if(!Number.isFinite(e))return null;
          ss+=e*e;r.push(e);
        }
        return Number.isFinite(ss)?{x,ss,r,values}:null;
      }catch{return null;}
    };
    const start=bounds.map(b=>b.a), ki=keys.indexOf('k');
    let best=evaluate(start);
    const trySeed=x=>{
      const v=evaluate(limit(x));
      if(v&&(!best||v.ss<best.ss))best=v;
    };
    if(ki!==-1)for(const factor of [.01,.05,.2,.5,2,5,20,100]){
      const x=start.slice();x[ki]+=Math.log(factor);trySeed(x);
    }
    if(!best)fail('domain');
    // Coarse perturbations before local least squares can move a distant fault
    // or a transfer time into the observation interval.
    if(refine)for(let i=0;i<keys.length;i++)if(i!==ki){
      const origin=best.x;
      for(const jump of [-4,-2,-1,1,2,4]){
        const x=origin.slice();x[i]+=jump;trySeed(x);
      }
    }
    let damp=.002,iterations=0;
    for(let step=0;keys.length&&step<(refine?36:12);step++){
      iterations++;
      if(best.ss<1e-18)break;
      const grad=keys.map((_,j)=>{
        const y=best.x.slice();
        const h=y[j]+.00025>bounds[j].hi?-.00025:.00025;
        y[j]+=h;
        const probe=evaluate(y);
        return probe?probe.r.map((v,i)=>(v-best.r[i])/h):best.r.map(()=>0);
      });
      const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
      const system=grad.map((a,i)=>[...grad.map((b,j)=>dot(a,b)*(i===j?1+damp:1)+(i===j?1e-12:0)),-dot(a,best.r)]);
      const delta=solve(system);
      if(!delta)break;
      const trial=evaluate(limit(best.x.map((v,i)=>v+clamp(delta[i],-1.8,1.8))));
      if(trial&&trial.ss<best.ss){
        const gain=(best.ss-trial.ss)/best.ss;
        best=trial;damp=Math.max(1e-7,damp/3);
        if(gain<1e-9)break;
      } else if((damp*=10)>1e5)break;
    }
    const full=evaluate(best.x,T.idx);
    if(!full)fail('domain');
    const n=T.idx.length;
    const edge=keys.filter((_,i)=>Math.min(best.x[i]-bounds[i].lo,bounds[i].hi-best.x[i])<.0005);
    return {id,p:full.values,keys,rmse:Math.sqrt(full.ss/n),aicc:score(full.ss,n,keys.length),
      bias:-sign(T.mode)*full.r.reduce((a,b)=>a+b,0)/n,iterations,edge,n,optimizedOn:keys.length?subset.length:0};
  }
  function run(job,progress=()=>{}){
    const T=test(job.data),ranking=[],rejected=[];
    const ids=job.ids;
    if(!Array.isArray(ids)||!ids.length||ids.length>M.catalog.length||new Set(ids).size!==ids.length)fail('inputs');
    for(const id of ids){
      const def=pick(id);
      if(!def)fail('inputs');
      progress({done:ranking.length+rejected.length,total:ids.length,id});
      try {
        const screen=job.method==='screen';
        const keys=screen?def.fit:job.method==='refine'?job.keys:[];
        ranking.push(fitOne(T,id,screen?{}:job.params,keys,job.method==='refine'));
      }catch(e){
        if(job.method!=='screen')throw e;
        rejected.push({id,reason:e.message});
      }
    }
    if(!ranking.length)fail('domain');
    ranking.sort((a,b)=>a.aicc-b.aicc);
    return {ranking,rejected};
  }
  return {common,fields,initial,modes,shut,sign,pick,valid,parse,test,response,derivative,regimes,series,score,run};
})(typeof module!=='undefined'?require('./pta-models'):PTAModels);
if(typeof module!=='undefined')module.exports=PTAFit;
