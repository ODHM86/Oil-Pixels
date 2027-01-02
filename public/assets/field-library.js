'use strict';
// Public practice data are isolated from operational reports and retain source time bases.
async function openFieldLibrary(turn){
 const {t}=Study,host=$('#content');
 const fields=[['norne','Norne'],['volve','Volve'],['johan-sverdrup','Johan Sverdrup']];
 const sections=[['production','Monthly field volumes|Volúmenes mensuales'],['wells','Wellbores|Pozos'],['pressure','Drill-stem tests|Pruebas DST'],['logs','Log inventory|Inventario de registros'],['samples','Fluid sample inventory|Inventario de muestras'],['casing','Casing and formation tests|Revestimiento y pruebas']];
 host.innerHTML=heading('',t('Real field records for practice|Datos reales para practicar'))+
 '<section class="card study-box"><div class="line wrap">'+
 select('practice-field',t('Field|Campo'),fields,'norne')+select('practice-data',t('Data|Datos'),sections.map(([k,v])=>[k,t(v)]),'production')+
 '<button id="practice-csv">CSV</button></div><label>'+t('Filter rows|Filtrar filas')+'<input id="practice-filter" type="search"></label>'+
 '<p>'+t('Monthly totals and well inventories retain their source units. The wellbore ID links the individual well tables.|Los totales mensuales e inventarios conservan las unidades de origen. El ID del pozo vincula las tablas.')+'</p>'+
 '<a href="https://www.sodir.no/en/facts/data-and-analyses/open-data/" target="_blank" rel="noopener">Sodir · NLOD</a> · <a href="https://opm-project.org/?page_id=559" target="_blank" rel="noopener">OPM · Norne</a><div id="practice-output"></div></section>';
 const field=$('[name=practice-field]'),kind=$('[name=practice-data]'),filter=$('#practice-filter'),out=$('#practice-output'),download=$('#practice-csv'),cache=new Map();
 let version=0;
 async function draw(){
  const seq=++version,key=field.value,section=kind.value;
  download.disabled=true;
  try{
   if(!cache.has(key)){
    const res=await fetch('samples/field-library/'+key+'.json?v=1.8.0');
    if(!res.ok)throw Error('Dataset unavailable');
    cache.set(key,await res.json());
   }
   if(seq!==version||turn!==requestId)return;
   const search=filter.value.trim().toLowerCase(),rows=cache.get(key)[section].filter(row=>Object.values(row).some(v=>String(v??'').toLowerCase().includes(search)));
   const columns=Object.keys(rows[0]||{});
   if(!rows.length){out.innerHTML=empty(t('No matching records.|Sin registros.'));return}
   const plot=section==='production';
   out.innerHTML=(plot?'<label>'+t('Plot value|Variable')+'<select id="practice-axis">'+columns.slice(1).map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label><div id="practice-plot" style="height:250px"></div>':'')+
   '<p>'+Math.min(rows.length,100)+' / '+rows.length+'</p><div style="overflow:auto"><table><thead><tr>'+columns.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+
   rows.slice(0,100).map(r=>'<tr>'+columns.map(k=>'<td>'+esc(r[k]??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
   if(plot){
    const axis=$('#practice-axis');
    const show=()=>chart($('#practice-plot'),[{label:axis.value,color:'#078575',points:rows.map((r,i)=>r[axis.value]==null?null:[i,r[axis.value]])}],{categories:true,dates:rows.map(r=>r.Month),yLabel:axis.value});
    axis.onchange=show;show();
   }
   download.disabled=false;download.onclick=()=>csv(key+'-'+section,rows,columns);
  }catch(e){if(seq===version&&turn===requestId)out.textContent=e.message}
 }
 field.onchange=kind.onchange=filter.oninput=draw;await draw();
}
