'use strict';
// The language adapter may propose only this small analytical vocabulary.
// Source action, timeframe anchor, identity and authorization stay in the app.
const OilQueries = (() => {
  const maxRows=20000, timeoutMs=20000, dayMs=86400000;
  const signals = {
    oil:['Oil rate','STB/d'], water:['Water rate','bbl/d'], gas:['Gas rate','Mscf/d'],
    wor:['Water/oil ratio','bbl/STB'], gor:['Gas/oil ratio','scf/STB'], wcut:['Water cut','%'],
    whp:['Wellhead pressure','psia'],
  };
  const drilling = {
    rop:['Rate of penetration','ft/h','rop_ft_h'], wob:['Weight on bit','klbf','wob_klbf'],
    torque:['Torque','lb·ft','torque_lbft'], rpm:['Rotary speed','rpm','rpm'],
  };
  const schema={
    metric:{enum:[...Object.keys(signals),...Object.keys(drilling)]},
    view:{enum:['trend','scatter','decline','track']},
    rank:{enum:['field','rise','fall','highest','lowest']},
    limit:{type:'integer',minimum:1,maximum:12},
    days:{type:'integer',minimum:1,maximum:3653},
    cadence:{enum:['day','month']},
  };
  const defaults={metric:'oil',view:'trend',rank:'field',limit:5,days:90,cadence:'day'};
  const bad='Use the listed metrics, views and ranking choices. Check days and well count.';
  const ensure=(ok,msg=bad)=>{if(!ok)throw Error(msg);};
  function validate(raw){
    ensure(raw && typeof raw==='object' && !Array.isArray(raw) && Object.keys(raw).length===Object.keys(schema).length);
    for(const [key,spec] of Object.entries(schema)){
      const v=raw[key];
      ensure(Object.hasOwn(raw,key) && (spec.enum?spec.enum.includes(v):Number.isInteger(v)&&v>=spec.minimum&&v<=spec.maximum));
    }
    if(raw.view==='track'){
      ensure(Object.hasOwn(drilling,raw.metric)&&raw.rank==='field'&&raw.cadence==='day'&&raw.days<=7,
        'Drilling tracks require one drilling metric, field mode and 1–7 days of samples.');
    }else{
      ensure(Object.hasOwn(signals,raw.metric));
      ensure(raw.view!=='decline'||['oil','water','gas'].includes(raw.metric),'Choose oil, gas or water for the decline plot.');
    }
    return {...raw};
  }
  function normalize(text){
    ensure(typeof text==='string'&&text.trim()&&text.length<=750,'Enter a question of up to 750 characters.');
    const s=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    ensure(!/(?:[;{}<>]|--|\/\*|\b(?:drop|alter|truncate|select|update|insert|delete|remove|sql|create|merge|borrar?|elimin\w*|actualiz\w*|insert\w*|modific\w*)\b)/.test(s),
      'Ask a read-only question. SQL, commands and custom expressions are unavailable.');
    return s;
  }
  // Recognize a deliberately narrow set of EN/ES intents. Unclear requests
  // fail before any access to field records. The preview is always editable.
  function parse(text){
    const s=normalize(text), q={...defaults};
    const duration=s.match(/(?:^|\s)(-?\d+(?:\.\d+)?)\s*(d(?:ays?|ias?)?|weeks?|semanas?|months?|mes(?:es)?|years?|anos?)\b/);
    if(duration){
      const factor=/^(week|semana)/.test(duration[2])?7:/^(month|mes)/.test(duration[2])?30:/^(year|ano)/.test(duration[2])?365:1;
      q.days=+duration[1]*factor;
    }
    if(!duration){
      if(/\b(last year|ultimo ano|past year)\b/.test(s))q.days=365;
      else if(/\b(last month|ultimo mes|past month)\b/.test(s))q.days=30;
      else if(/\b(last week|ultima semana|past week)\b/.test(s))q.days=7;
    }
    const top=s.match(/\b(?:top|bottom|primeros|mejores|peores)\s*(-?\d+(?:\.\d+)?)/)||
      s.match(/(?:^|\s)(-?\d+(?:\.\d+)?)\s*(?:wells?|pozos?)\b/);
    if(top)q.limit=+top[1];
    const drill=/\b(rop|wob|rpm|torque|penetration|penetracion|barrena|drilling|perforacion)\b/.test(s);
    if(drill){
      const metric=/\b(wob|peso)\b/.test(s)?'wob':/\btorque\b/.test(s)?'torque':/\brpm\b/.test(s)?'rpm':'rop';
      return validate({...q,view:'track',metric,days:duration?q.days:7});
    }
    if(/\b(monthly|mensual\w*|by month|por mes)\b/.test(s))q.cadence='month';
    const decline=/\b(decline|declina\w*|semilog\w*)\b/.test(s);
    if(/\b(increase\w*|rising|rise|growth|gain|increment\w*|aument\w*|subida|crecimiento)\b/.test(s))q.rank='rise';
    else if(/\b(decrease\w*|drop\w*|fall\w*|lost|reduccion|disminu\w*|caida|descenso)\b/.test(s))q.rank='fall';
    else if(/\b(lowest|bottom|menor\w*|minim\w*)\b/.test(s))q.rank='lowest';
    else if(top||/\b(top|highest|largest|mayor\w*|maxim\w*)\b/.test(s))q.rank='highest';
    const scatter=/\b(vs|against|scatter|dispersion|versus|contra|frente a)\b/.test(s);
    const hasOil=/\b(oil|aceite|petroleo|crudo|qo)\b/.test(s);
    const hasWater=/\b(water|agua|qw)\b/.test(s);
    const metric=/\b(wor|raa|rap|water[- /]oil ratio|relacion agua[- /](?:aceite|petroleo))\b/.test(s)?'wor':
      /\b(gor|rga|rgp|gas[- /]oil ratio|relacion gas[- /](?:aceite|petroleo))\b/.test(s)?'gor':
      /\b(wcut|wc|water ?cut|corte de agua)\b/.test(s)?'wcut':
      /\b(whp|thp|wellhead pressure|presion (en|de) (la )?cabeza)\b/.test(s)?'whp':
      /\b(gas|qg)\b/.test(s)?'gas':hasWater&&!hasOil?'water':hasOil?'oil':null;
    ensure(metric,'Ask for oil, water, gas, WOR, GOR, water cut, wellhead pressure or a drilling track.');
    ensure(!scatter||(hasOil&&hasWater),'The scatter plot compares oil and water rates. Include both in your question.');
    return validate({...q,metric,view:scatter?'scatter':decline?'decline':'trend'});
  }
  function plan(raw,ctx){
    const q=validate(raw), field=Number(ctx.field), well=Number(ctx.well||0);
    ensure(Number.isSafeInteger(field)&&field>0,'Choose a field with at least one well.');
    ensure(Number.isSafeInteger(well)&&well>=0&&(!well||ctx.wells.some(w=>+w.id===well)),'Select a well in this field.');
    if(q.view==='track'){
      ensure(well>0,'Select one well for a drilling track.');
      return {query:q,action:'telemetry',filters:{field,well_id:well,mode:'drilling'},maxRows:120,timeoutMs};
    }
    const end=ctx.end;
    ensure(/^(19|20)\d\d-\d\d-\d\d$/.test(end)&&Number.isFinite(Date.parse(end))&&new Date(end).toISOString().slice(0,10)===end);
    const start=new Date(Date.parse(end)-(q.days-1)*dayMs).toISOString().slice(0,10);
    ensure(start>='1900-01-01','Choose dates within 1900–2099.');
    return {query:q,action:'production',filters:{field,start,end,well,export:true},maxRows,timeoutMs};
  }
  const value=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(+v)?+v:null;
  function point(bucket){
    const n=bucket.days.size, oil=bucket.oil, water=bucket.water, gas=bucket.gas;
    return {date:bucket.date,first:bucket.first,last:bucket.last,days:n,reports:bucket.reports,
      oil:oil/n,water:water/n,gas:gas==null?null:gas/n,
      wor:oil>0?water/oil:null,gor:oil>0&&gas!=null?1000*gas/oil:null,
      wcut:oil+water>0?100*water/(oil+water):null,
      whp:bucket.pressures?bucket.whp/bucket.pressures:null};
  }
  // Use reported days rather than calendar zeros. Compute ratios of totals.
  // A missing gas measurement makes gas and GOR unavailable for that bucket.
  function production(plan,records,wells){
    const {query:q,filters}=plan, grouped=new Map(), seen=new Set();
    const names=new Map(wells.map(w=>[+w.id,w.name]));
    const mismatch='The source changed or returned inconsistent records. Run the query again.';
    ensure(Array.isArray(records)&&records.length<=maxRows,mismatch);
    for(const row of records){
      const id=+row.well_id,date=row.day, oil=value(row.oil),water=value(row.water),gas=value(row.gas),whp=value(row.whp);
      ensure(names.has(id)&&(!filters.well||id===filters.well)&&date>=filters.start&&date<=filters.end&&
        /^\d{4}-\d\d-\d\d$/.test(date)&&!seen.has(id+':'+date)&&oil!==null&&water!==null&&oil>=0&&water>=0&&
        (row.gas==null||gas!==null&&gas>=0)&&(row.whp==null||whp!==null&&whp>=0),mismatch);
      seen.add(id+':'+date);
      const k=q.rank==='field'&&!filters.well?0:id;
      if(!grouped.has(k))grouped.set(k,new Map());
      const periods=grouped.get(k), label=q.cadence==='day'?date:date.slice(0,7);
      if(!periods.has(label))periods.set(label,{date:label,first:date,last:date,days:new Set(),reports:0,oil:0,water:0,gas:0,whp:0,pressures:0});
      const b=periods.get(label);
      b.days.add(date);b.reports++;b.oil+=oil;b.water+=water;
      if(b.first>date)b.first=date;
      if(b.last<date)b.last=date;
      b.gas=gas===null||b.gas===null?null:b.gas+gas;
      if(whp!==null){b.whp+=whp;b.pressures++;}
    }
    const eligible=[];
    for(const [id,periods] of grouped){
      const points=Array.from(periods.values(),point).sort((a,b)=>a.date.localeCompare(b.date));
      const first=points[0][q.metric],last=points.at(-1)[q.metric];
      const delta=first===null||last===null||points.length<2?null:last-first;
      if(q.rank==='rise'&&!(delta>0)||q.rank==='fall'&&!(delta<0)||
        ['highest','lowest'].includes(q.rank)&&last===null)continue;
      const score=q.rank==='rise'||q.rank==='fall'?delta:last;
      eligible.push({id,name:names.get(id)??null,score,first,last,delta,points});
    }
    const dir=['fall','lowest'].includes(q.rank)?1:-1;
    eligible.sort((a,b)=>dir*(a.score-b.score)||a.id-b.id);
    return {sourceRows:records.length,groups:grouped.size,eligible:eligible.length,series:eligible.slice(0,q.limit)};
  }
  function track(p,result,name){
    const {metric,days}=p.query;
    const points=[];
    for(const r of result.rows){
      if(r.t<result.now-days*86400 || r.t>result.now+5)continue;
      const good=r.quality==='good'&&r.values;
      points.push({date:new Date(r.t*1000).toISOString(),quality:r.quality,
        depth:good?value(r.values.md_ft):null,[metric]:good?value(r.values[drilling[metric][2]]):null});
    }
    return {sourceRows:result.rows.length,groups:1,eligible:points.length?1:0,asOfUTC:new Date(result.now*1000).toISOString(),
      series:points.length?[{id:p.filters.well_id,name,points}]:[]};
  }
  // Only these two read operations are available. Neither the model nor a
  // stored template can select a URL, field, operation, SQL or arbitrary body.
  async function execute(raw,ctx,read){
    const p=plan(raw,ctx), stop=Date.now()+timeoutMs;
    const remaining=()=>{const ms=stop-Date.now();ensure(ms>0,'Query timed out. Shorten the period or select a well.');return ms;};
    if(p.action==='telemetry'){
      const res=await read('telemetry',p.filters,remaining());
      remaining();
      ensure(Array.isArray(res.rows)&&res.rows.length<=120&&Number.isFinite(res.now));
      return {plan:p,result:track(p,res,ctx.wells.find(w=>+w.id===p.filters.well_id).name)};
    }
    const rows=[];
    let n;
    do{
      const res=await read('production',{...p.filters,offset:rows.length},remaining());
      const total=Number(res.total?.n);
      ensure(Number.isInteger(total)&&total>=0&&Array.isArray(res.rows)&&res.rows.length<=1000);
      ensure(total<=maxRows,'More than 20,000 reports. Shorten the period or select a single well.');
      ensure((n===undefined||n===total)&&rows.length+res.rows.length<=total&&(!total||res.rows.length),
        'The source changed or returned inconsistent records. Run the query again.');
      n=total;rows.push(...res.rows);
      remaining();
    }while(rows.length<n);
    return {plan:p,result:production(p,rows,ctx.wells)};
  }
  return {maxRows,timeoutMs,schema,defaults,signals,drilling,validate,normalize,parse,plan,production,track,execute};
})();
if(typeof module!=='undefined')module.exports=OilQueries;

