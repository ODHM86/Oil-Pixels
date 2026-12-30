'use strict';
// Constant-rate pressure kernel. No wellbore storage, boundaries, anisotropy
// or multiphase correction. See docs/pta.md for normalization and test data.
const OilPTA = (() => {
  const {log,exp,sqrt,PI,pow}=Math, ln2=log(2), gamma=0.5772156649015329;
  // K0 and its integral from 0 to x. Integrate the logarithmic singularity
  // analytically, including the source cell. Beyond 6 use a tail quadrature.
  function tail(x){
    let term=1, sum=1;
    for(let n=1;n<=12;n++) {term*=-((2*n-1)**2)/(8*n*x);sum+=term;}
    return sqrt(PI/(2*x))*exp(-x)*sum;
  }
  function bessel(x,integral=false){
    if(x>6){
      if(!integral) return tail(x);
      if(x>32) return PI/2;
      let remainder=0;
      for(const [u,w] of [[0.2635603197,0.5217556106],[1.413403059,0.3986668111],[3.596425771,0.07594244968],[7.085810006,0.00361175868],[12.64080084,0.00002336997]])
        remainder+=w*tail(x+u)*exp(u);
      return PI/2-remainder;
    }
    let b=ln2-log(x)-gamma, a=1, sum=integral?b+1:b;
    for(let n=1;n<=22;n++){
      a*=x*x/(4*n*n); b+=1/n;
      const d=2*n+1;
      sum+=integral?a*(b+1/d)/d:a*b;
      if(a<1e-17) break;
    }
    return integral?x*sum:sum;
  }
  function fact(x){let z=1;for(let i=2;i<=x;i++)z*=i;return z;}
  const weights=Array.from({length:10},(_,j)=>{
    const i=j+1; let v=0;
    for(let k=Math.ceil(i/2);k<=Math.min(i,5);k++)
      v+=k**5*fact(2*k)/(fact(5-k)*fact(k)*fact(k-1)*fact(i-k)*fact(2*k-i));
    return (i%2?1:-1)*v/i;
  });
  // Symmetric two-wing fracture. Unknowns are fractional influxes in one
  // wing. Uniform panel widths permit reuse of the two K0 influence vectors.
  function fracture(a,fc,n=20){
    const d=a/n, c=PI/(fc*n);
    const panel=new Float64Array(2*n);
    let prev=0;
    for(let i=0;i<2*n;i++){
      const end=bessel((i+.5)*d,true);
      panel[i]=(end-prev)*(i?.5:1)/d;
      prev=end;
    }
    const m=new Float64Array(n*n), q=new Float64Array(n).fill(1);
    for(let i=0;i<n;i++) for(let j=0;j<n;j++)
      m[n*i+j]=panel[Math.abs(i-j)]+panel[i+j+1]+c*(Math.min(i,j)+.5-(i===j?.125:0));
    for(let k=0;k<n;k++)for(let i=k+1;i<n;i++){
      const f=m[i*n+k]/m[k*n+k];
      for(let j=k+1;j<n;j++)m[i*n+j]-=f*m[k*n+j];
      q[i]-=f*q[k];
    }
    let total=0;
    for(let i=n-1;i>=0;i--){
      for(let j=i+1;j<n;j++)q[i]-=m[i*n+j]*q[j];
      q[i]/=m[i*n+i];total+=q[i];
    }
    return 1/total;
  }
  // Invert p_bar(s)=Z(s)/s with ten Stehfest terms. lambda uses the same
  // reference length as tD. Slabs use a diffusion time scaled by 3.
  function pressure(t,{family='hf',fc=PI,omega=.05,lambda=1e-5},n=20){
    if(!(t>0&&fc>0&&omega>0&&omega<1&&lambda>0))throw Error('domain');
    let v=0;
    weights.forEach((w,j)=>{
      const s=(j+1)*ln2/t;
      const u=(1-omega)*s/lambda, z=sqrt(3*u);
      const f=family==='hf'?1:omega+(1-omega)*(family==='slab'?Math.tanh(z)/z:1/(1+u));
      const a=sqrt(s*f);
      v+=w*(family==='hf'||family==='combined'?fracture(a,fc,n):bessel(a));
    });
    return v;
  }
  // Three-point log-time derivative on uneven spacing. Never fill end points.
  function derivative(rows){
    return rows.map(([t,p],i)=>{
      if(!i||i===rows.length-1)return null;
      const [l,y]=rows[i-1],[r,z]=rows[i+1],a=log(t/l),b=log(r/t);
      return ((p-y)*b/a+(z-p)*a/b)/(a+b);
    });
  }
  const pow10=x=>10**x;
  const isFrac=f=>f==='hf'||f==='combined';
  // Log-spaced tables with log-log interpolation. Extrapolation is forbidden.
  function curve(model){
    const hf=isFrac(model.family),lo=hf?-4:-1,hi=hf?9:15,dp=[];
    for(let i=0;i<=(hi-lo)*10;i++)dp.push(log(pressure(pow10(lo+i/10),model)));
    return {model,lo,dp};
  }
  function lookup(c,t){
    const x=10*(Math.log10(t)-c.lo),i=Math.floor(x);
    if(i<0 || i+1>=c.dp.length) return NaN;
    return exp(c.dp[i]+(c.dp[i+1]-c.dp[i])*(x-i));
  }
  function predict(c,k,L,b,t){
    const scale=.0002637*k/(b.phi*b.mu*b.ct*L*L),amplitude=141.2*b.q*b.B*b.mu/(k*b.h);
    const d=u=>lookup(c,u*scale);
    return amplitude*(b.tp>0 ? d(b.tp)+d(t)-d(b.tp+t):d(t));
  }
  function parse(s,b){
    const rows=[];
    for(const line of s.trim().split(/\r?\n/)){
      if(!line.trim()) continue;
      const f=line.trim().split(/[,;\s]+/);
      if(!rows.length&&/^(t|time|tiempo|hours|hr|h)$/i.test(f[0]))continue;
      const t=Number(f[0]),p=Number(f[1]);
      const v=b.tp>0?p-b.p0:b.p0-p;
      if(f.length!==2 || !Number.isFinite(p) || !(p>0&&v>0&&t>0&&t<=1e7) || (rows.length&&t<=rows.at(-1)[0]))throw Error('samples');
      rows.push([t,v]);
    }
    if(rows.length<5||rows.length>5000)throw Error('count');
    return rows;
  }
  // Fit positive pressure changes by equal relative (log) error. Stage the
  // expensive convolution once per model; refine the physical scales locally.
  function fit(rows,b){
    if(![b.k,b.L,b.B,b.mu,b.ct,b.q,b.h,b.p0,b.phi,b.fc,b.omega,b.lambda].every(x=>Number.isFinite(x)&&x>0)||
       !(b.omega<1&&b.phi<=1&&b.tp>=0&&Number.isFinite(b.tp)))throw Error('domain');
    const hf=isFrac(b.family), variants=[], matches=[];
    const sweep=(key,choices)=>b.manual?[b[key]]:[...new Set([b[key],...choices])];
    const fcs=hf?sweep('fc',[.2*PI,PI,2*PI,10*PI,20*PI,100*PI]):[b.fc];
    const ws=hf?[b.omega]:sweep('omega',[.005,.02,.05,.1,.25,.5]);
    const ls=hf?[b.lambda]:sweep('lambda',[-8,-7,-6,-5,-4,-3,-2].map(pow10));
    const sub=rows.filter((_,i)=>i%Math.ceil(rows.length/120)===0||i===rows.length-1);
    for(const fc of fcs)for(const omega of ws)for(const lambda of ls){
      const c=curve({family:b.family,fc,omega,lambda});
      let best={score:Infinity};
      function evaluate(x,y){
        const k=b.k*pow10(x),L=b.L*pow10(y);
        let ss=0;
        for(const [t,v] of sub){
          const f=predict(c,k,L,b,t);
          if(!(f>0))return;
          ss+=log(f/v)**2;
        }
        if(ss<best.score)best={x,y,k,L,score:ss,c};
      }
      if(b.manual)evaluate(0,0);
      else {
        for(let i=-12;i<=12;i++)
          for(let j=hf?-8:0;j<=(hf?8:0);j++)evaluate(i/6,j/8);
        for(let n=1;n<=9&&best.c;n++){
          const {x,y}=best;
          for(let i=-2;i<=2;i++)for(let j=hf?-2:0;j<=(hf?2:0);j++){
            const a=x+i/(6*2**n),d=y+j/(8*2**n);
            if(Math.abs(a)<=2&&Math.abs(d)<=1)evaluate(a,d);
          }
        }
      }
      if(best.c){
        best.score=sqrt(best.score/sub.length);
        matches.push(best);
      }
    }
    matches.sort((a,b)=>a.score-b.score);
    if(!matches.length)throw Error('range');
    const pick=matches[0];
    for(const m of matches.slice(0,7))variants.push({...m.c.model,score:m.score,k:m.k,L:m.L,
      points:sub.map(([t])=>[t,predict(m.c,m.k,m.L,b,t)])});
    const modelled=rows.map(([t])=>[t,predict(pick.c,pick.k,pick.L,b,t)]);
    const obs=derivative(rows),pred=derivative(modelled);
    const rmse=sqrt(rows.reduce((v,[,p],i)=>v+(modelled[i][1]-p)**2,0)/rows.length);
    return {variants,modelled,obs,pred,rmse,edge:Math.abs(pick.x)>1.99||Math.abs(pick.y)>.99};
  }
  return {pressure,derivative,fit,parse,curve,lookup,predict,isFrac};
})();
if(typeof module!=='undefined')module.exports=OilPTA;
else if(typeof document==='undefined') self.onmessage=({data})=>{
  try {self.postMessage(OilPTA.fit(data.rows,data.inputs));}
  catch(e){self.postMessage({error:e.message});}
};
