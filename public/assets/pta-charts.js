'use strict';
// Render in SVG so chart downloads have editable labels, units and points.
// Missing and nonpositive log ordinates break the path. The fitted pressure
// retains its sign in history, semilog and residual views.
function drawPTA(host,T,S,view,modelName){
  const {t,convert,num}=Study, P=convert('psia'),D=convert('psi'),Q=convert('STB/d');
  const diagnostic=view==='diagnostic',history=view==='history',resid=view==='residual';
  const horner=view==='semi'&&PTAFit.shut(T.mode);
  const xs=T.rows.map(([h],i)=>diagnostic?S.x[i]:horner?(T.p.tp+h)/h:h);
  const logX=diagnostic||view==='semi';
  const finite=Number.isFinite;
  const asc=(a,b)=>a-b;
  const Xs=xs.filter(x=>finite(x)&&(!logX||x>0)).sort(asc);
  const convertArray=(a,u)=>a.map(x=>finite(x)?u.show(x):null);
  const teal='#007761',amber='#bb560e',navy='#164876';
  const lines=[];
  if(diagnostic){
    lines.push([t('Δp measured|Δp medida'),convertArray(T.obs,D),teal,true],
      [t('Δp model|Δp modelo'),convertArray(S.prediction,D),teal,false],
      [t('Derivative|Derivada'),convertArray(S.obsD,D),amber,true],
      [t('Model derivative|Derivada del modelo'),convertArray(S.modelD,D),amber,false]);
  }else if(resid){
    lines.push([t('Measured − model|Medida − modelo'),convertArray(S.residual,D),amber,true]);
  }else{
    lines.push([t('Bottomhole pressure|Presión de fondo'),T.rows.map(r=>P.show(r[1])),navy,true],
      [t('Model|Modelo'),convertArray(S.pressure,P),teal,false]);
  }
  const canPlot=v=>finite(v)&&(!diagnostic||v>0);
  const vals=lines.flatMap(l=>l[1].filter((v,i)=>canPlot(v)&&(!logX||xs[i]>0)));
  if(!vals.length){host.innerHTML=empty(t('No positive changes to plot. See History.|Sin cambios positivos. Consulte Historial.'));return;}
  const x0=logX?Math.floor(Math.log10(Xs[0])):0;
  const x1=logX?Math.max(x0+1,Math.ceil(Math.log10(Xs.at(-1)))):Xs.at(-1);
  const top=34,bottom=history?236:307,left=79,right=746;
  let lo=Math.min(...vals),hi=Math.max(...vals);
  if(diagnostic){lo=Math.floor(Math.log10(lo));hi=Math.max(lo+1,Math.ceil(Math.log10(hi)));}
  else if(resid){hi=Math.max(Math.abs(lo),Math.abs(hi),.000001)*1.12;lo=-hi;}
  else {const pad=Math.max(.001,(hi-lo)*.1);lo-=pad;hi+=pad;}
  const mapX=v=>left+(right-left)*((logX?Math.log10(v):v)-x0)/(x1-x0);
  const mapY=v=>bottom-(bottom-top)*((diagnostic?Math.log10(v):v)-lo)/(hi-lo);
  const axisX=horner?'(tp + Δt) / Δt':diagnostic&&PTAFit.shut(T.mode)?t('Equivalent time (h)|Tiempo equivalente (h)'):t('Elapsed time (h)|Tiempo transcurrido (h)');
  const axisY=diagnostic?'Δp · dΔp/d ln t ('+D.label+')':resid?t('Residual|Residuo')+' ('+D.label+')':'BHP ('+P.label+')';
  const label=x=>x!==0&&(Math.abs(x)<.001||Math.abs(x)>=1e5)?x.toExponential(1):String(+x.toPrecision(6));
  const tick=(x,y,v,anchor='start')=>`<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(v)}</text>`;
  let grid='',plots='',legend='',cursor=left;
  const xstep=logX?Math.ceil((x1-x0)/8):(x1-x0)/6;
  for(let i=0;i<12;i++){
    const v=x0+i*xstep;if(v>x1+xstep*.01)break;
    const x=mapX(logX?10**v:v);
    grid+=`<path d="M${x} ${top}V307"/>`+tick(x,327,label(logX?10**v:v),'middle');
  }
  const ystep=diagnostic?Math.ceil((hi-lo)/6):(hi-lo)/5;
  for(let j=0;j<9;j++){
    const v=lo+j*ystep;if(v>hi+ystep*.01)break;
    const y=mapY(diagnostic?10**v:v);
    grid+=`<path d="M${left} ${y}H${right}"/>`+tick(left-9,y+4,label(diagnostic?10**v:v),'end');
  }
  if(resid)plots+=`<path d="M${left} ${mapY(0)}H${right}" stroke="#66788b" stroke-dasharray="6 4"/>`;
  const at=h=>T.mode==='history'?T.rates.reduce((q,[a,b])=>a<=h?b:q,0):
    PTAFit.shut(T.mode)?0:T.mode==='injection'?-T.p.q:T.p.q;
  if(history){
    const steps=T.mode==='history'?T.rates:[[0,at(0)]],vs=steps.map(r=>Q.show(r[1]));
    const base=Math.min(0,...vs),peak=Math.max(0,...vs),scale=peak-base||1;
    const y=v=>303-36*(v-base)/scale;
    const path=steps.map(([h],i)=>(i?'H'+mapX(h)+'V':'M'+left+' ')+y(vs[i])).join('')+'H'+right;
    plots+=tick(left,258,t('Rate|Caudal')+' · '+Q.label)+tick(left-9,272,label(peak),'end')+tick(left-9,307,label(base),'end')+
      `<path d="${path}" stroke="${amber}" stroke-width="2.2" fill="none"/>`;
  }
  for(const [name,values,color,dots] of lines){
    let d='',on=false;
    values.forEach((v,i)=>{
      if(!canPlot(v)||(logX&&xs[i]<=0)){on=false;return;}
      const pos=mapX(xs[i]).toFixed(2)+' '+mapY(v).toFixed(2);
      d+=(dots?'M':on?'L':'M')+pos+(dots?'h.01':'');on=true;
    });
    plots+=`<path d="${d}" fill="none" stroke="${color}" stroke-width="${dots?4:2}" opacity="${dots?.73:1}" stroke-linecap="round"/>`;
    legend+=`<path d="M${cursor} 384h${dots?'.1':14}" stroke="${color}" stroke-width="${dots?6:3}" stroke-linecap="round"/>`+tick(cursor+21,389,name);
    cursor+=Math.max(155,8*name.length+34);
  }
  host.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 782 404" role="img" aria-label="${esc(modelName+' · '+axisY)}" style="font:13px Arial,sans-serif;fill:#324e63;background:white">
    ${tick(left,20,axisY)}${tick(right,20,modelName,'end')}
    <g stroke="#e0e9ee" fill="none">${grid}</g>${plots}${tick((right+left)/2,355,axisX,'middle')}${legend}
    <path data-cross="" stroke="#607789" stroke-dasharray="3 4" fill="none"/></svg><small data-readout></small>`;
  const svg=host.querySelector('svg'),output=host.querySelector('small');
  const read=i=>{
    output.textContent='t = '+num(T.rows[i][0])+' h   ·   '+lines.map(([name,values])=>name+' '+num(values[i])).join('  ·  ')+
      (history?'  ·  q = '+num(Q.show(at(T.rows[i][0])))+' '+Q.label:'');
  };
  read(T.idx.at(-1));
  svg.onpointermove=e=>{
    const rect=svg.getBoundingClientRect(),x=(e.clientX-rect.left)*782/rect.width;
    let best=Infinity,j=0;
    xs.forEach((v,i)=>{const diff=Math.abs(mapX(v)-x);if(diff<best){best=diff;j=i;}});
    if(!finite(best))return;
    svg.querySelector('[data-cross]').setAttribute('d','M'+mapX(xs[j])+' 34V307');
    read(j);
  };
  svg.onpointerleave=()=>{svg.querySelector('[data-cross]').removeAttribute('d');read(T.idx.at(-1));};
}
