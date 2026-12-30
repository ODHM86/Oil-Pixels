'use strict';
// Advisory rules for a single well. Daily volumes are calendar-day totals.
// Gateway samples use Unix seconds. Never infer absent channels or cross a
// bad-quality interval. Output contains no commands or delivery credentials.
function evaluateAlerts(days,streams,limits) {
  const result=[];
  function emit(id,time,level,value,threshold,unit,description) {
    result.push({id,time,level,value,threshold,unit,description});
  }
  const day=days.at(-1);
  const wor=r=>r?.oil>0 ? r.water/r.oil : null;
  if (day) {
    const stamp=Date.parse(day.day+'T00:00:00Z');
    const ago=n=>days.find(r=>Date.parse(r.day+'T00:00:00Z')===stamp-n*86400000);
    const current=wor(day),prior=wor(ago(30));
    if (day.gas==null) emit('missing-gas',day.day,'info',null,null,'','Gas and GOR unavailable|Gas y RGA sin datos');
    if (limits.target>0 && [day,ago(1),ago(2)].every(d=>d && d.oil<.8*limits.target))
      emit('oil',day.day,'warning',+day.oil,.8*limits.target,'STB/d','Oil below 80% of target for three days|Petróleo por debajo del 80 % del objetivo durante tres días');
    if (limits.wor>0 && current>limits.wor)
      emit('wor',day.day,'warning',current,limits.wor,'bbl/STB','High water/oil ratio|Relación agua/petróleo alta');
    if (prior>0 && current>1.2*prior)
      emit('wor-rise',day.day,'warning',100*(current/prior-1),20,'%','WOR increase in 30 days|Aumento de la RAP en 30 días');
    if (limits.gor>0 && day.gas!=null && day.oil>0 && 1000*day.gas/day.oil>1.25*limits.gor)
      emit('gor',day.day,'warning',1000*day.gas/day.oil,1.25*limits.gor,'scf/STB','GOR above 125% of baseline|RGA superior al 125 % de referencia');
  }
  for (const [mode,stream] of Object.entries(streams)) {
    if (!stream.enabled) continue;
    const rows=stream.rows, latest=rows.at(-1);
    if (!latest || latest.quality!=='good' || stream.now-latest.t>120) {
      emit('offline-'+mode, latest?.t??0,'info',null,null,'',mode==='drilling'?'Drilling data unavailable or stale|Datos de perforación ausentes o antiguos':'Production data unavailable or stale|Datos de producción ausentes o antiguos');
      continue;
    }
    const v=latest.values, end=latest.t;
    const trail=[];
    for(let i=rows.length-1;i>=0;i--){
      const r=rows[i];
      if(r.quality!=='good'||!r.values||end-r.t>300||(trail.length && trail.at(-1).t-r.t>30))break;
      trail.push(r);
    }
    if (mode==='production' && v.oil_stbd===0 && v.choke_pct>0)
      emit('zero',end,'critical',v.choke_pct,0,'%','No oil with choke open|Sin petróleo con estrangulador abierto');
    if (v.h2s_ppm>=10) {
      const high=v.h2s_ppm>=20;
      emit('h2s',end,high?'critical':'warning',v.h2s_ppm,high?20:10,'ppm','H₂S reading|Lectura de H₂S');
    }
    const pit=trail.find(r=>r.values.pit_bbl!=null && Math.abs(r.values.pit_bbl-v.pit_bbl)>10);
    if (pit && v.pit_bbl!=null) emit('pit',end,'critical',v.pit_bbl-pit.values.pit_bbl,10,'bbl','Pit change within five minutes|Cambio de volumen en presas en cinco minutos');
    for(const r of trail){
      const d=r.values.flow_out_gpm-r.values.flow_in_gpm;
      if (!(limits.flow>0 && d>limits.flow)) break;
      if(end-r.t>=60) {
        emit('flow',end,'critical',v.flow_out_gpm-v.flow_in_gpm,limits.flow,'gpm','Excess return flow for 60 seconds|Exceso de retorno por 60 segundos');
        break;
      }
    }
    const key=mode==='production'?'whp_psia':'standpipe_psia';
    const prev=trail.slice(1).map(r=>r.values[key]).filter(Number.isFinite).sort((a,b)=>a-b);
    const median=prev[Math.floor(prev.length/2)];
    if(prev.length>=5 && median>0 && limits.pressure>0 && Math.abs(100*(v[key]/median-1))>limits.pressure)
      emit(key,end,'critical',100*(v[key]/median-1),limits.pressure,'%',mode==='production'?
        'Wellhead pressure vs. recent median|Presión de cabeza frente a la mediana reciente':'Standpipe pressure vs. recent median|Presión del tubo vertical frente a la mediana reciente');
  }
  return result;
}
if(typeof module!=='undefined')module.exports=evaluateAlerts;