/** Same-origin, read-only adapter. The timeout also covers response decoding. */
async function queryRead(action,filters,milliseconds,outer){
  if(!['production','telemetry'].includes(action))throw Error('Unknown action.');
  const controller=new AbortController(), abort=()=>controller.abort();
  outer.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,milliseconds);
  try{
    if(outer.aborted)throw Error('Cancelled');
    const response=await fetch('api.php',{method:'POST',signal:controller.signal,
      headers:{'Content-Type':'application/json','X-OilPixels':'1','X-CSRF':user?.csrf||''},
      body:JSON.stringify({...filters,action})});
    if(response.status===401){login();throw Error('Session expired. Please sign in again.');}
    const result=await response.json();
    if(!response.ok||result.error)throw Error(result.error||'Server unavailable. Check your connection.');
    return result;
  }catch(e){
    if(controller.signal.aborted)throw Error('Query timed out. Shorten the period or select a well.');
    throw e;
  }finally{clearTimeout(timer);outer.removeEventListener('abort',abort);}
}

/** Optional browser model only sees the question and analytical vocabulary.
 * No field records, credentials, database metadata or SQL enter this call. */
async function queryProposal(prompt,signal){
  OilQueries.normalize(prompt);
  const provider=window.LanguageModel;
  if(!provider||await provider.availability()==='unavailable')
    throw Error('No compatible browser model. Use the built-in interpreter.');
  const properties=OilQueries.schema;
  const responseConstraint={type:'object',properties,required:Object.keys(properties),additionalProperties:false};
  const session=await provider.create({signal,initialPrompts:[{role:'system',content:
    'Translate an English or Spanish production question to analytical settings only. '+
    'Use trend for time series, scatter for oil versus water, decline for semilog rates, track for drilling. '+
    'For track use 7 days or fewer. Rank field for combined data or single well, rise/fall for change, highest/lowest for final values. '+
    'For scatter metric identifies the ranking signal, e.g. wor for largest WOR increase. Return JSON only. '+
    'Defaults '+JSON.stringify(OilQueries.defaults)+'. Settings '+JSON.stringify(properties)}]});
  try{
    const raw=await session.prompt(prompt,{signal,responseConstraint});
    return OilQueries.validate(JSON.parse(raw));
  }finally{session.destroy();}
}

