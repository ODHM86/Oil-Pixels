'use strict';
// The solver runs off the UI thread and is terminated on edits or navigation.
// Imported pressure/time pairs never leave the operator's browser.
function openPTA(){
  const {convert,t,num,form,read,watch}=Study;
  const methods=[
    ['hf','Hydraulic fracture · Cinco-Ley & Samaniego|Fractura hidráulica · Cinco-Ley y Samaniego'],
    ['wr','NFR · Warren–Root|Yacimiento naturalmente fracturado · Warren–Root'],
    ['slab','NFR · transient slabs|Yacimiento naturalmente fracturado · bloques planos'],
    ['combined','Hydraulic fracture in NFR · coupled|Fractura hidráulica en medio de doble porosidad']
  ];
  const fields={
    p0:['Reference pressure|Presión de referencia','psia',4500,1,50000],
    tp:['Prior flow time|Tiempo de flujo previo','h',0,0,1e7],
    q:['Constant oil rate|Caudal de aceite constante','STB/d',240,.01,1e6],
    B:['Oil volume factor|Factor volumétrico','RB/STB',1.15,.1,10],
    h:['Net pay|Espesor neto','ft',60,.01,1e5],mu:['Viscosity|Viscosidad','cP',1.2,.001,1e5],
    phi:['Porosity|Porosidad','fraction',.18,.001,1],ct:['Total compressibility|Compresibilidad total','1/psi',.000012,1e-10,.01],
    k:['Permeability seed|Permeabilidad inicial','md',5,.00001,1e5],
    L:['Half-length|Semilongitud','ft',150,.001,1e5],
    fc:['FCD','',Math.PI,.01,1e5],omega:['Storage fraction ω|Fracción de almacenamiento ω','',.05,.0001,.9999],
    lambda:['Transfer λ|Transferencia λ','',1e-5,1e-14,10]
  };
  let family='hf',manual=false,displayed=window.sfUnits.metric;
  let data={},samples='',worker,fit,rows,active,source='example';
  function cancel(){worker?.terminate();worker=null;}
  window.addEventListener('sf-before-render',cancel,{once:true});
  function params(){
    const f=OilPTA.isFrac(family);
    const {fc,lambda,omega,...base}=fields;
    if(!f)base.L=['Well radius|Radio del pozo','ft',.3,.001,100];
    if(f)base.fc=fc;
    if(family!=='hf')Object.assign(base,{omega,lambda});
    return base;
  }
  function reset(){
    data={...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v[2]])),family};
    if(!OilPTA.isFrac(family))data.L=.3;
    else if(family==='combined')data.lambda=.1;
    const c=OilPTA.curve(data),unit=convert('psia');
    samples=Array.from({length:45},(_,i)=>{
      const time=10**(-1+i/10),dp=OilPTA.predict(c,data.k,data.L,data,time);
      return time.toPrecision(10)+','+unit.show(data.p0-dp).toPrecision(12);
    }).join('\n');
    manual=false;source='example';fit=null;paint();run();
  }
  function invalidate(){
    $('#pta-results').parentElement.querySelector(':scope > .op-snapshot')?.remove();

    cancel();fit=null;source='input';
    $('#pta-status').textContent=t('Inputs changed. Run a new match.|Los datos cambiaron. Vuelva a ajustar.');
    $('#pta-results').replaceChildren();
  }
  function paint(){
    displayed=window.sfUnits.metric;
    active=params();
    $('#content').innerHTML=heading(user.automatedPTA?button('nav','Automated PTA','autoPTA','primary','autoPTA'):user.installer?button('nav','Install Automated PTA','plus','','administration'):'',t('Constant-rate oil tests · single-phase, infinite-acting reservoir|Pruebas de aceite a caudal constante en un yacimiento monofásico infinito'))+
    `<div class="study" translate="no"><div class="card study-select">
      ${select('model',t('Type curve family|Familia de curvas tipo'),methods.map(([id,label])=>[id,t(label)]),family)}
      ${select('strategy',t('Matching|Ajuste'),[['auto',t('Automatic match|Ajuste automático')],['manual',t('Evaluate specified values|Evaluar valores indicados')]],manual?'manual':'auto')}
      <button id="pta-example">${t('Load example|Cargar ejemplo')}</button></div>
      <div class="study-grid"><form id="pta-form" class="card study-box">
      <h2>${t('Test conditions|Condiciones de la prueba')}</h2>
      <p>${t('For drawdown use initial pressure and zero prior hours. For buildup use the last flowing pressure and the preceding production time.|Para abatimiento use presión inicial y cero horas previas. Para restauración use la última presión de flujo y el tiempo de producción anterior.')}</p>
      <div class="study-fields">${form(active,data)}</div>
      <label>${t('Elapsed time and bottomhole pressure|Tiempo transcurrido y presión de fondo')} · h, ${convert('psia').label}
        <textarea name="samples" maxlength="350000" rows="6" required spellcheck="false">${esc(samples)}</textarea></label>
      <label>${t('Paste pairs above or load CSV / TSV|Pegue pares arriba o cargue CSV / TSV')}<input id="pta-file" type="file" accept=".csv,.tsv,.txt"></label>
      <button class="primary wide">${t('Run match|Ejecutar ajuste')}</button></form>
      <div><section class="card study-box"><p id="pta-status" aria-live="polite"></p><div id="pta-results"></div></section>
      <section class="card study-box"><h2>${t('Model assumptions|Supuestos del modelo')}</h2>
      <p class="study-equation">tD = 0.0002637 kt / (φ μ ct L²) <br>Δp = 141.2 q B μ pD / (k h) <br>FCD = kf wf / (k xf)</p>
      <p>${t('Field units. L is the fracture half-length or the well radius for radial NFR. Transfer λ uses that same length. Combined mode holds ω and λ fixed. No skin, wellbore storage or external boundaries.|Unidades de campo. L es la semilongitud de fractura o el radio del pozo para flujo radial. La transferencia λ usa la misma longitud. El modo combinado fija ω y λ. Sin daño, almacenamiento de pozo ni fronteras externas.')}</p>
      <small>${t('Automatic search spans 0.01–100 times the permeability seed and 0.1–10 times the half-length. Check competing matches. A good fit can be nonunique.|La búsqueda abarca de 0.01 a 100 veces la permeabilidad inicial y de 0.1 a 10 veces la semilongitud. Compare alternativas. Un buen ajuste puede tener varias soluciones.')}</small></section></div></div></div>`;
    const f=$('#pta-form');
    f.oninput=invalidate;
    f.onsubmit=e=>{e.preventDefault();run();};
    $('#pta-file').onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      if(file.size>350000)return fail('count');
      try {f.elements.samples.value=await file.text();invalidate();}catch{fail('samples');}
    };
    $('[name=model]').onchange=e=>{
      const was=OilPTA.isFrac(family);
      data={...data,...read(f,active,displayed)};samples=f.elements.samples.value;family=e.target.value;
      if(source==='example')return reset();
      if(OilPTA.isFrac(family)!==was)data.L=OilPTA.isFrac(family)?150:.3;
      paint();invalidate();
    };
    $('[name=strategy]').onchange=e=>{manual=e.target.value==='manual';invalidate();};
    $('#pta-example').onclick=reset;
    if(fit)results();
  }
  function fail(code){
    $('#pta-results').replaceChildren();
    $('#pta-status').textContent=t(({
      samples:'Use positive increasing hours and positive absolute pressures. Check drawdown or buildup direction.|Use horas positivas crecientes y presiones absolutas positivas. Verifique el sentido de la prueba.',
      count:'Use 5–5,000 rows under 350 kB.|Use de 5 a 5000 filas y menos de 350 kB.',
      range:'Times outside the model table. Review the permeability, length and time units.|Tiempos fuera de la tabla. Revise la permeabilidad, longitud y unidad de tiempo.'
    })[code]||'Could not evaluate the test. Check the inputs.|No se pudo evaluar la prueba. Revise los datos.');
  }
  function run(){
    cancel();fit=null;
    const f=$('#pta-form');
    data={...data,...read(f,active,displayed),manual,family};samples=f.elements.samples.value;
    try{
      const u=convert('psia');
      rows=OilPTA.parse(samples,{...data,p0:u.show(data.p0)}).map(([a,b])=>[a,u.base(b)]);
      $('#pta-status').textContent=t('Evaluating type curves…|Evaluando curvas tipo…');
      $('#pta-results').replaceChildren();
      const task=worker=new Worker('assets/pta.js?v=1.7.0');
      task.onmessage=e=>{if(task!==worker)return;cancel();if(e.data.error)return fail(e.data.error);fit=e.data;results();};
      task.onerror=()=>{cancel();fail();};
      task.postMessage({inputs:data,rows});
    }catch(e){fail(e.message);}
  }
  function results(){
    const m=fit.variants[0],hf=OilPTA.isFrac(family),P=convert('psi'),L=convert('ft'),C=convert('md·ft');
    opCapture('pta',{...data,rows},{k:m.k,L:m.L,fc:m.fc,omega:m.omega,lambda:m.lambda,family,rmse:fit.rmse,curve:fit.modelled},$('#pta-results').parentElement);
    const ranked=fit.variants.map(a=>[...(hf?[num(a.fc)]:[num(a.omega),num(a.lambda)]),num(a.k),num(L.show(a.L)),num(a.score)]);
    $('#pta-status').textContent=(source==='example'?t('Synthetic example|Ejemplo sintético'):t('Input series|Serie de entrada'))+' · '+rows.length+' '+t('readings|lecturas');
    $('#pta-results').innerHTML=`<div class="line between wrap"><h2>${t('Pressure and log derivative|Presión y derivada logarítmica')}</h2><button id="pta-export">${icon('download')}CSV</button></div>
      <div class="pta-numbers"><b>k = ${num(m.k)} md</b>${hf?`<b>xf = ${num(L.show(m.L))} ${L.label}</b><b>kf wf = ${num(C.show(m.fc*m.k*m.L))} ${C.label}</b>`:`<b>ω = ${num(m.omega)}</b><b>λ = ${num(m.lambda)}</b>`}
      <b>RMSE = ${num(P.show(fit.rmse))} ${P.label}</b></div>
      <div id="pta-plot"></div>
      <small>${t('Circles show readings. Solid lines show the selected fit. Green is Δp, orange is dΔp/d ln t. Gray lines show other fitted curves. Nonpositive derivatives appear only in CSV.|Los círculos son datos y las líneas continuas son el ajuste. Verde indica Δp y naranja dΔp/d ln t. Las curvas grises son alternativas. Las derivadas no positivas solo aparecen en CSV.')}</small>
      ${fit.edge||m.score>.1?`<p class="warning">${t('Search boundary or poor fit. Review the model and inputs.|Límite de búsqueda o ajuste deficiente. Revise el modelo y los datos.')}</p>`:''}
      <h3>${t('Matches by log error|Ajustes por error logarítmico')}</h3>${table([...(hf?['FCD']:['ω','λ']),'k (md)','L ('+L.label+')','RMS ln Δp'],ranked.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join(''))}`;
    $('#pta-export').onclick=()=>{
      const output=rows.map(([h,p],i)=>({hours:h,delta:P.show(p),match:P.show(fit.modelled[i][1]),derivative:fit.obs[i]==null?null:P.show(fit.obs[i]),model_derivative:fit.pred[i]==null?null:P.show(fit.pred[i]),unit:P.label}));
      csv('pta-'+family,output,Object.keys(output[0]));
    };
    ptaGraph($('#pta-plot'),rows,fit,P);
  }
  watch(()=>{
    const f=$('#pta-form'),pending=!!worker;
    data={...data,...read(f,active,displayed)};samples=f.elements.samples.value;
    if(displayed!==window.sfUnits.metric){
      const from=convert('psia',displayed),to=convert('psia');
      samples=samples.split(/\r?\n/).map(line=>line.replace(/^(\s*[\d.eE+-]+[,;\s]+)([\d.eE+-]+)\s*$/,(_,a,b)=>Number.isFinite(+b)?a+to.show(from.base(+b)).toPrecision(14):_)).join('\n');
    }
    paint();if(pending)run();else if(!fit)invalidate();
  });
  reset();
}

