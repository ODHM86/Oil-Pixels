'use strict';
// Automated PTA is activated per installation. Pressure files stay in this
// browser until a writer explicitly saves a field-scoped test for replay.
async function openAutoPTA(turn){
  const {t,convert}=Study,F=PTAFit,M=PTAModels, host=$('#content');
  const num=v=>Number.isFinite(v)&&Math.abs(v)>0&&Math.abs(v)<.0001?v.toExponential(2):Study.num(v);
  const state=await api('ptaAddon',{op:'status'});
  if(turn!==requestId)return;
  user.automatedPTA=state.installed;
  if(!state.installed){
    host.innerHTML=heading(user.installer?button('nav','Administration','plus','primary','administration'):'')+
      empty(t('The original installer can activate this module in Administration.|El administrador de instalación puede activar este módulo en Administración.'));
    return;
  }
  const models=state.models.map(F.pick);
  if(!models.length||models.some(m=>!m))throw Error('Reload the matching Oil Pixels assets.');
  const views={diagnostic:'Diagnostic|Diagnóstico',semi:'Semilog|Semilog',history:'History|Historial',residual:'Residuals|Residuos'};
  const modes=Object.entries(F.modes);
  const groups=[...new Set(models.map(m=>m.group))];
  const ui=(key,label,cls='')=>`<button type="button" data-apt="${key}" class="${cls}">${t(label)}</button>`;
  let display=window.sfUnits.metric,mode='drawdown',p=F.initial(),params={},id='radial',keys=['k'];
  let dataText='',rateText='',spacing=.15,start='',stop='',scope='*',view='diagnostic',wellId=0;
  let task=null,test=null,fit=null,match=null,series=null,origin='demo',seed=null,edited=false,caseRef=null;
  let settings=false,modelOpen=false,notice='',fileSeq=0;
  const alive=()=>turn===requestId && host.isConnected;
  const allKeys=()=>['k',...F.pick(id).params.filter(k=>k!=='stages')];
  const fieldSet=()=>Object.fromEntries(Object.entries(F.common).filter(([k])=>!(k==='q'&&mode==='history'||k==='tp'&&!F.shut(mode))));
  const extra=()=>F.pick(id).params.filter(k=>k!=='rw');
  const specs=()=>Object.fromEntries(extra().map(key=>[key,M.fields[key]]));
  const short=v=>String(+v.toPrecision(14));
  const encode=(rows,u)=>rows.map(([x,y])=>short(x)+','+short(convert(u,display).show(y))).join('\n');
  const readRows=(text,rate)=>F.parse(text,rate).map(([h,v])=>[h,convert(rate?'STB/d':'psia',display).base(v)]);
  const changeUnits=(text,u,to)=>{
    const fromUnit=convert(u,display),toUnit=convert(u,to);
    return text.split(/\r?\n/).map(line=>line.replace(/^(\s*"?[+\-.\deE]+"?\s*[,;\t ]\s*"?)([+\-.\deE]+)("\s*|\s*)$/,
      (_,a,b,c)=>Number.isFinite(+b)?a+short(toUnit.show(fromUnit.base(+b)))+c:_)).join('\n');
  };
  function cancel(){task?.terminate();task=null;}
  window.addEventListener('sf-before-render',()=>{cancel();fileSeq++;},{once:true});
  function invalidate(){
    cancel();test=fit=match=series=seed=null;notice='';
    const out=$('#apt-output');
    if(out){out.innerHTML=empty(t('Run a match to see the updated test.|Ejecute un ajuste para ver la prueba actualizada.'));status('');}
  }
  const examples={drawdown:'radial',buildup:'storage',injection:'fault',falloff:'wr',history:'radial'};
  function example(){
    invalidate();id=examples[mode];p=F.initial();params=M.defaults(id);delete params.rw;keys=[...F.pick(id).fit];
    const actual={...p,...params,k:12};
    const rates=[[0,240],[5,100],[22,0],[70,290],[320,0]];
    const response=F.response(id,actual,mode,rates);
    const rows=Array.from({length:61},(_,i)=>{
      const h=10**(-2+i/12);
      return [h,p.p0-F.sign(mode)*response(h)];
    });
    dataText=encode(rows,'psia');rateText=encode(rates,'STB/d');spacing=.15;
    scope='*';start=stop='';wellId=0;caseRef=null;origin='demo';edited=false;
    view=mode==='history'?'history':'diagnostic';modelOpen=false;settings=false;
    paint();run('refine');
  }
  function status(text,problem=false){
    const box=$('#apt-status');box.classList.toggle('warning',problem);
    box.textContent=text;
    $('[data-apt=cancel]').hidden=!task;
    for(const b of $$('[data-run]'))b.disabled=!!task;
  }
  function report(code){
    const messages={
      columns:'Use exactly two numeric columns for elapsed hours and absolute pressure.|Use dos columnas numéricas de horas transcurridas y presión absoluta.',
      time:'Times must increase strictly from zero or later, up to 10⁷ h.|Los tiempos deben aumentar desde cero o más hasta 10⁷ h.',
      count:'Use 8–5,000 readings with at least 8 positive times inside the fit window.|Use de 8 a 5000 lecturas con 8 tiempos positivos dentro del intervalo.',
      size:'Files must be text up to 500 kB.|El archivo debe ser de texto de hasta 500 kB.',
      pressure:'Supply positive absolute pressures in the selected units.|Ingrese presiones absolutas positivas en las unidades seleccionadas.',
      rates:'Use 1–100 rate steps starting at hour 0 and before the final reading. Enter total signed rates.|Use de 1 a 100 cambios desde la hora 0 hasta antes de la última lectura. Introduzca caudales totales con signo.',
      direction:'Check the test direction and reference pressure.|Revise la dirección y la presión de referencia.',
      range:'Check the time interval and derivative spacing (0 to 1 decade).|Revise el intervalo y el espaciado de derivadas (0 a 1 década).',
      free:'Choose 1–6 continuous parameters and enough readings for the fit.|Seleccione de 1 a 6 parámetros continuos y suficientes lecturas.',
      bounds:'Check parameter bounds. Fracture count must be an integer.|Revise los límites. El número de fracturas debe ser entero.',
      worker:'The solver could not start. Check the version and reload the page.|No se pudo iniciar el cálculo. Revise la versión y recargue la página.',
      domain:'No valid solution for this test. Check times, geometry and the model domain.|No hay solución válida. Revise tiempos, geometría y dominio del modelo.'
    };
    cancel();notice=messages[code]||'Check the numerical inputs and test units.|Revise los datos y unidades de la prueba.';
    status(t(notice),true);
  }
  function collect(){
    const form=$('#apt-form');if(!form)return;
    settings=$('#apt-window').open;modelOpen=$('#apt-model').open;
    const values=spec=>Object.fromEntries(Object.entries(spec).map(([k,[,u]])=>{
      const node=form.elements.namedItem(k);
      const v=node.value;
      return [k,v===''?'':v===node.dataset.shown?+node.dataset.original:convert(u,display).base(+v)];
    }));
    Object.assign(p,values(fieldSet()));params=values(specs());
    keys=$$('[data-free]:checked').map(el=>el.dataset.free);
    dataText=$('#apt-samples').value;
    if(mode==='history')rateText=$('#apt-rates').value;
    spacing=$('#apt-spacing').value===''?'':+$('#apt-spacing').value;
    start=$('#apt-start').value;stop=$('#apt-stop').value;
    wellId=+$('#apt-well').value;
  }
  function prepare(){
    collect();
    // Ignore hidden, previously cleared values when changing test type.
    if(mode==='history')p.q=F.common.q[2];
    if(!F.shut(mode))p.tp=F.common.tp[2];
    const data=F.test({mode,p:{...p},rows:readRows(dataText,false),rates:mode==='history'?readRows(rateText,true):[],
      from:start===''?0:+start,to:stop===''?1e7:+stop,spacing});
    return {mode,p:data.p,rows:data.rows,rates:data.rates,from:data.from,to:data.to,spacing};
  }
  function run(method){
    const form=$('#apt-form');
    if(!form.checkValidity()){
      for(const c of $$('input:invalid',form))if(c.closest('details'))c.closest('details').open=true;
      form.reportValidity();return;
    }
    try {
      const data=prepare();
      const ids=method==='screen'?models.filter(m=>scope==='*'||groups[+scope]===m.group).map(m=>m.id):[id];
      if(method==='refine'&&!keys.length)throw Error('free');
      invalidate();test=F.test(data);
      seed={method,model:id,params:{...params},keys:[...keys],ids};
      const worker=task=new Worker('assets/pta-worker.js?v=1.7.0');
      status(t('Starting solver…|Iniciando cálculo…'));
      worker.onmessage=({data:packet})=>{
        if(!alive()||worker!==task)return;
        if(packet.progress){
          const a=packet.progress;
          status((a.done+1)+' / '+a.total+' · '+t(F.pick(a.id).name));return;
        }
        cancel();
        if(packet.error)return report(packet.error);
        fit=packet.fit;
        choose(0);
      };
      worker.onerror=()=>{if(worker===task)report('worker');};
      worker.postMessage({...seed,data});
    }catch(e){report(task?'worker':e.message);}
  }
  function choose(i){
    match=fit.ranking[i];id=match.id;
    p.k=match.p.k;p.rw=match.p.rw;
    params=Object.fromEntries(extra().map(k=>[k,match.p[k]]));
    keys=match.keys.length?[...match.keys]:[...F.pick(id).fit];
    series=F.series(test,id,match.p);
    paint();
    if(i>0)$('#apt-output').scrollIntoView({behavior:'instant',block:'start'});
  }
  // Saving is opt-in. Persist the fitted parameters with the original samples,
  // units and provenance, so opening a case can recompute rather than trust a plot.
  function record(){
    return {format:'oilpixels.test/1',units:'FIELD',field:+db.field,well:wellId,model:id,version:state.version,
      mode,p:{...p},params:{...params},keys:[...keys],rows:test.rows,rates:test.rates,
      from:test.from,to:test.to,spacing,origin,engine:appVersion};
  }
  function save(){
    const data=record();
    modal(t('Save case|Guardar caso'),input('name',t('Case name|Nombre del caso'),caseRef?.name||'','text','required maxlength="100"')+
      `<p>${t('Includes pressure samples and rates. Anyone who can read field projects can open this test.|Incluye presiones y caudales. Quienes puedan leer los proyectos del campo tendrán acceso.')}</p>`,
      t('Save|Guardar'),async d=>{
        const ref=caseRef?.name===d.name?caseRef:null;
        const r=await ProjectStore.save('auto_pta',d.name,data,ref?.id,ref?.version);
        if(alive()){caseRef={...r,name:d.name};edited=false;toast(t('Test saved|Prueba guardada'));paint();}
      });
  }
  async function open(){
    const list=await ProjectStore.list('auto_pta');
    if(!alive())return;
    if(!list.length)return toast(t('No saved tests in this field.|No hay pruebas guardadas en este campo.'));
    modal(t('Open case|Abrir caso'),`<label>${t('Saved tests|Pruebas guardadas')}<select name="caseId">${opts(list.map(r=>[r.id,r.name+' · '+r.updated_at]),null,true)}</select></label>`,
      t('Open|Abrir'),async d=>{
        const r=await ProjectStore.load(+d.caseId);
        if(!alive())return;
        const a=r.data,m=F.pick(a.model);
        if(r.kind!=='auto_pta'||a.format!=='oilpixels.test/1'||a.field!==+db.field||!m||a.units!=='FIELD'||
          !m.params.every(k=>F.valid(k,k==='rw'?a.p?.rw:a.params?.[k]))||!Object.keys(F.common).every(k=>F.valid(k,a.p?.[k])))throw Error('Invalid test.');
        const T=F.test(a);
        invalidate();mode=a.mode;id=a.model;p=Object.fromEntries(Object.keys(F.common).map(k=>[k,a.p[k]]));
        params=Object.fromEntries(extra().map(k=>[k,a.params[k]]));
        keys=Array.isArray(a.keys)?allKeys().filter(k=>a.keys.includes(k)):[...m.fit];
        spacing=T.spacing;start=T.from||'';stop=T.to===1e7?'':T.to;
        wellId=a.well;dataText=encode(T.rows,'psia');rateText=encode(T.rates,'STB/d');
        scope='*';caseRef={id:r.id,version:r.version,name:r.name};
        origin=typeof a.origin==='string'?a.origin:'user';edited=false;
        view=mode==='history'?'history':'diagnostic';paint();run('fixed');
      });
  }
  function output(){
    const container=$('#apt-output');
    if(!match){
      container.innerHTML=empty(t('Choose a model or compare the entire catalog.|Elija un modelo o compare el catálogo completo.'));
      return;
    }
    const P=convert('psia'),D=convert('psi'),C=convert('md·ft'),model=F.pick(id);
    const cards=[['k',match.p.k,'md'],['kh',C.show(match.p.k*match.p.h),C.label],
      ['RMSE',D.show(match.rmse),D.label],[t('Mean residual|Residuo medio'),D.show(match.bias),D.label]];
    const rank=fit.ranking.indexOf(match), screened=seed.method==='screen';
    const plotted=series.obsD.filter(x=>x>0).length;
    const names={radial:'Radial',unit:'Unit slope|Pendiente unitaria',linear:'Linear|Lineal',bilinear:'Bilinear|Bilineal',spherical:'Spherical|Esférico'};
    const mayWarn=match.edge.length||series.pressure.some(x=>x==null||x<=0);
    const label=k=>t(F.fields[k][0]);
    const paramsText=model.params.map(k=>{
      const u=convert(F.fields[k][1]);return esc(label(k))+' = '+num(u.show(match.p[k]))+' '+u.label;
    });
    if(['hf','combined'].includes(id))paramsText.push('kf wf = '+num(C.show(match.p.fc*match.p.k*match.p.L))+' '+C.label);
    container.innerHTML=`<section class="card study-box">
      <div class="apt-title"><small>${screened?(rank+1)+' / '+fit.ranking.length+' · AICc '+num(match.aicc):t(seed.method==='fixed'?'Fixed values|Valores fijos':'Individual fit|Ajuste individual')}</small>
      <h2>${esc(t(model.name))}</h2></div>
      <div class="apt-kpis">${cards.map(([k,v,u])=>`<div><small>${k}</small><strong>${num(v)}</strong> ${u}</div>`).join('')}</div>
      <div class="apt-tabs">${Object.entries(views).map(([k,v])=>`<button type="button" data-view="${k}" aria-pressed="${view===k}">${t(v)}</button>`).join('')}</div>
      <div id="apt-chart"></div>
      <div class="line wrap apt-exports">${ui('csv','CSV')+ui('svg','SVG')+ui('json','JSON')+((canWrite()&&db.field)?ui('save','Save case|Guardar caso','primary'):'')}</div>
      <p>${paramsText.join(' · ')}</p>
      <small>${match.n} ${t('readings scored|lecturas evaluadas')} · ${match.optimizedOn} ${t('used in optimization|usadas para optimizar')} · ${t('Free|Libres')} ${match.keys.join(', ')||'—'}</small>
      ${mayWarn?`<p class="warning">${match.edge.length?t('Check search limits|Revise los límites')+' · '+match.edge.join(', '):''} ${series.pressure.some(x=>x==null||x<=0)?t('Some predictions are outside the physical or numerical range.|Hay predicciones fuera del rango físico o numérico.'):''}</p>`:''}
      <details><summary>${t('Derivative and flow clues|Derivada y patrones de flujo')}</summary>
      <p>${mode==='history'?t('History derivatives refer to the total signed response. Rate changes can dominate the slope.|Las derivadas corresponden a la respuesta total con signo. Los cambios de caudal pueden dominar la pendiente.'):
       t('Sustained local slopes are clues. They do not uniquely identify a regime.|Las pendientes sostenidas son indicios. No identifican un régimen de forma única.')}</p>
      ${series.segments.slice(0,12).map(seg=>`<p>${t(names[seg.label])} · ${num(seg.start)}–${num(seg.end)} h</p>`).join('')}
      <small>${plotted} / ${test.rows.length} ${t('positive derivatives shown. Log axes omit nonpositive values. CSV keeps them.|derivadas positivas visibles. Los ejes logarítmicos omiten valores no positivos. El CSV los conserva.')}</small>
      </details>
      <details><summary>${t('Method and limits|Método y límites')}</summary><p class="study-equation">${esc(model.equation)}</p>
      <p>${esc(t(model.note))}</p><small>${t('Single-phase liquid at constant properties. G(t) is the unit-rate response. Change in pressure is Σ Δqᵢ G(t − tᵢ). Recovery uses G(tp) + G(t) − G(tp + t). The recovery derivative uses tp t / (tp + t).|Líquido monofásico de propiedades constantes. G(t) es la respuesta unitaria. Cambio de presión = Σ Δqᵢ G(t − tᵢ). Recuperación con G(tp) + G(t) − G(tp + t). La derivada de recuperación usa tp t / (tp + t).')}</small></details>
      </section>`+
      (screened?`<section class="card study-box"><h2>${t('Model comparison|Comparación de modelos')}</h2>
      <p>${t('Lower AICc ranks first. Similar scores can reflect different physical explanations. Select a row to inspect its fit.|Menor AICc primero. Resultados similares pueden tener distintas causas. Seleccione una fila para revisar su ajuste.')}</p>
      <div class="apt-rank"><table><thead><tr><th>#</th><th>${t('Model|Modelo')}</th><th>ΔAICc</th><th>RMSE (${D.label})</th><th>k (md)</th></tr></thead>
      <tbody>${fit.ranking.map((r,i)=>`<tr data-rank="${i}" class="${r===match?'apt-chosen':''}"><td>${i+1}</td><td><button type="button" class="link">${esc(t(F.pick(r.id).name))}</button></td>
      <td>${num(r.aicc-fit.ranking[0].aicc)}</td><td>${num(D.show(r.rmse))}</td><td>${num(r.p.k)}</td></tr>`).join('')}</tbody></table></div>
      ${fit.rejected.length?`<p class="warning">${t('Unavailable for these inputs|No disponibles para estos datos')} · ${fit.rejected.map(r=>esc(t(F.pick(r.id).name))).join(', ')}</p>`:''}
      ${ui('ranks','Ranking CSV|Clasificación CSV')}</section>`:'');
    drawPTA($('#apt-chart'),test,series,view,t(model.name));
  }
  function download(op){
    if(!match)return;
    const P=convert('psia'),D=convert('psi');
    const delta=v=>v==null?null:D.show(v);
    if(op==='svg'){
      const chart=$('#apt-chart svg');
      if(chart)opSave('pta-'+id+'.svg',chart.outerHTML,'image/svg+xml');
      return;
    }
    if(op==='json'){
      const run={run_id:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
        utc:new Date().toISOString(),package_sha256:state.digest,selected:record(),seed,base:test.p,ranking:fit.ranking,rejected:fit.rejected,
        measured_change_psi:test.obs,series};
      opSave('pta-'+id+'-'+run.run_id.slice(0,8)+'.json',run);return;
    }
    const included=new Set(test.idx);
    const rows=op==='ranks'?fit.ranking.map((r,i)=>({rank:i+1,model:r.id,AICc:r.aicc,delta_AICc:r.aicc-fit.ranking[0].aicc,
      k_md:r.p.k,RMSE:delta(r.rmse),unit:D.label,fitted:r.keys.join(' '),limits:r.edge.join(' ')})):
      test.rows.map(([h,v],i)=>({model:id,elapsed_h:h,diagnostic_h:series.x[i],measured:P.show(v),modelled:series.pressure[i]==null?null:P.show(series.pressure[i]),pressure_unit:P.label,
        residual:delta(series.residual[i]),change:delta(test.obs[i]),model_change:delta(series.prediction[i]),derivative:delta(series.obsD[i]),
        model_derivative:delta(series.modelD[i]),difference_unit:D.label,in_fit:included.has(i)?1:0}));
    csv('pta-'+id+'-'+op,rows,Object.keys(rows[0]));
  }
  function paint(){
    const m=F.pick(id);
    const textBox=(key,label,value,unit,n)=>`<label>${label} · h, ${convert(unit).label}
      <textarea id="apt-${key}" rows="${n}" required maxlength="500000" spellcheck="false">${esc(value)}</textarea></label>
      <input type="file" accept=".csv,.tsv,.txt" aria-label="${esc(label)}" data-file="${key}">`;
    const repeated=F.shut(mode);
    const choices=groups.map(group=>`<optgroup label="${esc(t(group))}">${opts(models.filter(m=>m.group===group).map(m=>[m.id,t(m.name)]),id)}</optgroup>`).join('');
    host.innerHTML=heading('',t('Single-phase pressure analysis · model selection and history matching|Análisis de presión monofásico · selección de modelos y ajuste histórico'))+
      `<div id="apt" translate="no" class="study"><section class="card apt-tools">
      ${select('aptMode',t('Test type|Tipo de prueba'),modes.map(([v,n])=>[v,t(n)]),mode)}
      <label>${t('Compare|Comparar')}<select id="apt-scope">${opts([['*',t('All models|Todos los modelos')+' ('+models.length+')'],...groups.map((g,i)=>[i,t(g)])],scope)}</select></label>
      <button class="primary" type="button" data-run="screen">${t('Screen models|Comparar modelos')}</button>
      ${ui('library','Pressure library|Biblioteca de presión')+ui('example','Load example|Cargar ejemplo')+(db.field?ui('open','Open case|Abrir caso'):'')}
      </section>
      <div class="line wrap apt-state"><small>${origin==='demo'?t('Synthetic example|Ejemplo sintético'):origin==='user'?t('User data|Datos del usuario'):esc(origin)}${caseRef?' · '+esc(caseRef.name):''}</small>
        <span id="apt-status" role="status"></span>${ui('cancel','Cancel|Cancelar')}</div>
      <div class="apt-layout">
      <form id="apt-form" class="card study-box">
      <h2>${t('Test data|Datos de la prueba')}</h2>
      <label>${t('Associate a well|Asociar un pozo')}<select id="apt-well">${opts([[0,t('Unassigned|Sin asignar')],...wellOpts()],wellId,true)}</select></label>
      ${textBox('samples',t('Time and bottomhole pressure|Tiempo y presión de fondo'),dataText,'psia',5)}
      ${mode==='history'?textBox('rates',t('Step start and total rate|Inicio del intervalo y caudal total'),rateText,'STB/d',4):''}
      <p>${t('Paste two columns or load CSV / TSV. Use elapsed hours and absolute pressure.|Pegue dos columnas o cargue CSV / TSV. Use horas transcurridas y presión absoluta.')}</p>
      <p>${mode==='history'?t('Start rates at 0 h. Production is positive and injection is negative. Reference is initial pressure.|Inicie en 0 h. Producción positiva e inyección negativa. La referencia es la presión inicial.'):
      repeated?t('Use pressure just before shut-in and the preceding flow duration.|Use presión justo antes del cierre y duración del flujo previo.'):t('Reference is initial reservoir pressure.|La referencia es la presión inicial del yacimiento.')}</p>
      <div class="study-fields">${Study.form(fieldSet(),p)}</div>
      <details id="apt-window" ${settings?'open':''}><summary>${t('Fit window and derivative|Intervalo y derivada')}</summary>
      <div class="study-fields"><label>${t('From (h)|Desde (h)')}<input id="apt-start" type="number" step="any" min="0" value="${esc(start)}"></label>
      <label>${t('Through (h)|Hasta (h)')}<input id="apt-stop" type="number" step="any" min="0" value="${esc(stop)}"></label>
      <label>${t('Spacing (decades)|Espaciado (décadas)')}<input id="apt-spacing" type="number" required min="0" max="1" step="any" value="${esc(spacing)}"></label></div></details>
      <details id="apt-model" ${modelOpen?'open':''}><summary>${t('Model parameters|Parámetros del modelo')}</summary>
      <label>${t('Individual model|Modelo individual')}<select id="apt-choice">${choices}</select></label>
      <p>${esc(t(m.note))}</p>
      <div class="study-fields">${Study.form(specs(),params)}</div>
      <small>${t('Choose free parameters for Refine fit. Screening uses the test inputs above, default model settings and suggested free parameters.|Elija parámetros libres para refinar. La comparación usa los datos de la prueba y los valores y parámetros libres predeterminados de cada modelo.')}</small>
      <div class="apt-free">${allKeys().map(k=>`<label><input type="checkbox" data-free="${k}" ${keys.includes(k)?'checked':''}>${esc(t(F.fields[k][0]))}</label>`).join('')}</div></details>
      <div class="line wrap apt-cta"><button type="button" data-run="refine" class="primary">${t('Refine fit|Refinar ajuste')}</button>
      <button type="button" data-run="fixed">${t('Evaluate|Evaluar')}</button></div>
      <small>${esc(t(m.name))}</small></form>
      <div id="apt-output"></div></div></div>`;
    status(t(notice),!!notice);
    output();
  }
  function askReplace(){
    return !edited||confirm(t('Replace this unsaved test?|¿Reemplazar esta prueba sin guardar?'));
  }
  host.addEventListener('click',guard(async e=>{
    const apt=e.target.closest('[data-apt]')?.dataset.apt,go=e.target.closest('[data-run]')?.dataset.run,
      tab=e.target.closest('[data-view]')?.dataset.view,row=e.target.closest('[data-rank]');
    if(!alive())return;
    if(go)return run(go);
    if(tab){view=tab;output();return;}
    if(row){collect();choose(+row.dataset.rank);return;}
    if(apt==='cancel'){cancel();invalidate();return;}
    if(apt==='library')return pressureLibrary(async (entry,curves)=>{
      if(!alive()||!askReplace())return;
      invalidate();mode=entry.mode;p=F.initial();
      for(const k of Object.keys(p))p[k]=entry.parameters?.[k]??'';
      // Unused values still need a valid base for saved-case replay.
      if(!F.shut(mode))p.tp=F.common.tp[2];
      if(mode==='history')p.q=F.common.q[2];
      id='radial';params={};keys=['k'];dataText=encode(curves.pressure.rows,'psia');
      rateText=curves.rates?encode(curves.rates.rows,'STB/d'):'';
      spacing=.15;start=stop='';wellId=0;caseRef=null;origin=entry.id;edited=true;
      view='history';notice='Review reference pressure, well and fluid properties before evaluating.|Revise presión de referencia, pozo y propiedades antes de evaluar.';paint();
    });
    if(apt==='example'){if(askReplace())example();return;}
    if(apt==='open'){if(askReplace())await open();return;}
    if(apt==='save'&&match&&canWrite())return save();
    if(apt)download(apt);
  }));
  host.addEventListener('input',e=>{
    if(!alive()||!e.target.matches('#apt-form input:not([type=file],[type=checkbox]),#apt-form textarea'))return;
    fileSeq++;edited=true;
    if(e.target.matches('textarea'))origin='user';
    invalidate();
  });
  host.addEventListener('change',guard(async e=>{
    const node=e.target;
    if(!alive())return;
    if(node.dataset.file){
      const file=node.files[0];node.value='';if(!file)return;
      invalidate();
      if(file.size>500000)return report('size');
      const ticket=++fileSeq,units=display;
      const text=await file.text();
      if(ticket!==fileSeq||!alive()||units!==display||!node.isConnected)return;
      const rates=node.dataset.file==='rates';
      try{readRows(text,rates);}catch(err){return report(err.message);}
      invalidate();origin='user';edited=true;
      $('#apt-'+node.dataset.file).value=text;
      collect();paint();return;
    }
    if(node.id==='apt-scope'){scope=node.value;return;}
    if(node.id==='apt-well'){wellId=+node.value;edited=true;return;}
    if(node.dataset.free){keys=$$('[data-free]:checked').map(el=>el.dataset.free);return;}
    if(node.name==='aptMode'||node.id==='apt-choice'){
      collect();invalidate();
      if(node.name==='aptMode'){
        mode=node.value;view=mode==='history'?'history':'diagnostic';
        if(origin==='demo'&&!edited)return example();
      }else{
        id=node.value;params=M.defaults(id);delete params.rw;keys=[...F.pick(id).fit];modelOpen=true;
      }
      edited=true;paint();
    }
  }));
  host.addEventListener('submit',e=>{if(e.target.id==='apt-form'){e.preventDefault();run('refine');}});
  Study.watch(()=>{
    if(!alive())return;
    collect();
    if(display!==window.sfUnits.metric){
      dataText=changeUnits(dataText,'psia',!display);rateText=changeUnits(rateText,'STB/d',!display);
      display=!display;
    }
    paint();
  });
  example();
}