// Plot and CSV share one display conversion. Snapshot data always stay in
// FIELD units. ROP, WOB and torque use linear scaling at the point of display.
function queryUnits(key){
  const [name,unit]=OilQueries.signals[key]||OilQueries.drilling[key]||['Measured depth','ft'];
  const extra={'ft/h':['m/h',.3048],klbf:['kN',4.4482216152605],'lb·ft':['N·m',1.3558179483314],'bbl/STB':['m³/m³',1]};
  const d=Study.convert(unit), e=sfUnits.metric&&extra[unit];
  return {name:opText(name),unit:e?e[0]:d.label,show:v=>v==null?null:e?v*e[1]:d.show(v)};
}

async function openQueries(turn){
  const Q=OilQueries, examples=[
    'Show the top 5 wells with the highest WOR increase over the last 90 days and plot oil vs. water rate.',
    'Plot monthly GOR over 365 days.',
    'Show the top 3 wells with the highest water cut over 30 days.',
    'Plot oil decline for 90 days.',
    'Plot drilling ROP for 7 days.',
  ];
  if(!db?.wells?.length){$('#content').innerHTML=heading('')+empty('Choose a field with at least one well.');return;}
  const optsList=[['','All wells'],...wellOpts()];
  const root=$('#content');
  root.innerHTML=heading('','Ask in English or Spanish. Review the filter before reading field records.')+
    `<div class="study oq">
    <section class="card study-box">
      <div class="oq-prompt">
        <label>Question<textarea id="oq-prompt" maxlength="750" rows="3"></textarea></label>
        <div class="oq-select">
        <label>Well<select id="oq-well">${opts(optsList,'',true)}</select></label>
        ${select('oq-method','Interpreter',[['rules','Built-in rules'],['local','Local AI · browser language model']],'rules')}
        </div>
      </div>
      <div class="line wrap oq-examples">${['WOR increase','Monthly GOR','Highest water cut','Oil decline','ROP track'].map((label,i)=>`<button type="button" data-q-example="${i}">${label}</button>`).join('')}</div>
      <div class="line wrap">
        <button id="oq-prepare">Prepare query</button>
        <button id="oq-run" class="primary" disabled>Run query</button>
        <button id="oq-cancel" hidden>Cancel</button>
        <small id="oq-status" role="status"></small>
      </div>
      <p id="oq-error" class="warning" role="alert" hidden></p>
      <div id="oq-summary" class="oq-summary"></div>
      <details id="oq-detail">
        <summary>View query</summary>
        <div class="oq-plan">
          <label>Editable settings<textarea spellcheck="false" rows="9" id="oq-settings" maxlength="2000"></textarea></label>
          <label>Read-only API filters<pre id="oq-preview"></pre></label>
        </div>
        <div class="line wrap">
          <button id="oq-apply">Validate settings</button>
          <button id="oq-save">Save template</button>
          <label>Open template<input id="oq-file" type="file" accept=".json"></label>
        </div>
        <p>Templates store settings only. Field, well and end date come from this workspace.</p>
        <p>Production uses daily well reports. Days count back from the selected end date. Drilling uses up to 120 recent telemetry samples for one well. Queries stop at 20,000 reports or 20 seconds.</p>
        <pre translate="no">${esc(Object.entries(Q.schema).map(([k,v])=>k+'   '+(v.enum?.join(' / ')||v.minimum+' – '+v.maximum)).join('\n'))}</pre>
      </details>
    </section>
    <div id="oq-result" aria-live="polite"></div>
    </div>`;
  const get=id=>root.querySelector('#oq-'+id);
  const prompt=get('prompt'), selector=get('well'), method=root.querySelector('[name="oq-method"]'),
    settings=get('settings'), run=get('run'), prepare=get('prepare'), cancel=get('cancel'),
    status=get('status'), error=get('error'), preview=get('preview'), summary=get('summary'), host=get('result');
  const context=()=>({field:db.field,end:db.end,well:+selector.value,wells:db.wells});
  let active=null,revision=0,current=null,result=null,origin='rules',autoWell=false,disposePlot=()=>{};
  const isCurrent=i=>i===revision&&turn===requestId&&root.contains(host);
  const busy=flag=>{prepare.disabled=flag;cancel.hidden=!flag;run.disabled=flag||!current;};
  function clear(){
    revision++;
    active?.abort();active=null;
    current=result=null;error.hidden=true;status.textContent='';
    summary.replaceChildren();preview.textContent='';disposePlot();host.replaceChildren();
    busy(false);
  }
  function fail(e){
    status.textContent='';error.hidden=false;
    error.textContent=e instanceof SyntaxError?'Invalid JSON. Check commas, quotes and brackets.':e.message;
  }
  function review(q,how){
    const spec=Q.validate(q);
    settings.value=JSON.stringify(spec,null,2);
    const p=Q.plan(spec,context());
    origin=how;
    preview.textContent=JSON.stringify({action:p.action,...p.filters,maxRows:p.maxRows,timeoutMs:p.timeoutMs},null,2);
    current=p;
    const names={field:'Combined',rise:'Largest increase',fall:'Largest decrease',highest:'Highest final value',lowest:'Lowest final value',
      trend:'Time series',scatter:'Oil vs. water',track:'Drilling track',decline:'Semilog decline',day:'Daily',month:'Monthly'};
    const label=(s)=>`<span>${esc(s)}</span>`;
    const s=p.query;
    const metric=(Q.signals[s.metric]||Q.drilling[s.metric])[0];
    const badges=s.view==='track'?[metric,names[s.view],s.days+' days']:[
      s.rank==='field'?names.field:'Up to '+s.limit+' wells',names[s.rank],metric,names[s.view],names[s.cadence],p.filters.start+' – '+p.filters.end];
    summary.innerHTML=[...new Set(badges)].map(label).join('');
    status.textContent=how==='local'?'Check the model proposal before running.':'Review the filter, then run the query.';
    busy(false);
  }
  async function draft(){
    clear();
    const stamp=revision;
    active=new AbortController();busy(true);
    try{
      const local=method.value==='local';
      if(local)status.textContent='Preparing a local proposal…';
      const proposal=local?await queryProposal(prompt.value,active.signal):Q.parse(prompt.value);
      if(isCurrent(stamp))review(proposal,method.value);
    }catch(e){if(isCurrent(stamp))fail(e);}
    finally{if(isCurrent(stamp)){active=null;busy(false);}}
  }
  function manual(){
    clear();
    try{review(JSON.parse(settings.value),'template');}catch(e){fail(e);}
  }
  function sample(i){
    method.value='rules';
    // A demonstration track requires one well. Restore field scope for
    // the next example unless the operator explicitly selected a well.
    if(i===4&&!selector.value){selector.value=String(db.wells[0].id);autoWell=true;}
    else if(i!==4&&autoWell){selector.value='';autoWell=false;}
    prompt.value=opText(examples[i]);draft();
  }
  function refresh(){
    if(!result||turn!==requestId)return;
    disposePlot();
    disposePlot=queryResults(get('visual'),result,get('downloads').querySelector('button').dataset.run);
  }
  run.onclick=async()=>{
    if(!current)return;
    const {query}=current, source=origin;
    const ctx=context();
    clear();current=Q.plan(query,ctx);
    const stamp=revision;
    active=new AbortController();
    busy(true);status.textContent='Reading field records…';
    try{
      const signal=active.signal;
      const packet=await Q.execute(query,ctx,(action,body,ms)=>queryRead(action,body,ms,signal));
      if(!isCurrent(stamp))return;
      result=packet;
      host.innerHTML='<section class="card study-box"><div id="oq-downloads"></div><div id="oq-visual" translate="no"></div></section>';
      // Preserve the exact plan and source values, but never retain prompt text.
      const columns=query.view==='track'?{depth:'ft',[query.metric]:Q.drilling[query.metric][1]}:
        Object.fromEntries(Object.entries(Q.signals).map(([k,d])=>[k,d[1]]));
      opCapture('ai-query-plot-agent',{...packet.plan,interpreter:source,columns},packet.result,get('downloads'));
      refresh();
    }catch(e){if(isCurrent(stamp))fail(e);}
    finally{
      if(isCurrent(stamp)){
        active=null;review(query,source);status.textContent=result?'Query complete.':'';
      }
    }
  };
  prompt.oninput=()=>{clear();settings.value='';};
  method.onchange=()=>{clear();settings.value='';status.textContent=method.value==='local'?'The browser may download its local model on first use. Only the question is sent to the model.':'';};
  settings.oninput=()=>{clear();status.textContent='Validate your edited settings before running.';};
  selector.onchange=()=>{
    autoWell=false;
    if(!current){if(method.value==='rules')draft();else clear();return;}
    const {query}=current;
    clear();
    try{review(query,origin);}catch(e){fail(e);}
  };
  prepare.onclick=draft;cancel.onclick=clear;
  get('apply').onclick=manual;
  get('save').onclick=()=>{
    try{opSave('oil-pixels-query.json',Q.validate(JSON.parse(settings.value)));}catch(e){fail(e);}
  };
  get('file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    clear();const stamp=revision;
    try{
      if(file.size>4096)throw Error('Choose a query template up to 4 KiB.');
      const q=Q.validate(JSON.parse(await file.text()));
      if(!isCurrent(stamp))return;
      prompt.value='';review(q,'template');
    }catch(err){if(isCurrent(stamp))fail(err);}
    finally{e.target.value='';}
  };
  for(const b of root.querySelectorAll('[data-q-example]'))b.onclick=()=>sample(+b.dataset.qExample);
  window.addEventListener('sf-before-render',clear,{once:true});
  Study.watch(refresh);
  sample(0);
}