// Both axes are logarithmic. Segment gaps at nonpositive derivatives instead
// of dragging the diagnostic curve to a fabricated minimum.
function ptaGraph(el,rows,fit,P) {
  const values=[...rows,...fit.modelled,...fit.variants.flatMap(a=>a.points)].map(p=>p[1]).concat(fit.pred,fit.obs).filter(v=>v>0).map(P.show);
  const lo=Math.floor(Math.log10(rows[0][0])),hi=Math.ceil(Math.log10(rows.at(-1)[0]));
  const min=Math.floor(Math.log10(Math.min(...values))),max=Math.max(min+1,Math.ceil(Math.log10(Math.max(...values))));
  const x=v=>64+520*(Math.log10(v)-lo)/(hi-lo), y=v=>297-260*(Math.log10(P.show(v))-min)/(max-min);
  let s=`<text x="10" y="18">Δp (${P.label})</text><text x="586" y="340" text-anchor="end">t (h)</text>`;
  for(let i=lo;i<=hi;i+=Math.ceil((hi-lo)/7)){
    const px=x(10**i);s+=`<path d="M${px} 37V297"/><text x="${px}" y="318" text-anchor="middle">1e${i}</text>`;
  }
  for(let i=min;i<=max;i+=Math.ceil((max-min)/8)){
    const py=y(P.base(10**i));s+=`<path d="M64 ${py}H584"/><text x="54" y="${py+4}" text-anchor="end">1e${i}</text>`;
  }
  function line(points,color,dots=false){
    let last=false,d='';
    for(const [a,b] of points){
      if(!(b>0)){last=false;continue;}
      if(dots)s+=`<circle cx="${x(a)}" cy="${y(b)}" r="2.7" fill="white" stroke="${color}" stroke-width="1.5"><title>${Study.num(a)} h · ${Study.num(P.show(b))} ${P.label}</title></circle>`;
      else d+=(last?'L':'M')+x(a)+' '+y(b);
      last=true;
    }
    if(d)s+=`<path d="${d}" stroke="${color}" stroke-width="${color==='#bdcbd3'?1:2.4}"/>`;
  }
  fit.variants.slice(1).forEach(a=>line(a.points,'#bdcbd3'));
  line(fit.modelled,'#007763');line(rows,'#007763',true);
  line(rows.map(([a],i)=>[a,fit.pred[i]]),'#c16613');line(rows.map(([a],i)=>[a,fit.obs[i]]),'#c16613',true);
  el.innerHTML=`<svg viewBox="0 0 610 350" role="img" aria-label="Δp, dΔp/d ln t" fill="none" stroke="#dde6ee">${s}</svg>`;
}
