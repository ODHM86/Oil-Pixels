'use strict';
// Interchange adapters intentionally accept only declared, verifiable columns.
// A solver deck or imported log never contains executable code.
const OilExchange=(()=>{
  function check(v,message='Check the columns and units.'){if(!v)throw Error(message);}
  function parseLAS(text){
    let section='',version='',nil=-999.25,wrap='',n=0,depth='';
    const curves=[],rows=[];
    for(const raw of text.split(/\r?\n/)){
      const line=raw.trim();
      if(!line||line.startsWith('#'))continue;
      if(line[0]==='~'){section=line[1]?.toUpperCase();continue;}
      if(section==='A'){
        const v=line.split(/\s+/);
        check(v.length===curves.length&&v.every(s=>/^[+-]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)&&Number.isFinite(+s)));
        check(+v[0]!==nil&&++n<=50000&&n*v.length<=1e6);
        rows.push(v.map(x=>+x===nil?'':x));continue;
      }
      if(!['V','W','C'].includes(section))continue;
      const m=line.match(/^([^\s.]+)\s*\.(.*)$/);
      if(!m)continue;
      const k=m[1].toUpperCase(),value=m[2].split(':')[0].trim().split(/\s+/)[0];
      if(section==='V'&&k==='VERS')version=value;
      if(section==='V'&&k==='WRAP')wrap=value;
      if(section==='W'&&k==='NULL')nil=Number(value);
      if(section==='C'){
        check(curves.length<=100&&/^[A-Z][A-Z0-9_-]{0,31}$/.test(k)&&!curves.some(c=>c.code===k));
        if(!curves.length){check(/^(DEPT|DEPTH|MD)$/.test(k)&&/^(ft|m)$/i.test(value),'LAS depth must use FT or M.');depth=value.toLowerCase();}
        curves.push({code:k,unit:value});
      }
    }
    check(+version===2&&wrap.toUpperCase()==='NO'&&Number.isFinite(nil)&&curves.length>1&&rows.length>0,'Use unwrapped LAS 2.0 with measured depth.');
    rows.unshift(['MD ('+depth+')',...curves.slice(1).map(c=>c.code+' ('+c.unit+')')]);
    return rows;
  }
  function lasFile(well,depthUnit,codes,units,rows){
    check(rows.length&&codes.every(c=>/^[A-Z][A-Z0-9_-]*$/.test(c)&&!/\s|:/.test(units[c])),'LAS requires simple mnemonics and units.');
    let nil=-999.25;
    while(rows.some(row=>row.slice(2).some(v=>v!=null&&+v===nil)))nil-=10000;
    const u=depthUnit.toUpperCase();
    return ['~Version','VERS. 2.0 : LAS','WRAP. NO : One line per depth','~Well',
      'STRT.'+u+' '+rows[0][1]+' :','STOP.'+u+' '+rows.at(-1)[1]+' :','STEP.'+u+' 0 : Variable step','NULL. '+nil+' :',
      'WELL. '+String(well).replace(/[\r\n:]/g,' ')+' :','~Curve','DEPT.'+u+' : Measured depth',
      ...codes.map(c=>c+'.'+units[c]+' : '+c),'~ASCII',...rows.map(r=>r.slice(1).map(v=>v??nil).join(' ')),''].join('\r\n');
  }
  // Peng–Robinson compressibility roots for a homogeneous mixture, k_ij = 0.
  // Wilson K ratios and Rachford–Rice provide an independent initial split,
  // not a stability calculation or a converged fugacity flash.
  function fluid(data){
    check(data.length<=80&&Math.abs(data.reduce((s,r)=>s+r[0],0)-100)<1e-5&&
      data.every(([z,tc,pc,w])=>z>=0&&tc>0&&pc>0&&w>=-.5&&w<=1));
    const [T,P]=data[0].slice(4);
    check(T>0&&P>0&&data.every(r=>r[4]===T&&r[5]===P));
    let a=0,b=0;
    const components=data.map(([percent,tc,pc,w])=>{
      const x=percent/100,k=.37464+1.54226*w-.26992*w*w,tr=T/tc,pr=P/pc;
      a+=x*Math.sqrt(.45724*pr)*(1+k*(1-Math.sqrt(tr)))/tr;
      b+=x*.0778*pr/tr;
      return [x,pc/P*Math.exp(5.373*(1+w)*(1-1/tr))];
    });
    const A=a*a,U=b-1,V=A-3*b*b-2*b,W=-A*b+b*b+b**3;
    const p=V-U*U/3,q=2*U**3/27-U*V/3+W,disc=q*q/4+(p/3)**3;
    const roots=(disc>=0?[Math.cbrt(-q/2+Math.sqrt(disc))+Math.cbrt(-q/2-Math.sqrt(disc))]:
      [0,1,2].map(i=>2*Math.sqrt(-p/3)*Math.cos(Math.acos(Math.max(-1,Math.min(1,-q/(2*Math.sqrt(-((p/3)**3))))))/3+i*2*Math.PI/3)))
        .map(y=>y-U/3).filter(z=>z>b).sort((x,y)=>x-y);
    check(roots.length>0);
    const f=v=>components.reduce((s,[x,k])=>s+x*(k-1)/(1+v*(k-1)),0);
    let l=0,r=1;
    for(let i=0;i<60;i++){const m=(l+r)/2;if(f(m)>0)l=m;else r=m;}
    return [[T,P,roots[0],roots.at(-1),f(0)<=0?0:f(1)>=0?1:l]];
  }
  const methods={
    nodal:['IPR / VLP','q_STBd,IPR_psia,VLP_psia','200,3000,2100\n600,2550,2250\n1000,2050,2520','q_STBd,IPR_psia,VLP_psia,residual_psi',
      r=>r.map(([q,i,v],j)=>{check(q>=0&&i>0&&v>0&&(!j||r[j-1][0]<q));return [q,i,v,i-v];}),
      'Compare imported profiles. Linear interpolation finds sign changes.|Compare perfiles importados. Los cruces usan interpolación lineal.'],
    transient:['Boundary history|Historial de frontera','time_h,measured_psia,model_psia','0,1500,1510\n1,1495,1494\n2,1480,1492','time_h,measured_psia,model_psia,residual_psi',
      r=>r.map(([x,y,z],i)=>{check(x>=0&&y>0&&z>0&&(!i||x>r[i-1][0]));return [x,y,z,y-z];}),
      'Compare a transient model and measured pressures at the same time.|Compare presiones medidas y modeladas al mismo tiempo.'],
    pvt:['Black oil PVT|PVT de aceite negro','p_psia,Bo_rbSTB,Rs_scfSTB,mu_cP','500,1.1,95,2.2\n1500,1.22,310,1.3','p_psia,Bo_rbSTB,Rs_scfSTB,mu_cP',
      r=>r.map(([p,b,s,m],i)=>{check(p>0&&b>0&&s>=0&&m>0&&(!i||p>r[i-1][0]));return [p,b,s,m];}),
      'Freeze a positive pressure-ordered PVT table in a versioned JSON file.|Conserve la tabla PVT ordenada por presión en un JSON con versión.'],
    fluid:['Peng–Robinson EOS','mol_pct,Tc_K,Pc_bar,omega,T_K,P_bar','80,190.56,45.99,0.011,300,40\n20,425.12,37.96,0.2,300,40','T_K,P_bar,Z_min,Z_max,Wilson_vapor_fraction',fluid,
      'PR cubic, zero binary interaction. Wilson split is an estimate. Use the Python bridge for a flash.|Cúbica PR sin interacción binaria. Wilson estima el reparto. Use el puente Python para el flash.'],
    steam:['Steam heat loss|Pérdida de calor de vapor','mass_kgs,quality,hfg_kJkg,U_Wm2K,D_m,L_m,dT_K','3,0.8,1900,5,0.12,1800,150','loss_kW,exit_quality,excess_loss_kW',
      r=>r.map(([m,x,h,u,d,l,t])=>{check(m>0&&x>=0&&x<=1&&h>0&&u>=0&&d>0&&l>=0&&t>=0);
        const loss=u*Math.PI*d*l*t/1000;return [loss,Math.max(0,x-loss/m/h),Math.max(0,loss-m*x*h)];}),
      'Steady heat loss UπDLΔT. Constant pressure and latent heat. Excess loss means subcooling is unresolved.|Pérdida estacionaria UπDLΔT. Presión y calor latente constantes. La pérdida excedente requiere evaluar subenfriamiento.'],
    logs:['Petrophysics QC|Control petrofísico','MD_ft,GR_API,RHOB_gcc,Rt_ohmm,Rw_ohmm','5000,45,2.38,12,0.08\n5010,77,2.4,9,0.08','MD_ft,VSH_vv,PHID_vv,SW_vv',
      r=>r.map(([d,g,rho,rt,rw])=>{check(d>=0&&rt>0&&rw>0&&rho>1&&rho<2.65);
        const phi=(2.65-rho)/1.65;return [d,Math.min(1,Math.max(0,(g-20)/100)),phi,Math.sqrt(rw/rt)/phi];}),
      'Vsh from 20–120 API. Density porosity uses 2.65 and 1 g/cm³. Archie a=1, m=n=2 for clean rock. Sw above 1 flags inconsistent inputs.|Vsh de 20 a 120 API. Porosidad con 2.65 y 1 g/cm³. Archie a=1, m=n=2 para roca limpia. Sw mayor que 1 indica inconsistencia.'],
    survey:['Well survey|Trayectoria del pozo','MD_ft,Inc_deg,Azi_deg','0,0,0\n2000,30,40\n4000,75,65','MD_ft,TVD_ft,north_ft,east_ft',
      r=>{let z=0,n=0,e=0,v;return r.map(([d,i,a],j)=>{
        check(i>=0&&i<=180&&a>=0&&a<=360&&(j?d>r[j-1][0]:d===0));
        i*=Math.PI/180;a*=Math.PI/180;
        const q=[Math.cos(i),Math.sin(i)*Math.cos(a),Math.sin(i)*Math.sin(a)];
        if(j){
          const dog=Math.acos(Math.min(1,Math.max(-1,q.reduce((s,x,k)=>s+x*v[k],0))));check(dog<Math.PI-.00001);
          const s=(d-r[j-1][0])*(dog>1e-8?Math.tan(dog/2)/dog:.5);
          z+=s*(q[0]+v[0]);n+=s*(q[1]+v[1]);e+=s*(q[2]+v[2]);
        }
        v=q;return [d,z,n,e];
      });},'Minimum curvature from a station at MD 0. Azimuth clockwise from north.|Curvatura mínima desde PM 0. Azimut en sentido horario desde el norte.']
  };
  function compute(id,raw){
    const spec=methods[id],n=spec[1].split(',').length;
    const a=raw.trim().split(/\r?\n/);
    if(a[0].replace(/\t/g,',')===spec[1])a.shift();
    check(a.length>=1&&a.length<=5000);
    const input=a.map(s=>s.split(/[,\t]/).map(x=>{check(x.trim()!==''&&Number.isFinite(+x));return +x;}));
    check(input.every(r=>r.length===n));
    const out=spec[4](input);
    check(out.every(r=>r.every(Number.isFinite)));
    const roots=[];
    if(id==='nodal')out.forEach(([q,,,v],i)=>{
      if(v===0)roots.push(q);
      else if(i&&v*out[i-1][3]<0)roots.push(q-v*(q-out[i-1][0])/(v-out[i-1][3]));
    });
    return {input,out,roots};
  }
  return {methods,parseLAS,lasFile,compute};
})();
if(typeof module!=='undefined')module.exports=OilExchange;

