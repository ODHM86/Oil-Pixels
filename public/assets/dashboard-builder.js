'use strict';
// Layout and optional user-entered table stay in this browser, scoped to the account and field.
function openDashboardBuilder(){
 const {t}=Study,host=$('#content'), key='oilpixels.boards.v1.'+user.id+'.'+db.field;
 const T=(a,b)=>t(a+'|'+b);
 let boards;
 try{boards=JSON.parse(localStorage.getItem(key)||'[]')}catch{boards=[]}
 if(!Array.isArray(boards)||!boards.length)boards=[{name:T('My dashboard','Mi tablero'),tiles:[],table:''}];
 let at=0,drag=null;
 const types=['line','bar','scatter','kpi'],typeName=k=>({line:T('Line','Línea'),bar:T('Bar','Barras'),scatter:T('Scatter','Dispersión'),kpi:T('Latest value','Último valor')})[k];
 function table(text){
  if(!text.trim())return [];
  const lines=text.trim().split(/\r?\n/),sep=lines[0].includes('\t')?'\t':',',cols=lines.shift().split(sep).map(s=>s.trim());
  if(lines.length>5000||cols.length<2||new Set(cols).size!==cols.length||cols.some(c=>!c||c.length>80))throw Error(T('Use unique column names and up to 5,000 rows.','Use nombres únicos y hasta 5000 filas.'));
  return lines.map(line=>{const vals=line.split(sep);if(vals.length!==cols.length)throw Error(T('Check the column count.','Revise las columnas.'));return Object.fromEntries(cols.map((c,i)=>[c,vals[i].trim()]))});
 }
 const rows=b=>{
  if(b.table)return table(b.table);
  const u=operationUnits();
  return db.series.map(r=>({Date:r.day,Oil:r.oil==null?null:u.show('oil',r.oil),Water:r.water==null?null:u.show('water',r.water),Gas:r.gas==null?null:u.show('gas',r.gas),'WC (%)':cut(r)}));
 };
 const axis=(b,k)=>!b.table&&['Oil','Gas','Water'].includes(k)?k+' ('+operationUnits().unit(k.toLowerCase())+')':k;
 function tile(type,b){const cols=Object.keys(rows(b)[0]||{Date:0,'Oil (STB/d)':0});return {type,x:cols[0],y:cols[1],name:''}}
 function render(){
  const b=boards[at],data=rows(b),cols=Object.keys(data[0]||{}),options=(xs,value)=>xs.map(x=>'<option '+(x===value?'selected':'')+'>'+esc(x)+'</option>').join('');
  host.innerHTML=heading('',T('Build a dashboard from daily field totals or your own table.','Cree un tablero con totales diarios del campo o una tabla propia.'))+'<section class="card study-box"><div class="line wrap"><select id="board-select">'+boards.map((v,i)=>'<option value="'+i+'" '+(i===at?'selected':'')+'>'+esc(v.name)+'</option>').join('')+'</select><button id="board-new">'+T('New dashboard','Nuevo tablero')+'</button><button class="primary" id="board-save">'+T('Save dashboards','Guardar tableros')+'</button></div><label>'+T('Dashboard name','Nombre del tablero')+'<input id="board-name" maxlength="80" value="'+esc(b.name)+'"></label><details><summary>'+T('Data source','Fuente de datos')+'</summary><p>'+T('Paste CSV or tab-separated rows with headers and units. Leave blank for field production.','Pegue filas CSV o tabuladas con encabezados y unidades. Deje vacío para producción del campo.')+'</p><textarea id="board-table" maxlength="300000">'+esc(b.table)+'</textarea><button id="board-apply">'+T('Apply data','Aplicar datos')+'</button></details><p>'+T('Drag a tile onto the dashboard or click to add.','Arrastre una tarjeta al tablero o pulse para agregar.')+'</p><div class="line wrap">'+types.map(k=>'<button draggable="true" data-add="'+k+'">'+typeName(k)+'</button>').join('')+'</div></section><section id="board-grid" class="dashboard-grid" aria-label="'+T('Dashboard canvas','Lienzo del tablero')+'"><div class="dashboard-drop" role="status">'+T('Drop a chart here','Suelte un gráfico aquí')+'</div>'+b.tiles.map((v,i)=>'<article class="card study-box" data-tile="'+i+'"><div class="line"><button draggable="true" data-grip="'+i+'" aria-label="Drag">⠿</button><input data-title maxlength="80" placeholder="'+T('Chart title','Título')+'" value="'+esc(v.name)+'"><button data-left>←</button><button data-right>→</button><button data-remove>×</button></div><div class="line wrap"><label>X<select data-x>'+options(cols,v.x)+'</select></label><label>Y<select data-y>'+options(cols,v.y)+'</select></label><label>'+T('Plot','Gráfico')+'<select data-type>'+types.map(k=>'<option value="'+k+'" '+(v.type===k?'selected':'')+'>'+typeName(k)+'</option>').join('')+'</select></label></div><div data-plot style="height:210px"></div></article>').join('')+'</section>';
  const grid=$('#board-grid');
  function add(k,pos=b.tiles.length){if(b.tiles.length>=32)return toast('32 tiles maximum');b.tiles.splice(pos,0,tile(k,b));render()}
  function move(i,j){if(j>=0&&j<b.tiles.length){b.tiles.splice(j,0,b.tiles.splice(i,1)[0]);render()}}
  $('#board-select').onchange=e=>{at=+e.target.value;render()};
  $('#board-name').oninput=e=>{b.name=e.target.value;$('#board-select').selectedOptions[0].textContent=b.name};
  $('#board-new').onclick=()=>{boards.push({name:T('Dashboard','Tablero')+' '+(boards.length+1),tiles:[],table:''});at=boards.length-1;render()};
  $('#board-save').onclick=()=>{try{localStorage.setItem(key,JSON.stringify(boards));toast(T('Saved in this browser','Guardado en este navegador'))}catch{toast(T('Browser storage is full','Almacenamiento lleno'))}};
  $('#board-apply').onclick=()=>{const raw=$('#board-table').value;try{table(raw);b.table=raw;b.tiles.forEach(v=>Object.assign(v,{x:tile(v.type,b).x,y:tile(v.type,b).y}));render()}catch(e){toast(e.message)}};
  function begin(event,payload){
   drag=payload;
   // Some browsers cancel native drag unless the payload is populated.
   event.dataTransfer.setData('text/plain',JSON.stringify(payload));
   event.dataTransfer.effectAllowed=payload.add?'copy':'move';
   grid.classList.add('dragging');
  }
  function end(){drag=null;grid.classList.remove('dragging')}
  for(const el of host.querySelectorAll('[data-add]')){
   el.onclick=()=>add(el.dataset.add);
   el.ondragstart=e=>begin(e,{add:el.dataset.add});
   el.ondragend=end;
  }
  grid.ondragover=e=>{if(!drag)return;e.preventDefault();e.dataTransfer.dropEffect=drag.add?'copy':'move'};grid.ondrop=e=>{e.preventDefault();if(!drag)return;const idx=+(e.target.closest('[data-tile]')?.dataset.tile??b.tiles.length);const payload=drag;end();if(payload.add)add(payload.add,idx);else move(payload.idx,Math.min(idx,b.tiles.length-1))};
  for(const el of grid.querySelectorAll('[data-tile]')){
   const i=+el.dataset.tile,v=b.tiles[i],get=s=>el.querySelector(s);
   get('[data-grip]').ondragstart=e=>begin(e,{idx:i});
   get('[data-grip]').ondragend=end;
   get('[data-left]').onclick=()=>move(i,i-1);get('[data-right]').onclick=()=>move(i,i+1);
   get('[data-remove]').onclick=()=>{b.tiles.splice(i,1);render()};
   get('[data-title]').oninput=e=>v.name=e.target.value;
   for(const prop of ['x','y','type'])get('[data-'+prop+']').onchange=e=>{v[prop]=e.target.value;render()};
   const number=x=>x==null||String(x).trim()===''?NaN:Number(x);
   const numeric=data.every(r=>r[v.x]==null||r[v.x]===''||Number.isFinite(number(r[v.x])));
   const points=data.map((r,j)=>{const x=numeric?number(r[v.x]):j,y=number(r[v.y]);return Number.isFinite(x)&&Number.isFinite(y)&&r[v.x]!=null&&r[v.x]!==''?[x,y]:null});
   const plot=get('[data-plot]');if(v.type==='kpi'){const last=points.filter(Boolean).at(-1);plot.innerHTML='<h2>'+esc(last?String(last[1]):'—')+'</h2>'+esc(axis(b,v.y));continue}
   chart(plot,[{label:v.y,unit:'',color:'#007968',points}],{type:v.type,categories:true,zero:false,dates:numeric?[]:data.map(r=>String(r[v.x])),xLabel:axis(b,v.x),yLabel:axis(b,v.y)})
  }
 }
 watchModelUnits(render);render()
}
