'use strict';
// Sliding controls use the exact nodal solver and a monotonically increasing
// request id. A delayed response may never replace a newer operating point.
function mountOverviewLab(){
  const target=$('#overviewLab');
  target.innerHTML=`<details class="card op-quick"><summary>IPR / VLP · Field lab</summary><div></div></details>`;
  const detail=target.firstElementChild;
  detail.ontoggle=()=>{if(detail.open&&!detail.dataset.mounted){detail.dataset.mounted='1';mountNodal(detail.lastElementChild);}};
}
function mountNodal(target){
  const {t,convert,num}=Study;
  const sliders={pr:['Reservoir pressure|Presión de yacimiento','psia',3000,4200,100,3400],
    pi:['Productivity index|Índice de productividad','STB/d/psi',.6,2,.1,1.2],
    whp:['Wellhead pressure|Presión de cabezal','psia',100,650,25,250],water_cut:['Water cut|Corte de agua','%',0,90,5,30]};
  const values=Object.fromEntries(Object.entries(sliders).map(([k,v])=>[k,v[5]]));
  let timer,serial=0;
  function paint(){
    if(!target.isConnected)return;
    target.setAttribute('translate','no');
    target.innerHTML=`<div class="op-nodal"><div><h2>${t('IPR and VLP|IPR y VLP')}</h2><small>${t('Synthetic well · 7,500 ft TVD|Pozo sintético · 7,500 pies de PVV')}</small>
      ${Object.entries(sliders).map(([k,[label,u,min,max,step]])=>`<label for="quick-${k}">${t(label)}<b></b>
      <input id="quick-${k}" type="range" min="${min}" max="${max}" step="${step}" value="${values[k]}" data-quick="${k}"></label>`).join('')}
      <small>${t('Composite Vogel inflow and Beggs–Brill lift. Fixed defaults are included in the JSON snapshot.|Afluencia compuesta de Vogel y flujo de Beggs–Brill. El archivo JSON incluye los supuestos fijos.')}</small>
    </div><div><div class="line"><b style="color:#1165bc">IPR</b><b style="color:#bf640c">VLP</b></div>
      <div class="chart"></div><div class="pta-numbers" role="status"></div></div></div>`;
    const plot=$('.chart',target),note=$('[role=status]',target);
    function update(){
      for(const el of $$('[data-quick]',target)){
        const k=el.dataset.quick;values[k]=+el.value;
        const unit=convert(sliders[k][1]);el.previousElementSibling.textContent=num(unit.show(values[k]))+' '+unit.label;
      }
      note.textContent=t('Calculating…|Calculando…');
      target.querySelector('.op-snapshot')?.remove();
      plot.style.opacity='.4';
      clearTimeout(timer);const n=++serial;
      timer=setTimeout(async()=>{
        try{
          const r=await api('compute',{mode:'nodal',inputs:{...values}});
          if(!target.isConnected||serial!==n)return;
          const [q,p,o,a]=r.metrics.map(m=>m.value),X=convert('STB/d'),Y=convert('psia');
          const series=r.charts[0].series.map((s,i)=>({label:i?'VLP':'IPR',color:i?'#bf640c':'#1165bc',unit:Y.label,
            points:s.points.map(([x,y])=>y==null?null:[X.show(x),Y.show(y)])}));
          plot.style.opacity='1';
          plot.redraw=()=>chart(plot,series,{marker:q==null?null:[X.show(q),Y.show(p)],markerUnits:[X.label,Y.label],xLabel:'qL · '+X.label,yLabel:'Pwf · '+Y.label});
          plot.redraw();
          note.innerHTML=q==null?t('No verified intersection.|Sin intersección verificada.'):
            [['qo',o,X],['Pwf',p,Y],['Δp',values.pr-p,convert('psi')],['AOF (qL)',a,X]].map(([label,v,u])=>`<b>${label}  ${num(u.show(v))} ${u.label}</b>`).join('');
          opCapture('nodal',r.inputs,r,target);
        }catch(e){if(serial===n)note.textContent=opText(e.message);}
      },130);
    }
    target.oninput=update;update();
  }
  Study.watch(paint);paint();
  window.addEventListener('sf-before-render',()=>{clearTimeout(timer);serial++;},{once:true});
}

