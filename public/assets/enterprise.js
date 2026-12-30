'use strict';

// Gross field-period planning. The JSON snapshot is the sole model input.
// Quantities use FIELD units and USD, with conversion only at the UI boundary.
const Enterprise = (() => {
  const tiles={
    oil:'Oil rate|Caudal de aceite',gas:'Gas rate|Caudal de gas',water:'Water rate|Caudal de agua',
    margin:'Operating margin|Margen operativo',trend:'Oil and economic limit|Aceite y límite económico',
    alerts:'Surveillance|Vigilancia',budget:'Budget vs actual|Presupuesto y gasto real',
    orders:'Maintenance|Mantenimiento',materials:'Materials|Materiales',aro:'Retirement exposure|Obligaciones de retiro'
  };
  const fields={
    oil:['Oil price|Precio del aceite','USD/STB',70],gas:['Gas price|Precio del gas','USD/Mscf',3],
    target:['Oil target|Meta de aceite','STB/d',0],gor:['GOR alert|Alerta de RGA','scf/STB',1500],
    wc:['Water cut alert|Alerta de corte de agua','%',80],discount:['Annual ARO discount|Descuento anual de retiro','%',10]
  };
  const source=db=>({
    field:+db.field, start:db.start,end:db.end,
    series:db.series.map(r=>[r.day,+r.oil,r.gas==null?null:+r.gas,+r.water,+r.reports]),
    wells:db.wells.map(w=>({id:+w.id,name:String(w.name)}))
  });
  function create(db) {
    return {schema:1,engine:'ops-1',unit_system:'FIELD',...source(db),layout:Object.keys(tiles),
      plan:Object.fromEntries(Object.entries(fields).map(([k,a])=>[k,a[2]])),
      centers:[{id:1,code:'FIELD',wbs:'',afe:'',pad:'',facility:'',well_id:0,cap:0,op:0,capActual:0,opActual:0}],
      orders:[],materials:[],partners:[],aro:[]};
  }
  const day=v=>Date.parse(v+'T00:00:00Z')/86400000;
  const date=v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(day(v)) &&
    new Date(day(v)*86400000).toISOString().slice(0,10)===v && v>='1900-01-01' && v<='2299-12-31';
  const days=(a,b)=>day(b)-day(a);
  const plus=(v,n)=>new Date((day(v)+n)*86400000).toISOString().slice(0,10);
  const check=(ok,message='Invalid operations snapshot.|La captura de operaciones no es válida.')=>{
    if (!ok) throw Error(message);
  };
  const text=(s,blank=false)=>typeof s==='string' && s.length<=200 && (blank || s.trim().length>0);
  const value=x=>Number.isFinite(x) && x>=0 && x<=1e15;
  const id=x=>Number.isSafeInteger(x) && x>0;
  const sum=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0);
  function validate(a,field) {
    check(a?.schema===1 && a.engine==='ops-1' && a.field===field && id(field) && a.unit_system==='FIELD');
    check(date(a.start) && date(a.end) && days(a.start,a.end)>=0 && days(a.start,a.end)<73049);
    check(Array.isArray(a.layout) && a.layout.length && new Set(a.layout).size===a.layout.length &&
      a.layout.every(k=>Object.hasOwn(tiles,k)) && Object.keys(fields).every(k=>value(a.plan?.[k])));
    check(a.plan.wc<=100 && a.plan.discount<=100,'Percentages must be between 0 and 100.|Los porcentajes deben estar entre 0 y 100.');
    check(Array.isArray(a.series) && a.series.every((r,i)=>Array.isArray(r) && r.length===5 && date(r[0]) &&
      r[0]>=a.start && r[0]<=a.end && (!i || r[0]>a.series[i-1][0]) && value(r[1]) && (r[2]===null || value(r[2])) && value(r[3]) && id(r[4])));
    for(const k of ['wells','centers','orders','materials','partners','aro']){
      check(Array.isArray(a[k]) && a[k].every(r=>id(r?.id)) && a[k].length===new Set(a[k].map(r=>r.id)).size);
    }
    const well=i=>a.wells.some(w=>w.id===i);
    check(a.wells.every(w=>text(w.name)));
    check(a.centers.length && a.centers.every(c=>text(c.code) && [c.wbs,c.afe,c.pad,c.facility].every(v=>text(v,true)) &&
      (!c.well_id && c.well_id===0 || well(c.well_id)) && [c.cap,c.op,c.capActual,c.opActual].every(value)) &&
      new Set(a.centers.map(c=>c.code.trim().toLowerCase())).size===a.centers.length,
      'Keep at least one cost center and use unique codes.|Mantenga al menos un centro de costos y use códigos únicos.');
    check(a.orders.every(o=>a.centers.some(c=>c.id===o.center) && (o.well_id===0 || well(o.well_id)) &&
      text(o.title) && text(o.owner,true) && text(o.cause,true) && text(o.memo,true) && date(o.due) &&
      ['open','active','done','cancelled'].includes(o.status) && ['op','cap'].includes(o.kind) &&
      value(o.estimate) && value(o.actual) && (o.closed==='' || date(o.closed)) &&
      (o.status==='done'?date(o.closed):o.closed==='' && o.actual===0)),
      'Check the cost center. Only completed work can have an actual cost and must have a completion date.|Revise el centro de costos. Solo los trabajos terminados pueden incluir costo real y requieren fecha de cierre.');
    check(a.materials.every(m=>text(m.name) && text(m.unit) && (m.order===0 || a.orders.some(o=>o.id===m.order)) &&
      date(m.need) && ['draft','requested','received'].includes(m.status) &&
      value(m.qty) && m.qty>0 && value(m.price) && Number.isInteger(m.lead) && m.lead>=0 && m.lead<=3650),
      'Check order, quantity and lead days (0–3,650).|Revise orden, cantidad y plazo en días (0–3650).');
    check(a.partners.every(p=>text(p.name) && value(p.wi) && value(p.nri) && p.nri<=p.wi) &&
      sum(a.partners,p=>p.wi)<=100+1e-8 && new Set(a.partners.map(p=>p.name.toLowerCase())).size===a.partners.length,
      'Use unique partners, NRI ≤ WI and total WI ≤ 100%.|Use socios distintos, NRI ≤ WI y WI total ≤ 100 %.');
    check(a.aro.every(o=>well(o.well_id) && text(o.name) && date(o.date) && value(o.cost) && o.cost>0),
      'Each retirement event needs a well, date and positive cost.|Cada evento de retiro requiere un pozo, una fecha y un costo positivo.');
    return a;
  }
  /** No carry-forward. Only completed costs within the reporting window
   * enter booked totals. Materials are estimates and are never added twice.
   */
  function compute(a) {
    validate(a,a.field);
    const s=a.series, n=days(a.start,a.end)+1, last=s.at(-1);
    const oil=sum(s,r=>r[1]),gas=s.every(r=>r[2]!=null)?sum(s,r=>r[2]):null,water=sum(s,r=>r[3]);
    const latest=last?{day:last[0],oil:last[1],gas:last[2],water:last[3],reports:last[4],
      gor:last[1] && last[2]!=null?1000*last[2]/last[1]:null,wc:last[1]+last[3]?100*last[3]/(last[1]+last[3]):null}:null;
    const centers=a.centers.map(c=>{
      const closed=a.orders.filter(o=>o.center===c.id && o.status==='done' && o.closed>=a.start && o.closed<=a.end);
      return {...c,opSpent:c.opActual+sum(closed,o=>o.kind==='op'?o.actual:0),
        capSpent:c.capActual+sum(closed,o=>o.kind==='cap'?o.actual:0)};
    });
    const cap=sum(centers,c=>c.capSpent),op=sum(centers,c=>c.opSpent);
    const capPlan=sum(centers,c=>c.cap),opPlan=sum(centers,c=>c.op);
    const sales=s.length && gas!=null?oil*a.plan.oil+gas*a.plan.gas:null;
    const margin=sales==null?null:sales-op;
    const flags=[];
    if(!last || last[0]!==a.end)flags.push('missing');
    if(s.length && gas==null)flags.push('gas');
    if(latest?.wc!=null && latest.wc>=a.plan.wc)flags.push('wc');
    if(latest?.gor!=null && latest.gor>=a.plan.gor)flags.push('gor');
    if(latest && latest.oil<a.plan.target)flags.push('oil');
    const events=a.aro.map(r=>({...r,pv:r.cost/(1+a.plan.discount/100)**(Math.max(0,days(a.end,r.date))/365.25)}));
    const pv=sum(events,v=>v.pv),gross=sum(events,v=>v.cost);
    const partners=a.partners.map(p=>({...p,sales:sales==null?null:sales*p.nri/100,
      op:op*p.wi/100,cap:cap*p.wi/100,pv:pv*p.wi/100,
      net:sales==null?null:(sales*p.nri-(op+cap)*p.wi)/100}));
    const open=a.orders.filter(o=>o.status==='open'||o.status==='active');
    const materials=a.materials.map(m=>({...m,amount:m.price*m.qty,requestBy:plus(m.need,-m.lead)}));
    const pending=materials.filter(m=>m.status!=='received');
    return {latest,flags,days:n,reported:s.length,oil:s.length?oil:null,gas:s.length?gas:null,water:s.length?water:null,
      sales,margin,centers,cap,op,capPlan,opPlan,capVariance:cap-capPlan,opVariance:op-opPlan,
      economicLimit:latest?.gas!=null && a.plan.oil>0?Math.max(0,(op/n-latest.gas*a.plan.gas)/a.plan.oil):null,
      partners,wi:sum(partners,p=>p.wi),nri:sum(partners,p=>p.nri),events,pv,gross,
      unallocatedCost:(op+cap)*Math.max(0,1-sum(partners,p=>p.wi)/100),
      open:open.length,late:open.filter(o=>o.due<a.end).length,planned:sum(open,o=>o.estimate),
      materials,pending:pending.length,procurement:sum(pending,m=>m.amount),
      due:pending.filter(m=>m.status==='draft' && m.requestBy<=a.end).length};
  }
  const manifest={schema_version:'1.0.0',id:'ops-dashboard-studio',domains:['surveillance','enterprise_operations','economics'],
    inputs:{unit_system:'FIELD',currency:'USD',series:['date','STB','Mscf','bbl','report_count'],start:'date',end:'date',
      plan:{oil:'USD/STB',gas:'USD/Mscf',target:'STB/d',gor:'scf/STB',wc:'%',discount:'%/yr'},
      centers:'gross USD per period',orders:'USD',materials:'quantity and USD/unit',partners:'WI and NRI %',aro:'nominal USD'},
    outputs:['daily_rates','flags','economicLimit','margin','capVariance','opVariance','partners','events','procurement'],
    determinism:{engine:'ops-1',run_id:'ops- + SHA-256 of UTF-8 input_json',tolerance:1e-6}};
  /** Use Web Crypto when available. On plain HTTP the application server
   * provides the same SHA-256 over the exact serialized snapshot.
   */
  async function identity(payload,field){
    if(!globalThis.crypto?.subtle) return (await api('projects',{kind:'enterprise',field,fingerprint:payload})).run_id;
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload));
    return 'ops-'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  }
  function handoff(a,k,p,run_id) {
    const events=a.aro.map(o=>({date:o.date,well_id:o.well_id,costUSD:o.cost}));
    const wells=new Set(events.map(e=>e.well_id)).size;
    return {field:a.field,run_id,baseDate:a.end,partner:p.name,wi:p.wi,nri:p.nri,aro:wells?k.gross/wells:null,events};
  }
  return {source,create,compute,validate,identity,manifest,tiles,fields,handoff};
})();
if(typeof module!=='undefined')module.exports=Enterprise;