// Keep imports in-memory until the user chooses to download a snapshot or
// explicitly submits a new routing revision. No remote model is executed.
async function openExchange(turn){
  const {methods,compute}=OilExchange,{t,num}=Study;
  let method='nodal',raw=methods[method][2],history=[],draft={},until=today();
  const content=$('#content'), fieldId=db.field;
  const list=async()=>history=(await api('assetLinks',{field:fieldId,op:'list'})).rows;
  await list();if(turn!==requestId)return;
  function renderExchange(){
    content.innerHTML=heading(button('nav','Well logs','logs','','logs')+button('nav','OPM Flow','opm','','opm'))+
      `<div class="study" translate="no">
        <div class="card study-select">${select('adapter',t('Table format|Formato de tabla'),Object.entries(methods).map(([k,v])=>[k,t(v[0])]),method)}
          <button id="adapter-example">${t('Load example|Cargar ejemplo')}</button></div>
        <div class="study-grid"><form id="exchange-in" class="card study-box">
          <h2>${esc(t(methods[method][0]))}</h2><p>${esc(t(methods[method][5]))}</p>
          <label>${t('Fixed units in column order|Unidades fijas en orden de columnas')}<br><code>${esc(methods[method][1])}</code>
          <textarea rows="7" maxlength="500000" spellcheck="false" required>${esc(raw)}</textarea></label>
          <label>CSV / TSV<input type="file" accept=".csv,.tsv,.txt"></label>
          <button class="primary">${t('Check table|Validar tabla')}</button></form>
          <section class="card study-box"><div id="exchange-out" aria-live="polite"></div></section>
        </div>
        <section class="card study-box"><h2>${t('Completion routing|Conexiones de terminaciones')}</h2>
        <p>${t('The latest revision on or before the selected day is the route for each well and completion. Add a disconnected revision to end a route.|La última revisión en la fecha seleccionada o antes define la ruta para el pozo y la terminación. Añada una revisión desconectada para cerrar la ruta.')}</p>
        <div class="line wrap">${input('asOf',t('As of|Al día'),until,'date')}<button id="routes-json">${t('All revisions|Todas las revisiones')} · JSON</button></div>
        <div id="links-table"></div>
        ${canWrite()&&db.wells.length?`<form id="add-route">
          <div class="study-fields">${select('well_id',t('Wellbore|Pozo'),wellOpts(),draft.well_id)}
          ${[['pad','Pad|Plataforma'],['completion','Completion ID|ID de terminación'],['node','Surface node|Nodo de superficie'],['flowline','Flowline|Línea de flujo']].map(([k,s])=>input(k,t(s),draft[k]||'','text','maxlength="80" required')).join('')}
          ${input('effective',t('Effective date|Fecha efectiva'),draft.effective||until,'date','min="1900-01-01" max="2099-12-31" required')}
          ${select('status',t('State|Estado'),[['connected',t('Connected|Conectada')],['disconnected',t('Disconnected|Desconectada')]],draft.status)}</div>
          <button class="primary">${t('Save revision|Guardar revisión')}</button><p id="issue" role="alert" hidden></p></form>`:''}
        </section>
        <section class="card study-box"><h2>${t('External tools|Herramientas externas')}</h2>
        <p>${t('Use Well logs for LAS 2.0, OPM Flow for decks and grids, and the command-line tools below for tenant exports and scientific libraries. Only the listed file subsets are supported.|Use Registros de pozo para LAS 2.0, OPM Flow para modelos y mallas y los comandos indicados para exportaciones y bibliotecas científicas. Solo se admiten los formatos enumerados.')}</p>
        <code>tools/osdu.php · tools/python/oil_pixels_bridge.py</code></section></div>`;
    const f=$('#exchange-in'),area=$('textarea',f),output=$('#exchange-out');
    function clear(){output.replaceChildren();output.parentElement.querySelector('.op-snapshot')?.remove();}
    function solve(){
      clear();raw=area.value;
      try {
        const {input:values,out,roots}=compute(method,raw),keys=methods[method][3].split(',');
        output.innerHTML=`<div class="line between"><h2>${t('Results|Resultados')} · ${out.length}</h2><button type="button" id="adapter-csv">CSV</button></div>`+
          (method==='nodal'?`<p>q (STB/d) · ${roots.map(num).join(', ')||'—'}</p>`:'')+
          table(keys,out.slice(0,100).map(r=>'<tr>'+r.map(x=>'<td>'+num(x)+'</td>').join('')+'</tr>').join(''))+
          (out.length>100?`<small>${t('First 100 rows shown.|Se muestran las primeras 100 filas.')}</small>`:'');
        $('#adapter-csv').onclick=()=>csv(method,out.map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]]))),keys);
        opCapture('exchange-'+method,{columns:methods[method][1],values},{columns:keys,out,roots},output.parentElement,'EXPLICIT');
      } catch(e){output.innerHTML=empty(t('Check the numeric columns, order and units.|Revise las columnas numéricas, el orden y las unidades.'));}
    }
    f.onsubmit=e=>{e.preventDefault();solve();};
    area.oninput=()=>{raw=area.value;clear();};
    $('input[type=file]',f).onchange=guard(async e=>{
      const file=e.target.files[0];if(!file)return;
      if(file.size>500000)throw Error('500 kB max.');
      area.value=await file.text();solve();
    });
    $('[name=adapter]').onchange=e=>{method=e.target.value;raw=methods[method][2];renderExchange();};
    $('#adapter-example').onclick=()=>{area.value=methods[method][2];solve();};
    function draw(){
      const latest=new Map();
      for(const {data:r} of history){
        if(r.effective<=until&&(!latest.has(r.completion_id)||latest.get(r.completion_id).effective<r.effective))latest.set(r.completion_id,r);
      }
      const keys=['effective','pad','well_id','completion','node','flowline','status'];
      $('#links-table').innerHTML=latest.size?table(keys,Array.from(latest.values(),r=>'<tr>'+keys.map(k=>'<td>'+esc(k==='well_id'?well(r[k])?.name||r[k]:r[k])+'</td>').join('')+'</tr>').join('')):empty(t('No routes on this date.|No hay rutas en esta fecha.'));
    }
    $('[name=asOf]').onchange=e=>{until=e.target.value;draw();};
    $('#routes-json').onclick=()=>opSave('field-'+fieldId+'-routes.json',history);
    const add=$('#add-route');
    if(add){
      add.oninput=()=>{draft=obj(add);};
      add.onsubmit=guard(async e=>{
        e.preventDefault();
        const v=obj(add);
        await api('assetLinks',{...v,field:fieldId,op:'append'});
        if(turn!==requestId)return;
        until=v.effective;draft=v;await list();if(turn===requestId)renderExchange();
      });
    }
    draw();solve();
  }
  Study.watch(renderExchange);renderExchange();
}