async function openLab(turn){
  const {t,convert,num}=Study;
  const el=$('#content');
  el.innerHTML=heading(button('nav','App Store','store','','store'),'IPR / VLP')+'<section class="card study-box" id="quick"></section><section class="card study-box" id="benchmark" translate="no"></section>';
  mountNodal($('#quick'));
  const data=await Promise.all(['eia','texas'].map(async id=>{
    const res=await fetch('samples/'+id+'-oil.csv');
    if(!res.ok)throw Error('Benchmark unavailable.');
    return (await res.text()).trim().split(/\r?\n/).slice(1).map(r=>r.split(',')).filter(([m])=>m>='2020-01'&&m<='2025-12').map(([month,v])=>{
      const days=new Date(Date.UTC(+month.slice(0,4),+month.slice(-2),0)).getUTCDate();
      return {month,days,daily:id==='texas'?+v/days:+v*1000,total:id==='texas'?+v:+v*days};
    });
  }));
  if(turn!==requestId)return;
  const box=$('#benchmark');
  let index=0,year='2025';
  function paint(){
    const fluid=convert('bbl/d'),vol=convert('bbl');
    const rows=data[index].filter(r=>year==='all'||r.month.startsWith(year)),total=rows.reduce((s,r)=>s+r.total,0);
    box.innerHTML=`<div class="line wrap"><h2 class="grow">${t('Public benchmarks|Referencias públicas')}</h2>${select('year',t('Period|Periodo'),[['all','2020–2025'],2020,2021,2022,2023,2024,2025],year)}</div>
      <div class="line wrap">${[t('U.S. crude · EIA|Crudo de EE. UU. · EIA'),t('Texas statewide · RRC|Estado de Texas · RRC')].map((n,i)=>`<button data-benchmark="${i}" aria-pressed="${i===index}" class="${i===index?'primary':''}">${n}</button>`).join('')}</div>
      <p>${index?t('RRC crude from oil wells. Condensate excluded. Daily averages are derived from monthly barrels.|Crudo de pozos de aceite de la RRC. Excluye condensado. Promedios diarios a partir de barriles mensuales.'):t('EIA monthly average U.S. crude rates. Period volumes use actual calendar days.|Caudales medios mensuales de crudo de EE. UU. de la EIA. Los volúmenes usan días naturales.')}</p>
      <div class="line wrap"><b>${fmt(vol.show(total),0)} ${vol.label}</b><a href="samples/SOURCES.txt" target="_blank" rel="noopener">${t('Sources and units|Fuentes y unidades')}</a></div>
      <div class="chart"></div><details><summary>${t('View monthly table|Ver tabla mensual')}</summary>${table([t('Month|Mes'),fluid.label,vol.label],rows.map(r=>`<tr><td>${r.month}</td><td>${num(fluid.show(r.daily))}</td><td>${num(vol.show(r.total))}</td></tr>`).join(''))}</details>`;
    const plot=$('.chart',box);
    plot.redraw=()=>chart(plot,[{label:index?'RRC':'EIA',color:'#007665',unit:fluid.label,points:rows.map((r,i)=>[i,fluid.show(r.daily)])}],{dates:rows.map(r=>r.month+'-01'),zero:false,yLabel:fluid.label});plot.redraw();
    $$('[data-benchmark]',box).forEach(el=>el.onclick=()=>{index=+el.dataset.benchmark;paint();});
    $('[name=year]',box).onchange=e=>{year=e.target.value;paint();};
    opCapture('benchmark',{source:index?'RRC':'EIA',year,rows},{barrels:total},box);
  }
  Study.watch(paint);paint();
}