// Only this open view polls. Acknowledgement is per session view, never
// shared with a controller, a server alarm register or another user.
async function openAlerts(turn) {
  const host=$('#content'),fieldId=+db.field,{t,convert}=Study;
  if(!db.wells.length){host.innerHTML=heading()+empty('Add a well first.');return;}
  let wellId=+db.wells[0].id,filter='',counts=[],timer,sequence=0,cache=null;
  const ack=new Set(), limits={target:0,wor:0,gor:0,pressure:0,flow:0};
  const labels={target:['Oil target|Objetivo de petróleo','STB/d'],wor:['WOR limit|Límite de RAP','bbl/STB'],
    gor:['Baseline GOR|RGA de referencia','scf/STB'],pressure:['Pressure change|Cambio de presión','%'],flow:['Excess return|Exceso de retorno','gpm']};
  const levels={critical:'Critical|Crítica',warning:'Warning|Advertencia',info:'Info|Información'};
  const current=()=>turn===requestId && host.isConnected;
  function paint(){
    host.innerHTML=heading('',t('Review daily production and recent gateway signals for one well.|Revise la producción diaria y las señales recientes de un pozo.'))+
      `<div class="study" translate="no"><section class="card study-select">
       ${select('alertWell',t('Well|Pozo'),db.wells.map(w=>[w.id,w.name]),wellId)}
       ${select('severity',t('Severity|Gravedad'),[['',t('All|Todas')],...Object.entries(levels).map(([k,v])=>[k,t(v)])],filter)}
       <button id="alert-refresh">${t('Refresh|Actualizar')}</button><button class="primary" id="alert-jump">${t('Open twin|Abrir gemelo')}</button></section>
       <section class="card study-box"><div class="line wrap"><h2 id="alert-badge" aria-live="polite"></h2><small id="alert-source"></small></div>
       <div id="alert-list"></div></section>
       <section class="card study-box"><h2>${t('Review settings|Parámetros de revisión')}</h2>
       <p>${t('Zero disables a custom limit. These settings and acknowledgments last until you leave this screen.|Cero desactiva un límite personalizado. Los ajustes y confirmaciones duran hasta salir de esta pantalla.')}</p>
       <form id="alert-form"><div class="study-fields">${Object.entries(labels).map(([k,[label,u]])=>{
         const c=convert(u);return `<label>${t(label)} · ${c.label}<input required type="number" min="0" step="any" name="${k}" value="${+c.show(limits[k]).toPrecision(10)}"></label>`;
       }).join('')}</div><button>${t('Apply limits|Aplicar límites')}</button></form>
       <p>${t('Review only. Check the source instrument and site procedures. This screen polls every 15 seconds while open. It cannot provide emergency protection or send commands.|Solo revisión. Compruebe el instrumento y los procedimientos locales. Esta vista consulta cada 15 segundos mientras está abierta. No ofrece protección de emergencia ni envía órdenes.')}</p></section></div>`;
    $('[name=alertWell]').onchange=e=>{wellId=+e.target.value;cache=null;draw();refreshAlerts();};
    $('[name=severity]').onchange=e=>{filter=e.target.value;draw();};
    $('#alert-refresh').onclick=refreshAlerts;
    $('#alert-jump').onclick=()=>{window.opTwinWell=wellId;navigate('twin');};
    $('#alert-form').onsubmit=e=>{
      e.preventDefault();
      for (const [k,[,u]] of Object.entries(labels)) limits[k]=convert(u).base(+e.target.elements[k].value);
      draw();
    };
    draw();
  }
  function draw(){
    const list=$('#alert-list');
    if(!cache){list.textContent='';$('#alert-source').textContent='';$('#alert-badge').textContent=t('Reading…|Consultando…');return;}
    const {days,streams}=cache;
    counts=evaluateAlerts(days,streams,limits);
    const key=a=>[wellId,a.id,a.time,a.level,a.value,a.threshold].join('/');
    const time=a=>typeof a==='string'?a:a?new Date(a*1000).toISOString():'—';
    $('#alert-badge').textContent=counts.filter(a=>!ack.has(key(a))).length+' '+t('unacknowledged|sin confirmar');
    $('#alert-source').textContent=t('Last report|Último informe')+' · '+(days.at(-1)?.day||'—')+' / '+(streams.production.enabled?t('Gateway enabled|Pasarela activa'):t('Gateway disabled|Pasarela desactivada'));
    const visible=counts.filter(a=>!filter||a.level===filter);
    list.innerHTML=visible.map((a,i)=>{
      const u=convert(a.unit),value=a.value==null?'':fmt(u.show(a.value),3)+' '+u.label+' / '+t('limit|límite')+' '+fmt(u.show(a.threshold),3)+' '+u.label;
      return `<div class="line wrap op-alert op-${a.level}"><b>${t(levels[a.level])}</b>
      <div class="grow">${t(a.description)}<br><small>${time(a.time)} · ${value}</small></div>
      <button data-ack="${i}" ${ack.has(key(a))?'disabled':''}>${ack.has(key(a))?t('Acknowledged|Confirmada'):t('Acknowledge|Confirmar')}</button></div>`;
    }).join('')||`<p>${t('No matching flags in available data. Missing channels are skipped.|No hay avisos para los datos disponibles. Se omiten canales ausentes.')}</p>`;
    for(const b of $$('[data-ack]',list)) b.onclick=()=>{ack.add(key(visible[+b.dataset.ack]));draw();};
  }
  async function refreshAlerts(){
    clearTimeout(timer);
    const seq=++sequence, params={field:fieldId,well_id:wellId};
    try {
      const [daily,production,drilling]=await Promise.all([
        api('production',{field:fieldId,well:wellId,end:db.end,start:db.end<'1900-01-31'?'1900-01-01':addDay(db.end,-30),export:true}),
        ...['production','drilling'].map(mode=>api('telemetry',{...params,mode}))]);
      if(!current()||seq!==sequence)return;
      cache={days:daily.rows.slice().reverse(),streams:{production,drilling}};
      draw();
    } catch(e) {
      if(!current()||seq!==sequence)return;
      cache=null;draw();$('#alert-badge').textContent=t('Refresh failed|Error de actualización');
    } finally {
      if(current()&&seq===sequence)timer=setTimeout(refreshAlerts,15000);
    }
  }
  window.addEventListener('sf-before-render',()=>clearTimeout(timer),{once:true});
  Study.watch(paint);paint();await refreshAlerts();
}
