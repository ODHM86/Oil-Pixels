'use strict';
// Read-only public files. Only documented absolute downhole curves can enter the solver.
async function pressureLibrary(use){
 const t=Study.t,base='samples/pta-library/',list=await (await fetch(base+'index.json')).json();
 const dlg=document.createElement('dialog');dlg.className='card study-box';dlg.style.cssText='width:min(760px,94vw);max-height:90vh;overflow:auto';
 dlg.innerHTML='<button style="float:right" data-close>×</button><h2>'+t('Pressure library|Biblioteca de presión')+'</h2><input type="search" aria-label="Search" placeholder="'+t('Search wells, tests or sources|Buscar pozos, pruebas o fuentes')+'"><select style="width:100%" aria-label="Pressure record"></select><section></section>';
 document.body.append(dlg);dlg.showModal();dlg.onclose=()=>dlg.remove();dlg.querySelector('[data-close]').onclick=()=>dlg.close();
 const search=dlg.querySelector('input'),select=dlg.querySelector('select'),detail=dlg.querySelector('section');let seq=0;
 function filter(){const q=search.value.trim().toLowerCase(),found=list.filter(e=>[e.id,e.title,e.well,e.mode,e.citation,e.basis].join(' ').toLowerCase().includes(q));select.innerHTML=found.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.title)+'</option>').join('');load()}
 async function load(){const ticket=++seq,e=list.find(r=>r.id===select.value);detail.textContent='';if(!e)return;try{
 const res=await fetch(base+encodeURIComponent(e.id)+'.json');if(!res.ok)throw Error('Data unavailable');const curves=await res.json();if(ticket!==seq||!dlg.open)return;
 detail.innerHTML='<h3>'+esc(e.well)+'</h3><p>'+esc([e.kind,e.location,e.basis,e.mode].join(' · '))+'</p><div data-chart style="height:225px"></div><p>'+curves.pressure.rows.length+' / '+e.n+' '+t('pressure readings shown|lecturas de presión visibles')+'</p><p>'+esc(e.notes)+'</p><p><a target="_blank" rel="noopener" href="'+esc(e.source)+'">'+esc(e.citation)+'</a> · <a target="_blank" rel="noopener" href="'+esc(e.license_url)+'">'+esc(e.license)+'</a></p><div class="line wrap">'+Object.keys(curves).map(k=>'<button data-csv="'+k+'">'+esc(k)+' CSV</button>').join('')+(e.eligible?'<button class="primary" data-use>'+t('Use in test|Usar en prueba')+'</button>':'')+'</div>';
 const c=curves.pressure;chart(detail.querySelector('[data-chart]'),[{label:c.header[1],unit:'',points:c.rows,color:'#07796a'}],{zero:false,xLabel:c.header[0],yLabel:c.header[1]});
 for(const btn of detail.querySelectorAll('[data-csv]'))btn.onclick=()=>{const k=btn.dataset.csv,s=curves[k];opSave(e.id+'-'+k+'.csv',[s.header,...s.rows].map(x=>x.join(',')).join('\n')+'\n','text/csv')};
 if(e.eligible)detail.querySelector('[data-use]').onclick=()=>{dlg.close();use(e,curves)};
 }catch(err){if(ticket===seq)detail.textContent=err.message}}
 select.onchange=load;search.oninput=filter;filter();
}
