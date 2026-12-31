'use strict';
// Shared display adapter. Equations run on unrounded inputs in the declared
// units. Text tables always retain the units printed beside their headings.
const Study = (() => {
  const b=.158987294928, f=.3048, p=.06894757293168, g=f**3;
  const metric={
    'bbl/psi':['m³/bar',b/p], 'psi/s':['bar/s',p],'in³/rev':['cm³/rev',16.387064],'USD/STB':['USD/m³',1/b],'USD/bbl':['USD/m³',1/b],
    'USD/Mscf':['USD/Sm³',1e-3/g],'USD/ft':['USD/m',1/f],'Mscf/STB':['Sm³/m³',g*1000/b],
    'bbl/d':['m³/d',b], 'STB/d':['m³/d',b], bbl:['m³',b],'gal/d':['L/d',b*1000/42],'in²':['cm²',6.4516],'lb/ft²':['kg/m²',.45359237/(f*f)],'μs/ft':['μs/m',1/f], STB:['m³',b],
    'Mscf/d':['Sm³/d',g*1e3], 'MMscf/d':['Sm³/d',g*1e6], Mscf:['Sm³',g*1e3], scf:['Sm³',g],
    'scf/STB':['Sm³/m³',g/b],'scf/bbl':['Sm³/m³',g/b],
    ft:['m',f],in:['mm',25.4],'ft²':['m²',f*f],'ft³':['m³',g],'ft/s':['m/s',f],'ft/min':['m/min',f],
    psi:['bar',p],psia:['bar(a)',p],psig:['bar(g)',p],'psi/ft':['bar/m',p/f],'°F':['°C',5/9,-32],
    lb:['kg',.45359237],'lb/ft³':['kg/m³',.45359237/g],'lb/gal':['kg/m³',.45359237*42/b],lbf:['N',4.448221615],
    hp:['kW',.745699872],gal:['L',b*1000/42],gpm:['L/min',b*1000/42],'bbl/min':['m³/min',b],
    'ft·lbf':['N·m',1.355817948],'1/psi':['1/bar',1/p],'STB/d/psi':['m³/d/bar',b/p],ac:['ha',.40468564224],
    'lb/min':['kg/min',.45359237],'lb/bbl':['kg/m³',.45359237/b],'Btu/h':['kW',.00029307107],
    'md·ft':['md·m',f],'lb/ft':['kg/m',.45359237/f],'ft³/s':['m³/s',g],'ft³/min':['m³/min',g],
    'bbl/h':['m³/h',b],'bbl/ft':['m³/m',b/f],'psi²':['bar²',p*p],'gal/min':['L/min',b*1000/42],
  };
  function convert(unit,use=window.sfUnits.metric) {
    const [label,factor,offset=0]=use&&Object.hasOwn(metric,unit)?metric[unit]:[unit,1];
    return {label,show:x=>(x+offset)*factor,base:x=>x/factor-offset};
  }
  const t=s=>String(s??'').split('|')[document.documentElement.lang==='es'?1:0]??String(s??'');
  const num=x=>x==null?'—':Number.isFinite(x)?(+x.toPrecision(6)).toLocaleString('en-US',{maximumSignificantDigits:6}):'—';
  function form(fields,data){
    return Object.entries(fields).map(([key,[name,u,def,min,max]])=>{
      const {show,label}=convert(u), value=data[key]??def;
      if(u==='text')return `<label class="study-wide">${esc(t(name))}<textarea name="${key}" required maxlength="350000" rows="5" spellcheck="false">${esc(value)}</textarea></label>`;
      // Keep unrounded bases for unchanged fields on metric switches.
      const shown=value===''?'':+show(value).toPrecision(12);
      const bound=(s,v)=>Number.isFinite(v)?` ${s}="${+show(v).toPrecision(12)}"`:'';
      return `<label>${esc(t(name))} <small>${esc(label)}</small><input type="number" name="${key}" step="any" value="${shown}" data-shown="${shown}" data-original="${value}" required${bound('min',min)}${bound('max',max)}></label>`;
    }).join('');
  }
  function read(form,fields,units) {
    return Object.fromEntries(Object.entries(fields).map(([k,[,u,,min,max]])=>{
      const input=form.elements.namedItem(k), v=input.value;
      if(u==='text'||v==='')return [k,v];
      const value=v===input.dataset.shown?Number(input.dataset.original):convert(u,units).base(+v);
      return [k,Math.min(max??Infinity, Math.max(min??-Infinity,value))];
    }));
  }
  function watch(fn) {
    watchModelUnits(fn);
    window.addEventListener('op-language',fn);
    window.addEventListener('sf-before-render',()=>window.removeEventListener('op-language',fn),{once:true});
  }
  const showRow=([name,u,v])=>{
    const x=convert(u);
    return {parameter:t(name),value:v==null?null:typeof v==='string'?t(v):x.show(v),unit:x.label};
  };
  return {convert,t,num,form,read,watch,showRow};
})();
if(typeof module!=='undefined')module.exports=Study;