/** Render exact points in a zoom-independent canvas, with a pointer readout
 * and a separate keyboard-accessible table. The bitmap is the PNG export. */
function queryResults(host,packet,runId){
  const {plan,result}=packet,q=plan.query;
  const track=q.view==='track',scatter=q.view==='scatter',decline=q.view==='decline',monthly=q.cadence==='month';
  const t=opText, fmt=Study.num, label=s=>esc(t(s));
  const metric=queryUnits(q.metric), x=track?metric:scatter?queryUnits('oil'):null,
    y=track?queryUnits('depth'):scatter?queryUnits('water'):metric;
  const colors=['#077f6d','#c25d13','#5566bf','#a13978','#167bb4','#725334','#26834a','#6a46a9','#a33033','#697711','#39536e','#a44500'];
  const axis=u=>u.name+' ('+u.unit+')';
  const name=s=>s.name||t('Field total');
  const number=v=>fmt(metric.show(v));
  const lines=result.series;
  const title=track?t('Drilling track'):scatter?t('Oil vs. water'):decline?t('Semilog decline'):metric.name;
  const msg=track?'Only good samples are plotted. Measured depth increases downward.':
    'Rates use reported dates. WOR and GOR divide summed volumes. Incomplete gas leaves a gap. The first and last reported periods define the change.';
  host.innerHTML=`<div class="line wrap between"><h2>${esc(title)}</h2>
    <small>${label('Reports read')} · ${fmt(result.sourceRows)} &nbsp; ${label('Series shown')} · ${lines.length} / ${result.eligible}</small></div>
    <p>${label(msg)} ${decline?label('The log axis omits nonpositive rates. This plot shows observations only.'):''}</p>`;
  if(!lines.length){
    host.innerHTML+=empty(t('No matching observations. Check the period, well, ranking and available measurements.'));
    return ()=>{};
  }
  const rows=[];
  const epoch=s=>Date.parse(s+(monthly?'-01':''));
  const elapsed=s=>monthly?Number(s.slice(0,4))*12+Number(s.slice(5,7)):epoch(s)/86400000;
  const groups=lines.map((s,i)=>{
    const points=s.points.map(p=>{
      const vx=track?metric.show(p[q.metric]):scatter?x.show(p.oil):epoch(p.date);
      const vy=track?y.show(p.depth):scatter?y.show(p.water):metric.show(p[q.metric]);
      const row={run_id:runId,well_id:s.id||null,scope:name(s),period:p.date,
        metric:q.metric,value:metric.show(p[q.metric]),unit:metric.unit};
      Object.assign(row,track?{quality:p.quality,depth:vy,depth_unit:y.unit}:
        {days:p.days,reports:p.reports,first_date:p.first,last_date:p.last,delta:metric.show(s.delta)});
      if(scatter)Object.assign(row,{oil:vx,oil_unit:x.unit,water:vy,water_unit:y.unit});
      rows.push(row);
      if(vx===null||vy===null||decline&&vy<=0)return null;
      return {x:vx,y:decline?Math.log10(vy):vy,date:p.date,
        text:name(s)+' · '+p.date+' · '+(x?fmt(vx)+' '+x.unit+' / ':'')+fmt(vy)+' '+y.unit};
    });
    return {name:name(s),points,color:colors[i]};
  });
  const head=track?['Well','Time','Quality',axis(metric),axis(y)]:['Well','First report','Last report','First value','Last value','Change','Periods'];
  const body=track?rows.slice().reverse().map(r=>[r.scope,r.period,t(r.quality),fmt(r.value),fmt(r.depth)]):
    lines.map(s=>[name(s),s.points[0].first,s.points.at(-1).last,number(s.first),number(s.last),number(s.delta),fmt(s.points.length)]);
  host.insertAdjacentHTML('beforeend',`
    <div class="line wrap oq-legend">${groups.map((s,i)=>`<button type="button" aria-pressed="true" data-series="${i}"><i style="background:${s.color}"></i>${esc(s.name)}</button>`).join('')}</div>
    <canvas aria-label="${esc(title)}" class="${track?'oq-track':''}"></canvas>
    <div class="oq-tip"></div>
    <div class="line wrap between"><h3>${esc(axis(metric))}</h3>
      <div class="line wrap"><button id="oq-csv">CSV</button><button id="oq-png">PNG</button></div></div>
    <div class="oq-table">${table(head.map(label),body.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join(''))}</div>`);
  const canvas=host.querySelector('canvas'), tip=host.querySelector('.oq-tip'), ctx=canvas.getContext('2d');
  const hidden=new Set(), prefix='oil-pixels-query-'+runId.slice(0,8);
  let markers=[];
  function paint(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    canvas.width=w*2;canvas.height=h*2;
    ctx.setTransform(2,0,0,2,0,0);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
    const left=66, right=w-16, top=44, bottom=h-58;
    ctx.font='12px system-ui';ctx.fillStyle='#38546a';ctx.textAlign='left';
    ctx.fillText(axis(y)+(decline?' · log₁₀':''),6,20,w-12);
    const visible=groups.filter((_,i)=>!hidden.has(i));
    markers=[];
    const coords=visible.flatMap(s=>s.points.filter(Boolean));
    const buttons=host.querySelector('#oq-png');
    buttons.disabled=!coords.length;
    if(!coords.length){tip.textContent=t('No plottable values in this range.');return;}
    const range=key=>{
      let lo=Infinity,hi=-Infinity;
      for(const p of coords){lo=Math.min(lo,p[key]);hi=Math.max(hi,p[key]);}
      const pad=hi===lo?(key==='x'&&!x?43200000:Math.abs(lo)*.05||1):0;
      return [lo-pad,hi+pad];
    };
    const [xmin,xmax]=range('x'),[ymin,ymax]=range('y');
    const valueLabel=n=>Math.abs(n)>=1e5||Math.abs(n)>0&&Math.abs(n)<.001?n.toExponential(1):String(+n.toPrecision(4));
    const ticks=Math.max(1,Math.floor((right-left)/(x?65:95)));
    for(let j=0;j<=ticks;j++){
      const f=j/ticks,px=left+f*(right-left),v=xmin+f*(xmax-xmin);
      ctx.textAlign=j===0?'left':j===ticks?'right':'center';
      ctx.fillText(x?valueLabel(v):new Date(v).toISOString().slice(0,monthly?7:10),px,bottom+20,90);
    }
    ctx.textAlign='center';ctx.fillText(x?axis(x):t(monthly?'Month':'Date'),(right+left)/2,h-9,w-left);
    for(let j=0;j<=5;j++){
      const f=j/5,py=top+f*(bottom-top),v=ymin+(track?f:1-f)*(ymax-ymin);
      ctx.textAlign='right';ctx.fillStyle='#38546a';
      ctx.fillText(valueLabel(decline?10**v:v),left-9,py+4,left-11);
      ctx.strokeStyle='#dce5ea';ctx.beginPath();ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();
    }
    for(const group of visible){
      ctx.strokeStyle=ctx.fillStyle=group.color;ctx.lineWidth=2;
      let prev=null;
      for(const p of group.points){
        if(!p){prev=null;continue;}
        const px=left+(right-left)*(p.x-xmin)/(xmax-xmin),fraction=(p.y-ymin)/(ymax-ymin);
        const py=top+(bottom-top)*(track?fraction:1-fraction);
        if(!scatter&&prev&&(track||elapsed(p.date)-elapsed(prev.date)===1)){
          ctx.beginPath();ctx.moveTo(prev.px,prev.py);ctx.lineTo(px,py);ctx.stroke();
        }
        ctx.beginPath();ctx.arc(px,py,scatter?3:2,0,2*Math.PI);ctx.fill();
        markers.push({px,py,text:p.text});prev={px,py,date:p.date};
      }
    }
    tip.textContent=t('Move over a point for its well, date and values.');
  }
  canvas.onpointermove=e=>{
    let closest=null,distance=Infinity;
    for(const p of markers){
      const d=(p.px-e.offsetX)**2+(p.py-e.offsetY)**2;
      if(d<distance){closest=p;distance=d;}
    }
    if(closest)tip.textContent=closest.text;
  };
  for(const button of host.querySelectorAll('[data-series]'))button.onclick=()=>{
    const i=+button.dataset.series;
    if(hidden.has(i))hidden.delete(i);else hidden.add(i);
    button.setAttribute('aria-pressed',String(!hidden.has(i)));paint();
  };
  host.querySelector('#oq-csv').onclick=()=>csv(prefix,rows,Object.keys(rows[0]));
  host.querySelector('#oq-png').onclick=()=>{
    // Use a canvas copy so the exported image includes the active legend.
    const extra=document.createElement('canvas'), legend=groups.filter((_,i)=>!hidden.has(i));
    extra.width=canvas.width;extra.height=canvas.height+72+legend.length*40;
    const c=extra.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,extra.width,extra.height);
    c.drawImage(canvas,0,72);c.font='bold 27px system-ui';c.fillStyle='#253f53';
    c.fillText(title+' · '+runId.slice(0,8),14,44,extra.width-28);
    c.font='22px system-ui';legend.forEach((s,i)=>{c.fillStyle=s.color;c.fillText(s.name,20,canvas.height+95+i*40,extra.width-40);});
    extra.toBlob(blob=>{
      if(!blob)return;
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=prefix+'.png';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    });
  };
  paint();
  const observer=new ResizeObserver(paint);observer.observe(canvas);
  return ()=>observer.disconnect();
}
