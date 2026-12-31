'use strict';
// Browser snapshots are explicit exports, scoped to one signed-in session.
// Record the exact inputs and unrounded output, independent of display labels.
function opSave(name,data,type='application/json'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
const opRuns=new Map();
document.addEventListener('sf:logout',()=>opRuns.clear());
function opLatest(key){const s=opRuns.get(key);return s?.field_id===db?.field?structuredClone(s):null;}
function opCapture(key,inputs,outputs,host,units='FIELD'){
  if(!host)return;
  const snapshot=structuredClone({schema_version:'2.0.0',run_id:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
    module:key,engine:appVersion,units,display:window.sfUnits.metric?'METRIC':'FIELD',field_id:db?.field,utc:new Date().toISOString(),inputs,outputs});
  opRuns.set(key,snapshot);
  let btn=host.querySelector(':scope > .op-snapshot');
  if(!btn){btn=document.createElement('button');btn.type='button';btn.className='op-snapshot';host.append(btn);}
  btn.dataset.run=snapshot.run_id;
  btn.innerHTML=icon('download')+' JSON · '+snapshot.run_id.slice(0,8);
  btn.title='run_id '+snapshot.run_id;
  btn.onclick=async()=>{
    const payload=JSON.stringify(snapshot);
    const sha=crypto.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))),x=>x.toString(16).padStart(2,'0')).join(''):null;
    opSave(key+'-'+snapshot.run_id+'.json',{...snapshot,sha256:sha});
  };
}
// Built-in modules and external CLI bridges are discoverable alongside
// installable calculators. Package selection never grants execution rights.
const opCatalog=[
 ['well-drawdown','Nodal analysis|Análisis nodal','Flow & Network','nodal','formula','IPR,VLP'],
 ['production-check','Production surveillance|Vigilancia de producción','Surveillance','production','formula','oil,water,gas'],
 ['pore-volume','Pore volume|Volumen poroso','Geomodel','volumetrics','formula','pore volume'],
 ['ai-query-plot-agent','Ask your data|Consulta de datos','Data & AI','queries','core','filter,series,chart'],
 ['field-alert-center','Alert center|Centro de alertas','Surveillance','alerts','core','rule,well,severity'],
 ['eos-pvt-lab','Fluid characterization|Caracterización de fluidos','PVT & Reservoir','exchange','core','Z,phase split'],
 ['steam-eor-pilot','Steam heat loss|Pérdida térmica del vapor','Flow & Network','exchange','core','quality,heat loss'],
 ['automated-pta','Automated PTA|PTA automatizado','PVT & Reservoir','autoPTA','extension','ranking,residuals,derivative,kh'],
 ['pta-well-test','Pressure transient analysis|Pruebas de presión','PVT & Reservoir','pta','core','k,xf,FCD,omega,lambda'],
 ['osdu-connector','OSDU production export|Exportación de producción OSDU','Data & AI','exchange','CLI','custom daily manifest'],
 ['las-log-viewer','LAS and petrophysics|LAS y petrofísica','Geomodel','logs','core','curves,MD'],
 ['ml-anomaly-watch','ML production forecast|Pronóstico de producción con IA','Data & AI','intelligence','core','prediction,MAE'],
 ['ops-dashboard-studio','Operations dashboard|Panel de operaciones','Surveillance','enterprise','core','budgets,work orders'],
 ['python-flow-geophysics-bridge','Python bridge|Puente Python','Data & AI','exchange','CLI','run_id,status'],
 ['opm-flow','OPM Flow','Geomodel','opm','worker','FOPT,FWPT,FPR'],
 ['econ-valuation','Asset valuation|Valoración de activos','Surveillance','economics','core','PV-10,IRR'],
 ['course-workflows','Production workflows|Flujos de producción','Flow & Network','course','core','study results']
];
async function openStore(turn){
  const {t}=Study,selected=new Set();
  const catalog=await api('modules',{op:'list'}); if(turn!==requestId)return;
  const entries=await Promise.all(opCatalog.map(async ([id,name,domain,destination,kind,outputs])=>{
    if(kind==='extension'){
      const raw=await (await fetch('samples/automated-pta.opmodule.json?v=1.6.0')).text();
      const spec=JSON.parse(raw);
      return {id,name,domain,destination,kind,manifest:{...spec,license:'Apache-2.0'},spec,raw,source:null};
    }
    const source=kind==='formula'?await (await fetch('samples/'+id+'.opmodule.json')).text():null;
    const spec=source?JSON.parse(source):null;
    const manifest={schema_version:'2.0.0',id,version:spec?.version||appVersion,domains:[domain],kind,
      license:kind==='worker'?'external':(['eos-pvt-lab','ml-anomaly-watch','ops-dashboard-studio','econ-valuation'].includes(id)?'Pro prototype':'Apache-2.0'),
      unit_systems:['FIELD','METRIC'],inputs:spec?.inputs||[{schema:destination,version:appVersion}],
      outputs:spec?.outputs||outputs.split(','),determinism:{engine:kind==='formula'?'oilpixels.formula/1':id,tolerance:1e-6}};
    const file=spec?{...spec,schema_version:manifest.schema_version,domains:manifest.domains,unit_systems:manifest.unit_systems,determinism:manifest.determinism}:null;
    return {id,name,domain,destination,kind,manifest,source:file?JSON.stringify(file,null,2):null,spec:file};
  }));
  if(turn!==requestId)return;
  let query='',filter='*';
  function renderStore(){
    $('#content').innerHTML=heading('',t('Search the catalog, inspect a manifest and export a study bundle.|Busque en el catálogo, revise el manifiesto y exporte un paquete de estudio.'))+`<div class="study" translate="no">
      <div class="study-select card"><label>${t('Search modules|Buscar módulos')}<input type="search" id="store-search" value="${esc(query)}"></label>
      ${select('domain',t('Domain|Dominio'),[['*',t('All domains|Todos los dominios')],...new Set(entries.map(e=>e.domain))],filter)}
      <button id="bundle" class="primary"></button></div>
      <small>${t('Only the original installer can install formulas. Built-in tools open directly. Pro denotes a proposed tier. CLI tools and workers require host configuration.|Solo el administrador de instalación puede instalar fórmulas. Las herramientas integradas abren directamente. Pro es una categoría propuesta. Las herramientas externas requieren configuración.')}</small>
      <div id="store-list"></div></div>`;
    const bundle=$('#bundle');
    function update(){bundle.disabled=!selected.size;bundle.textContent=t('Export bundle|Exportar paquete')+' ('+selected.size+')';}
    bundle.onclick=()=>opSave('oil-pixels-bundle.json',{schema_version:'2.0.0',release:appVersion,
      modules:entries.filter(e=>selected.has(e.id)).map(e=>({manifest:e.manifest,package:e.spec}))});
    function draw(){
      const list=$('#store-list');
      list.innerHTML=entries.map((e,i)=>{
        if(filter!=='*'&&filter!==e.domain||!(e.name+' '+e.domain+' '+e.id).toLowerCase().includes(query.toLowerCase()))return '';
        const installed=e.kind==='extension'?user.automatedPTA:catalog.installed.some(a=>a.id===e.id);
        return `<section class="card study-box"><small>${e.domain} · ${e.manifest.license}</small>
        <h2>${esc(t(e.name))}</h2><p>${e.id} · v${e.manifest.version}</p>
        <div class="line wrap">
        <button data-open="${i}" class="primary">${t('Open|Abrir')}</button>
        <button data-show="${i}">${t('Manifest|Manifiesto')}</button>
        ${e.source&&user.installer&&!installed?`<button data-install="${i}">+ ${t('Install|Instalar')}</button>`:''}
        ${installed?`<small>${t('Installed|Instalado')}</small>`:''}
        </div><label class="check"><input type="checkbox" data-stage="${i}" ${selected.has(e.id)?'checked':''}>${t('Include in bundle|Incluir en paquete')}</label></section>`;
      }).join('')||empty(t('No matches.|Sin coincidencias.'));
      list.onchange=e=>{const key=entries[e.target.dataset.stage].id;if(e.target.checked)selected.add(key);else selected.delete(key);update();};
      list.onclick=guard(async e=>{
        const b=e.target.closest('button');if(!b)return;
        const {open,show,install}=b.dataset,item=entries[open??show??install];
        if(open!==undefined)return navigate(item.destination);
        const summary=`<pre style="max-height:50vh;overflow:auto" translate="no">${esc(JSON.stringify(item.manifest,null,2))}</pre>`;
        if(show!==undefined){
          modal('Manifest',summary+'<button type="button" id="manifest-download">JSON</button>');
          $('#manifest-download').onclick=()=>opSave(item.id+(item.spec?'.opmodule.json':'.manifest.json'),item.raw||item.spec||item.manifest);return;
        }
        const source=item.source,review=await api('modules',{op:'preview',source});if(turn!==requestId)return;
        modal('Install',summary+`<small>SHA-256 · ${esc(review.digest)}</small>`, 'Confirm',async()=>{
          await api('modules',{op:'install',source,confirm:true,previous:review.previous,digest:review.digest});
          catalog.installed.push(item.manifest);draw();
        });
      });
    }
    $('#store-search').oninput=e=>{query=e.target.value;draw();};
    $('[name=domain]').onchange=e=>{filter=e.target.value;draw();};
    update();draw();
  }
  renderStore();Study.watch(renderStore);
}