// Each browser-only exercise is independent of production and telemetry. No
// script text or equation supplied by the operator is ever evaluated.
function openCourse(){
  const {t,num,form,read,watch,convert,showRow}=Study;
  const items=window.OilCourse.slice().sort((a,b)=>(+a.day||99)-(+b.day||99));
  const days=[...new Set(items.map(x=>String(x.day)))];
  let item=items[0], displayed=window.sfUnits.metric,result, data={},selected='*';
  const drafts=new Map();
  function paint(){
    const day=d=>d==='p'?t('Plunger lift|Émbolo viajero'):t('Day |Día ')+d;
    const list=items.filter(x=>selected==='*'||String(x.day)===selected);
    const host=$('#content');
    host.innerHTML=heading('',t('Select a topic to work through a production problem with editable inputs.|Seleccione un tema para resolver un problema de producción con datos editables.'))+
     `<div class="study" translate="no"><section class="card study-select">
       ${select('chapter',t('PDF guide|Guía PDF'),[['*',t('All topics|Todos los temas')],...days.map(d=>[d,day(d)])],selected)}
       ${select('exercise',t('Workflow|Flujo de trabajo'),list.map(x=>[x.id,day(x.day)+'  /  '+t(x.title)]),item.id)}
     </section><div class="study-grid"><section class="card study-box">
      <small>PETR 5316 · ${day(item.day)} · pp. ${esc(item.pages)}</small>
      <h2>${esc(t(item.title))}</h2><p>${esc(t(item.help))}</p>
      <form id="exercise"><div class="study-fields">${form(item.inputs,data)}</div>
      <div class="line wrap"><button class="primary">${t('Calculate|Calcular')}</button><button type="button" id="example">${t('Reset example|Restablecer ejemplo')}</button></div></form>
      </section><div><section class="card study-box"><div id="exerciseResult" aria-live="polite"></div></section>
      <section class="card study-box"><h2>${t('Method|Método')}</h2><p class="study-equation">${esc(t(item.equation))}</p>
      <small>${esc(t(item.ref))} ${t('Equations use the original field units. Confirm assumptions before field use.|Las ecuaciones usan las unidades de campo originales. Verifique los supuestos antes del uso en campo.')}</small></section>
      </div></div></div>`;
    const f=$('#exercise'), out=$('#exerciseResult');
    displayed=window.sfUnits.metric;
    function compute(){
      data=read(f,item.inputs,displayed);
      try{
        result=item.run(data);
        opCapture('course-'+item.id,data,result,out.parentElement);
        const records=result.rows.map(showRow);
        if(records.some(r=>typeof r.value==='number'&&!Number.isFinite(r.value)))throw Error('Check the input range.|Revise el intervalo de entrada.');
        out.innerHTML=`<div class="line between"><h2>${t('Results|Resultados')}</h2><button type="button" id="courseCsv">${icon('download')}CSV</button></div>`+
        records.map(r=>`<div class="study-row"><span>${esc(r.parameter)}</span><b>${esc(typeof r.value==='string'?r.value:num(r.value))} ${esc(r.unit)}</b></div>`).join('')+
        `<p>${esc(t(result.note))}</p>`;
        $('#courseCsv').onclick=()=>csv(item.id,records,['parameter','value','unit']);
        if(result.plot){
          const [x,u,y,v,points]=result.plot,X=convert(u),Y=convert(v);
          const plot=document.createElement('div');plot.className='chart';out.append(plot);
          plot.redraw=()=>chart(plot,[{label:t(y),unit:Y.label,color:'#008170',points:points.map(pt=>pt&&pt.every(Number.isFinite)?[X.show(pt[0]),Y.show(pt[1])]:null)}],
            {xLabel:t(x)+' '+X.label,yLabel:t(y)+' '+Y.label,zero:false});
          plot.redraw();
        }
      }catch(e){out.innerHTML=`<p class="warning" role="alert">${esc(t(e.message))}</p>`;}
    }
    f.oninput=()=>{
    out.parentElement.querySelector(':scope > .op-snapshot')?.remove();
    out.innerHTML=empty(t('Calculate to refresh results.|Calcule para actualizar los resultados.'));};
    f.onsubmit=e=>{e.preventDefault();compute();};
    $('#example').onclick=()=>{data={};paint();};
    function choose(next){drafts.set(item.id,read(f,item.inputs,displayed));item=next;data=drafts.get(item.id)??{};paint();}
    $('[name=chapter]').onchange=e=>{selected=e.target.value;choose(items.find(x=>selected==='*'||String(x.day)===selected));};
    $('[name=exercise]').onchange=e=>choose(items.find(x=>x.id===e.target.value));
    if(f.checkValidity())compute();else f.oninput();
  }
  watch(()=>{data=read($('#exercise'),item.inputs,displayed);paint();});paint();
}