// Field drafts and explicit partner handoffs exist in this tab only. Clear
// them on logout so the next account cannot recover private planning data.
const enterpriseDrafts=new Map();
let enterpriseTransfer=null;
if(typeof window!=='undefined'){
  window.opJV=()=>enterpriseTransfer && db && db.field==enterpriseTransfer.field
    ? structuredClone(enterpriseTransfer):null;
  document.addEventListener('sf:logout',()=>{enterpriseTransfer=null;enterpriseDrafts.clear();});
  window.addEventListener('beforeunload',e=>{
    if([...enterpriseDrafts.values()].some(v=>v.dirty)){e.preventDefault();e.returnValue='';}
  });
}

async function openEnterprise(turn=requestId) {
  const model=Enterprise,F=Number(db.field),write=canWrite(),content=$('#content');
  const live=()=>turn===requestId && content.isConnected && user && F===Number(db.field);
  const state=enterpriseDrafts.get(F) || {a:model.create(db),tab:'board',dirty:false,history:[]};
  enterpriseDrafts.set(F,state);
  let list=await window.ProjectStore.list('enterprise');
  if(!live())return;
  const t=Study.t, n=Study.num, show=v=>v==null?'—':fmt(v,2);
  const money=v=>v==null?'—':'$'+show(v);
  const label={board:'Dashboard|Tablero',plan:'Plan & costs|Plan y costos',orders:'Work orders|Órdenes de trabajo',
    materials:'Materials|Materiales',partners:'Partners & retirement|Socios y retiro'};
  const groups={centers:'Cost center|Centro de costos',orders:'Work order|Orden de trabajo',materials:'Material|Material',
    partners:'Partner|Socio',aro:'Retirement event|Evento de retiro'};
  const flags={missing:'No end-date report|Sin reporte al cierre',oil:'Oil below target|Aceite bajo la meta',
    gas:'Incomplete gas reports|Reportes de gas incompletos',gor:'High GOR|RGA alta',wc:'High water cut|Corte de agua alto'};
  const statuses={open:'Open|Abierta',active:'In progress|En curso',done:'Completed|Terminada',cancelled:'Cancelled|Cancelada',
    draft:'Draft|Borrador',requested:'Requested|Solicitado',received:'Received|Recibido'};
  const action=(key,title,cls='',attrs='')=>`<button type="button" data-ops="${key}" class="${cls}" ${attrs}>${esc(t(title))}</button>`;
  const later=(k,v)=>`<span>${esc(t(k))}</span><strong>${v}</strong>`;
  const section=(title,body,controls='')=>`<section class="card"><div class="cap wrap"><h2>${esc(t(title))}</h2>${controls}</div>${body}</section>`;
  const txt=(title,v='')=>`<p class="ops-note">${esc(t(title))} ${esc(v)}</p>`;
  const fieldName=field().name;
  const dims=key=>{
    const unit=model.fields[key][1], metric=window.sfUnits.metric;
    if(unit==='USD/STB')return {label:metric?'USD/m³':unit,factor:metric?1/.158987294928:1};
    if(unit==='USD/Mscf')return {label:metric?'USD/Sm³':unit,factor:metric?1/28.316846592:1};
    const c=Study.convert(unit);
    return {label:c.label,factor:c.show(1)};
  };
  const recordName=(arr,id,key='name')=>esc(arr.find(v=>v.id===id)?.[key] || '—');
  const rows=(headers,values)=>values.length ? table(headers.map(t),
    values.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')):empty(t('No entries yet.|Sin registros.'));
  const buttonAdd=key=>write?action('add:'+key,'+ Add|+ Agregar'):'';
  const edit=(key,r)=>!write?'':`<div class="line">${action('edit:'+key+':'+r.id,'Edit|Editar','link')}
    ${key==='orders'?'':action('remove:'+key+':'+r.id,'Remove|Quitar','link')}</div>`;
  const wellName=id=>id===0?t('Field|Campo'):recordName(state.a.wells,id);
  const inside=s=>$(s,content);
  const unit=key=>operationUnits().unit(key);
  const amount=(key,v)=>v==null?'—':n(operationUnits().show(key,v))+' '+unit(key);
  function tile(key,a,k) {
    const last=k.latest;
    const big=(v,caption='')=>`<strong class="ops-number">${v}</strong><small>${caption}</small>`;
    if(['oil','water','gas'].includes(key))return big(amount(key,last?.[key]),last?.day || t('No reports|Sin reportes'))+
      spark(a.series.slice(-18).map(r=>r[{oil:1,gas:2,water:3}[key]]),colors[key],'ops'+key);
    if(key==='margin')return big(money(k.margin),t('Reported sales less booked OPEX|Ventas reportadas menos OPEX registrado'));
    if(key==='trend')return `<div class="ops-legend"><span>● ${t(model.tiles.oil)}</span> <b>● ${t('Economic limit|Límite económico')}</b> · ${amount('oil',k.economicLimit)}</div><div class="chart" id="opsPlot"></div>`;
    if(key==='alerts')return `<div class="ops-pairs">${later('GOR|RGA',amount('gor',last?.gor))}
      ${later('Water cut|Corte de agua',show(last?.wc)+' %')}</div>`+
      (k.flags.length?k.flags.map(f=>`<div class="line between wrap ops-alert">${t(flags[f])}${write?action('flag:'+f,'Create order|Crear orden','link'):''}</div>`).join(''):
        txt('No active alerts.|Sin alertas activas.'));
    if(key==='budget')return `<div class="ops-pairs">${later('CAPEX',money(k.capPlan)+' / '+money(k.cap))}
      ${later('OPEX',money(k.opPlan)+' / '+money(k.op))}${later('Total variance|Variación total',money(k.capVariance+k.opVariance))}</div>`;
    if(key==='orders')return big(k.open,t('Open orders|Órdenes abiertas'))+
      `<div class="ops-pairs">${later('Overdue|Vencidas',k.late)}${later('Planned|Planeado',money(k.planned))}</div>`;
    if(key==='materials')return big(money(k.procurement),t('Outstanding materials|Materiales pendientes'))+
      `<div class="ops-pairs">${later('Requisitions due|Solicitudes por emitir',k.due)}</div>`;
    return big(money(k.pv),'PV · '+show(a.plan.discount)+' %')+`<div class="ops-pairs">${later('Gross ARO|Retiro bruto',money(k.gross))}</div>`;
  }
  function board(a,k) {
    return `<div class="line wrap ops-info"><b>${k.reported} / ${k.days} ${t('days with reports|días con reportes')}</b>
       <small>${t('Rates use the latest reported day. Costs and sales cover the entire period.|Los caudales corresponden al último día reportado. Los costos y ventas cubren todo el periodo.')}</small>
       <div class="grow"></div>${action('period','Reporting period|Periodo de reporte')}
       ${action('refresh','Refresh reports|Actualizar reportes')}${action('layout','Choose cards|Elegir tarjetas')}</div>
       <div class="ops-grid">${a.layout.map((key,i)=>`<div class="card ops-card ${key==='trend'?'ops-wide':''}" draggable="true" data-tile="${i}">
         <div class="line"><h3>${t(model.tiles[key])}</h3><div class="grow"></div>
          ${action('left:'+i,'←','link',`aria-label="${t('Move earlier|Mover antes')}" ${i?'':'disabled'}`)}
          ${action('right:'+i,'→','link',`aria-label="${t('Move later|Mover después')}" ${i===a.layout.length-1?'disabled':''}`)}</div>
          ${tile(key,a,k)}</div>`).join('')}</div>
       ${txt('Drag cards or use arrows to reorder. Review example prices, thresholds and costs in Plan & costs. All currency is USD.|Arrastre las tarjetas o use las flechas. Revise precios, límites y costos de ejemplo en Plan y costos. Todos los importes están en USD.') }`;
  }
  function finance(a,k) {
    const plan=Object.entries(model.fields).map(([key,[name]])=>{
      const u=dims(key);
      return `<div><small>${t(name)}</small><b>${n(a.plan[key]*u.factor)} ${u.label}</b></div>`;
    }).join('');
    return section('Period assumptions|Supuestos del periodo',`<div class="ops-facts">${plan}</div>`+
      txt('Prices apply to reported volumes. The daily economic limit equals max(0, daily OPEX less gas revenue) divided by oil price. Missing days remain blank.|Los precios se aplican a volúmenes reportados. El límite diario es el máximo entre cero y el OPEX diario menos ingresos de gas, dividido por el precio del aceite. Se conservan días sin reporte.'),
      write?action('assumptions','Edit assumptions|Editar supuestos'):'')+
      section('Cost center ledger · USD|Libro de centros de costos · USD',rows(
        ['Center|Centro','Well|Pozo','Pad / Facility|Macropera / Instalación','WBS / AFE','CAPEX','OPEX','Actual CAPEX|CAPEX real','Actual OPEX|OPEX real','Δ USD',''],
        k.centers.map(c=>[esc(c.code),wellName(c.well_id),esc(c.pad+' / '+c.facility),esc(c.wbs+' / '+c.afe),
          money(c.cap),money(c.op),money(c.capSpent),money(c.opSpent),money(c.capSpent+c.opSpent-c.cap-c.op),edit('centers',c)]))+
        txt('Enter base actuals excluding work orders. Completed orders in this period post once to their cost center. Positive variance means overspending.|Ingrese gastos base sin órdenes de trabajo. Las órdenes terminadas en el periodo se suman una vez al centro. Una variación positiva indica sobrecosto.'),buttonAdd('centers'))+
      section('Period totals · USD|Totales del periodo · USD',`<div class="ops-facts">${[
        ['Revenue|Ingresos',k.sales],['Operating margin|Margen operativo',k.margin],['CAPEX',k.cap],['OPEX',k.op],
        ['Δ CAPEX',k.capVariance],['Δ OPEX',k.opVariance]].map(([name,v])=>`<div><small>${t(name)}</small><b>${money(v)}</b></div>`).join('')}</div>`);
  }
  function maintenance(a,k){
    return section('Work orders|Órdenes de trabajo',rows(
      ['ID','Work / trigger|Trabajo / origen','Well|Pozo','Center|Centro','Owner|Responsable','Due|Vence','Status|Estado','Estimate|Estimado','Actual|Real',''],
      a.orders.map(o=>['WO-'+o.id,`${esc(o.title)}<small>${esc(o.cause)}</small>`,wellName(o.well_id),
        recordName(a.centers,o.center,'code'),esc(o.owner),o.due,t(statuses[o.status]),money(o.estimate),money(o.actual),edit('orders',o)]))+
      txt('Open orders remain visible until completed or cancelled. Costs post by completion date. No control commands are issued.|Las órdenes abiertas permanecen visibles hasta su cierre o cancelación. Los costos se registran por fecha de cierre. No se emiten órdenes de control.'),buttonAdd('orders'))+
      section('Completion history|Historial de cierres',rows(['Date|Fecha','ID','Well|Pozo','Class|Clase','USD','Observation|Observación'],
        a.orders.filter(o=>o.status==='done').sort((x,y)=>y.closed.localeCompare(x.closed)).map(o=>
          [o.closed,'WO-'+o.id,wellName(o.well_id),o.kind.toUpperCase()+'EX',money(o.actual),esc(o.memo)])));
  }
  function materials(a,k){
    return section('Materials and requisitions|Materiales y solicitudes',rows(
      ['Part|Partida','Work order|Orden','Quantity|Cantidad','Cost|Costo','Lead days|Días de entrega','Need by|Necesario','Request by|Solicitar antes de','Stage|Etapa',''],
      k.materials.map(m=>[esc(m.name),m.order?'WO-'+m.order:'—',show(m.qty)+' '+esc(m.unit),money(m.amount),m.lead,m.need,
        m.requestBy,t(statuses[m.status]),edit('materials',m)]))+
      txt('Requisitions are local planning records. No purchase is sent. Include received material costs once in work-order actuals or the base ledger.|Las solicitudes son registros locales de planeación. No se envían compras. Incluya el costo de materiales recibidos una sola vez en la orden o el libro base.'),buttonAdd('materials'));
  }
  function owners(a,k){
    return section('Partner allocation · USD|Distribución entre socios · USD',rows(
      ['Partner|Socio','WI %','NRI %','Sales|Ventas','LOE','CAPEX','Net|Neto','PV ARO',''],
      k.partners.map(p=>[esc(p.name),show(p.wi),show(p.nri),money(p.sales),money(p.op),money(p.cap),money(p.net),money(p.pv),
        `<div class="line">${action('transfer:'+p.id,'Send to A&D|Pasar a A&D','link')}${edit('partners',p)}</div>`]))+
      txt('NRI is the revenue share after royalties. WI allocates costs. Net excludes retirement. Unallocated period costs|NRI es la participación en ingresos después de regalías. WI distribuye costos. El neto excluye retiro. Costos del periodo sin distribuir',money(k.unallocatedCost)),buttonAdd('partners'))+
      section('Retirement schedule · USD|Programa de retiro · USD',rows(
        ['Well|Pozo','Activity|Actividad','Date|Fecha','Gross cost|Costo bruto','Present value|Valor presente',''],
        k.events.slice().sort((x,y)=>x.date.localeCompare(y.date)).map(e=>[wellName(e.well_id),esc(e.name),e.date,
          money(e.cost),money(e.pv),edit('aro',e)]))+
        txt('Discounted to period end. Past due items remain at face value. A&D receives each event and the average gross cost per scheduled well.|Se descuenta al cierre del periodo. Los vencidos se conservan a valor nominal. A&D recibe cada evento y el costo bruto promedio por pozo programado.'),buttonAdd('aro'));
  }

  // Form data is normalized before replacing the in-tab draft. Only a
  // separate Save publishes the accepted draft to the field project list.
  function update(next){
    model.validate(next,F);
    state.a=next;state.dirty=write;
    paint();
  }
  function change(fn){
    const next=structuredClone(state.a);
    fn(next); update(next);
  }
  function form(title,body,fn) {
    modal(t(title),`<div class="ops-form" translate="no">${body}</div>`,t('Apply|Aplicar'),async values=>{
      try{await fn(values);}catch(err){throw Error(t(err.message));}
    },true);
  }
  function editItem(group,id,flag){
    if(!write)return;
    const a=state.a, r=a[group].find(r=>r.id===id) || {};
    const numeric=new Set();
    const simple=(k,title,def='',required=true)=>input(k,t(title),r[k]??def,'text','maxlength="200" '+(required?'required':''));
    const num=(k,title,def=0,attrs='min="0"')=>{
      numeric.add(k);return number(k,t(title),r[k]??def,'required '+attrs);
    };
    const when=(k,title,def=a.end,required=true)=>input(k,t(title),r[k]??def,'date',
      'min="1900-01-01" max="2299-12-31" '+(required?'required':''));
    const pick=(k,title,pairs,def='',isNumber=false)=>{
      if(isNumber)numeric.add(k);
      return select(k,t(title),pairs,r[k]??def);
    };
    const well=()=>pick('well_id','Well|Pozo',[
      ...(group==='aro'?[]:[[0,t('Field|Campo')]]),...a.wells.map(w=>[w.id,w.name])],0,true);
    const status=options=>pick('status','Status|Estado',options.map(k=>[k,t(statuses[k])]));
    let body;
    if(group==='centers')body=simple('code','Center code|Código del centro')+well()+
      simple('pad','Pad|Macropera','',false)+simple('facility','Facility|Instalación','',false)+simple('wbs','WBS','',false)+simple('afe','AFE','',false)+
      num('cap','CAPEX budget · USD|Presupuesto CAPEX · USD')+num('op','OPEX budget · USD|Presupuesto OPEX · USD')+
      num('capActual','Base CAPEX · USD|CAPEX base · USD')+num('opActual','Base OPEX · USD|OPEX base · USD');
    if(group==='orders'){
      const trigger=flag?t(flags[flag])+' · '+(flag==='missing'||flag==='gas'?a.end:model.compute(a).latest.day):'';
      body=simple('title','Work description|Descripción del trabajo',trigger)+well()+
        pick('center','Cost center|Centro de costos',a.centers.map(c=>[c.id,c.code]),a.centers[0].id,true)+
        simple('owner','Responsible person|Responsable','',false)+simple('cause','Trigger or constraint|Origen o restricción',trigger,false)+
        when('due','Due date|Fecha límite')+status(['open','active','done','cancelled'])+
        pick('kind','Cost class|Clase de costo',[['op','OPEX'],['cap','CAPEX']])+
        num('estimate','Estimate · USD|Estimado · USD')+num('actual','Completed cost · USD|Costo al cierre · USD')+
        when('closed','Completion date|Fecha de cierre','',false)+simple('memo','Completion observation|Observación de cierre','',false);
    }
    if(group==='materials')body=simple('name','Part or material|Pieza o material')+
      pick('order','Work order|Orden de trabajo',[[0,'—'],...a.orders.map(o=>[o.id,'WO-'+o.id+' · '+o.title])],0,true)+
      num('qty','Quantity|Cantidad',1)+simple('unit','Unit|Unidad',t('each|pieza'))+
      num('price','Unit price · USD|Precio unitario · USD')+num('lead','Lead days|Plazo en días',14)+
      when('need','Required by|Necesario para')+status(['draft','requested','received']);
    if(group==='partners')body=simple('name','Partner|Socio')+num('wi','Working interest · %|Participación en costos · %')+
      num('nri','Net revenue interest · %|Participación neta de ingresos · %');
    if(group==='aro'){
      if(!a.wells.length)return toast(t('Add a well before scheduling retirement.|Agregue un pozo antes de programar el retiro.'));
      body=well()+simple('name','Activity|Actividad')+when('date','Due date|Fecha límite')+num('cost','Gross cost · USD|Costo bruto · USD');
    }
    form(groups[group],body,values=>change(next=>{
      const row={id:r.id || next[group].reduce((n,r)=>Math.max(n,r.id+1),1)};
      for(const [key,value] of Object.entries(values))row[key]=numeric.has(key)?Number(value):String(value).trim();
      if(r.id)next[group]=next[group].map(v=>v.id===id?row:v);
      else next[group].push(row);
    }));
  }
  function assumptions(){
    const plan=state.a.plan, data={};
    const html=Object.entries(model.fields).map(([key,[title]])=>{
      const u=dims(key),shown=+(u.factor*plan[key]).toPrecision(12);
      data[key]={shown,factor:u.factor};
      return number(key,t(title)+' · '+u.label,shown);
    }).join('');
    form('Period assumptions|Supuestos del periodo',html,values=>change(a=>{
      for(const [k,{shown,factor}] of Object.entries(data))
        a.plan[k]=+values[k]===shown?plan[k]:+values[k]/factor;
    }));
  }
  const snapshot=async a=>{
    const payload=JSON.stringify(a);
    return {payload,run_id:await model.identity(payload,F)};
  };
  const permit=()=>!state.dirty || confirm(t('Discard the unsaved dashboard draft?|¿Descartar el borrador del tablero sin guardar?'));
  async function saved(id,archive=false) {
    if(!permit())return;
    const rec=await ProjectStore.load(id);
    if(!live())return;
    const {payload,run_id}=rec.data;
    if (rec.kind!==(archive?'enterprise_rev':'enterprise') || run_id!==await model.identity(payload,F))
      throw Error(t('Dashboard identity mismatch.|El identificador del tablero no coincide.'));
    const next=model.validate(JSON.parse(payload),F);
    const history=archive?[]:(await api('projects',{kind:'enterprise',field:F,history:id})).rows;
    if(!live())return;
    Object.assign(state,{a:next,id:archive?null:rec.id,version:archive?null:rec.version,
      name:archive?'':rec.name,history,dirty:false,archived:archive?rec.version:null});
    paint();
  }
  function save(asNew) {
    if(!write)return;
    const id=asNew?null:state.id, version=asNew?null:state.version;
    form('Save dashboard|Guardar tablero',
      input('name',t('Shared dashboard name|Nombre del tablero compartido'),asNew?'':state.name || '','text','required maxlength="100"'),
      async ({name})=>{
        const data=await snapshot(state.a);
        if(!live())return;
        const response=await ProjectStore.save('enterprise',name,data,id,version);
        Object.assign(state,response,{name,dirty:false,archived:null});
        if(!live())return;
        list=await ProjectStore.list('enterprise');
        state.history=(await api('projects',{kind:'enterprise',field:F,history:response.id})).rows;
        if(!live())return;
        paint();toast(t('Shared dashboard saved.|Tablero compartido guardado.'));
      });
  }
  function download(name,data){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    link.download=name+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }
  async function output(key,id) {
    const a=state.a,k=model.compute(a),{payload,run_id}=await snapshot(a);
    if(!live())return;
    const display_units=window.sfUnits.metric?'METRIC':'FIELD';
    const filename=run_id.slice(0,20);
    if(key==='transfer'){
      const p=a.partners.find(p=>p.id===+id);
      enterpriseTransfer=model.handoff(a,k,p,run_id);
      toast(t('Available in Acquisition economics for this field.|Disponible en Economía de adquisiciones para este campo.'));
      return;
    }
    if(key==='json')return download(filename,{run_id,input_json:payload,manifest:model.manifest,
      project_id:state.id??null,revision:state.version??null,unsaved:!!state.dirty,display_units,results:k});
    if(key==='manifest')return download('ops-dashboard-studio.manifest',model.manifest);
    const records=[];
    const emit=(group,r,index='')=>{
      for(const [name,value] of Object.entries(r)){
        if(value==null || typeof value!=='object')records.push({run_id,field:F,start:a.start,end:a.end,
          unit_system:'FIELD',group,index,name,value});
      }
    };
    emit('plan',a.plan);emit('results',k);emit('latest',k.latest || {});
    for(const group of ['centers','orders','materials','partners','aro']){
      for(const r of group==='aro'?k.events:k[group] || a[group])emit(group,r,r.id);
    }
    csv(filename,records,['run_id','field','start','end','unit_system','group','index','name','value']);
  }
  function move(from,to) {
    if(!Number.isInteger(from) || from<0 || from>=state.a.layout.length || from===to)return;
    change(a=>a.layout.splice(to,0,a.layout.splice(from,1)[0]));
  }
  async function reload(days,end){
    const fresh=await api('dashboard',{field:F,days,end});
    if(!live())return;
    if(+fresh.field!==F)throw Error(t('Field no longer available.|Campo no disponible.'));
    change(a=>Object.assign(a,model.source(fresh)));
  }
  async function handle(command){
    const [key,x,y]=command.split(':'),a=state.a;
    if(key==='tab'){state.tab=x;return paint();}
    if(key==='load')return saved(+inside('[name=opsLoad]').value);
    if(key==='archive')return saved(+inside('[name=opsHistory]').value,true);
    if(key==='new' && permit()){Object.assign(state,{a:model.create(db),name:'',id:null,version:null,dirty:false,history:[],archived:null});return paint();}
    if(key==='save' || key==='copy')return save(key==='copy');
    if(['json','manifest','csv','transfer'].includes(key))return output(key,x);
    if(key==='left' || key==='right')return move(+x,+x+(key==='left'?-1:1));
    if(key==='refresh')return reload(model.compute(a).days,a.end);
    if(key==='period')return form('Reporting period|Periodo de reporte',
      number('days',t('Days|Días'),model.compute(a).days,'required min="1" max="73049"')+
      input('end',t('End date or blank for latest|Fecha final o en blanco para la última'),a.end,'date','min="1900-01-01" max="2099-12-31"'),
      v=>reload(v.days,v.end));
    if(key==='layout')return form('Choose cards|Elegir tarjetas',
      Object.keys(model.tiles).map(k=>`<label class="check"><input type="checkbox" name="${k}" ${a.layout.includes(k)?'checked':''}>${t(model.tiles[k])}</label>`).join(''),
      v=>change(next=>{
        next.layout=[...new Set([...a.layout,...Object.keys(model.tiles)])].filter(k=>v[k]);
        if(!next.layout.length)throw Error('Select at least one card.|Elija al menos una tarjeta.');
      }));
    if(!write)return;
    if(key==='assumptions')return assumptions();
    if(key==='flag')return editItem('orders',0,x);
    if(key==='add' || key==='edit')return editItem(x,+y);
    if(key==='remove' && confirm(t('Remove this row from your draft?|¿Eliminar esta fila del borrador?')))
      change(next=>next[x]=next[x].filter(v=>v.id!==+y));
  }

  function paint(){
    if(!live())return;
    const a=state.a,k=model.compute(a);
    const writer=write?action('save','Save dashboard|Guardar tablero','primary')+
      (state.id?action('copy','Save a copy|Guardar copia'):''):'';
    content.innerHTML=heading('',fieldName+' · '+a.start+' — '+a.end)+
      `<div id="ops" translate="no"><div class="line wrap ops-bar">
        ${action('new','New|Nuevo')}
        ${list.length?`<select name="opsLoad" aria-label="${t('Shared dashboard|Tablero compartido')}">${opts(list.map(r=>[r.id,r.name+' · v'+r.version]),state.id)}</select>${action('load','Open|Abrir')}`:''}
        ${state.history.length?`<select name="opsHistory" aria-label="${t('Revision|Revisión')}">${opts(state.history.map(r=>[r.id,'v'+r.version+' · '+r.updated_at]))}</select>${action('archive','Open revision|Abrir revisión')}`:''}
        <div class="grow"></div>${action('manifest','Manifest|Manifiesto')}${action('csv','CSV')}${action('json','JSON')}${writer}</div>
        <div class="line wrap ops-sub"><b>${state.archived?t('Archived copy|Copia archivada')+' · v'+state.archived:esc(state.name || t('New dashboard|Tablero nuevo'))+(state.version?' · v'+state.version:'')}</b>
        <span>${state.dirty?t('Unsaved changes|Cambios sin guardar'):write?'':t('Read only|Solo lectura')}</span>
        <code id="opsID"></code></div>
        <div class="line wrap ops-tabs">${Object.entries(label).map(([key,name])=>action('tab:'+key,name,'',`aria-pressed="${key===state.tab}"`)).join('')}</div>
        <div class="ops-pane">${({board,plan:finance,orders:maintenance,materials,partners:owners})[state.tab](a,k)}</div></div>`;
    const root=inside('#ops');
    snapshot(a).then(({run_id})=>{
      if(root.isConnected)$('#opsID',root).textContent=run_id;
    }).catch(e=>{if(root.isConnected)toast(t(e.message));});
    root.onclick=guard(async e=>{
      const b=e.target.closest('[data-ops]');
      if(!b || root.inert)return;
      root.inert=true;
      try{await handle(b.dataset.ops);}
      catch(err){throw Error(t(err.message));}
      finally{root.inert=false;}
    });
    let from=null;
    for(const tile of $$('[data-tile]',root)){
      tile.ondragstart=e=>{from=+tile.dataset.tile;e.dataTransfer.setData('text/plain',String(from));};
      tile.ondragend=()=>{from=null;};
      tile.ondragover=e=>{if(from!=null)e.preventDefault();};
      tile.ondrop=e=>{if(from==null)return;e.preventDefault();move(from,+tile.dataset.tile);};
    }
    const graph=inside('#opsPlot');
    if(graph){
      const u=operationUnits(),series=new Map(a.series.map(r=>[r[0],r]));
      const dates=Array.from({length:k.days},(_,i)=>addDay(a.start,i));
      const points=fn=>dates.map((date,i)=>{
        const rate=series.has(date)?fn(series.get(date)):null;
        return rate==null?null:[i,u.show('oil',rate)];
      });
      const lines=[{label:t(model.tiles.oil),unit:u.unit('oil'),color:'#008473',points:points(r=>r[1])}];
      if(a.plan.oil>0)lines.push({label:t('Economic limit|Límite económico'),unit:u.unit('oil'),color:'#ba5b20',
        points:points(r=>r[2]==null?null:Math.max(0,(k.op/k.days-r[2]*a.plan.gas)/a.plan.oil))});
      graph.redraw=()=>chart(graph,lines,{dates,yLabel:u.unit('oil')});
      if(a.series.length)graph.redraw();else graph.innerHTML=empty(t('No reports|Sin reportes'));
    }
  }
  Study.watch(paint);
  paint();
}
