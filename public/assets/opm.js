'use strict';

// Build an I-fast Cartesian case without sending names, survey coordinates or
// scripts. All calculations and requests use metres, bara, days, cP and mD.
const OpmCase = (() => {
  const defaults = () => ({ initial: 250, producer: 200, injector: 300, muo: 2, muw: 0.5, kvkh: 0.1, days: 365, steps: 24 });
  function synthetic() {
    const flat = (v) => Array(100).fill(v);
    return { nx: 10, ny: 10, nz: 1, dx: 50, dy: 50, tops: flat(2000), dz: flat(10),
      phi: flat(0.20), perm: flat(100), sw: flat(0.25) };
  }
  function project(data) {
    if (data?.schema !== 1 || +data.stage < 2) throw Error('Save a completed geomodel grid first.');
    const { nx, ny, nz, dx, dy, cells } = GeoKernel.grid(data);
    const vector = (name) => cells.map((cell) => cell[name]);
    return { nx, ny, nz, dx, dy, tops: vector('top').slice(0, nx * ny), dz: vector('dz'),
      phi: vector('phi'), perm: vector('perm'), sw: vector('sw') };
  }
  const variables = {
    FOPR: ['Oil rate', 'Sm³/d', 'STB/d'], FWPR: ['Water rate', 'Sm³/d', 'bbl/d'],
    FWIR: ['Water injection rate', 'Sm³/d', 'bbl/d'], FPR: ['Field pressure', 'bara', 'psia'],
    FOPT: ['Cumulative oil', 'Sm³', 'STB'], FWPT: ['Cumulative water', 'Sm³', 'bbl'],
    FWIT: ['Cumulative injection', 'Sm³', 'bbl'],
  };
  const factor = (key, metric) => metric ? 1 : ['initial','producer','injector','FPR'].includes(key)
    ? 1 / 0.06894757293168 : variables[key] || key === 'pv' ? 1 / 0.158987294928 : 1;
  // Compare at observation times only, without extrapolation or data writes.
  function match(rows, text, key, metric) {
    const points = [];
    if (text.length>100000) throw Error('Use up to 1,000 observations within the simulated time range.');
    let residual = 0;
    for (const line of text.trim().split(/\r?\n/)) {
      const cells = line.trim().split(/[,;\t]/);
      const day = +cells[0], observed = +cells[1] / factor(key,metric);
      if (cells.length!==2 || cells.some(c=>!c.trim()) || !Number.isFinite(day) || !Number.isFinite(observed) ||
          day<= (points.at(-1)?.[0] ?? -1) || day<rows[0].TIME || day>rows.at(-1).TIME || points.length>=1000)
        throw Error('Use up to 1,000 observations within the simulated time range.');
      const j=rows.findIndex(row=>row.TIME>=day);
      const a=rows[Math.max(0,j-1)], b=rows[j];
      const value=b.TIME===a.TIME ? b[key] : a[key]+(b[key]-a[key])*(day-a.TIME)/(b.TIME-a.TIME);
      residual+=Math.abs(value-observed);
      points.push([day,observed]);
    }
    return {points,mae:residual/points.length};
  }
  return { defaults, synthetic, project, factor, variables, match };
})();

/** Export an independent METRIC deck or inspect the current user's latest Flow
 * job. No local forecast stands in for a missing worker or an incomplete run. */
window.openOPM = async function openOPM(turn) {
  const content = $('#content'), fieldID = Number(db.field) || 0;
  const active = () => turn === requestId && content.isConnected && !!user;
  const within = (selector) => $(selector, content);
  const K = OpmCase, controls = K.defaults();
  const fields = {
    initial: ['Initial pressure', 'bara', 'psia', 1, 2000],
    producer: ['Producer BHP', 'bara', 'psia', 0.1, 2000],
    injector: ['Injector BHP', 'bara', 'psia', 1, 2500],
    muo: ['Oil viscosity', 'cP', 'cP', 0.01, 10000],
    muw: ['Water viscosity', 'cP', 'cP', 0.01, 10000],
    kvkh: ['Kv/Kh', '–', '–', 0, 10],
    days: ['Duration', 'd', 'd', 1, 36500],
    steps: ['Report steps', '–', '–', 1, 120],
  };
  let metric = !!window.sfUnits?.metric, mesh = K.synthetic(), variable = 'FOPR', chartType = 'line';
  let job = null, busy = false, online = false, writer = false, generation = 0, timer, selection = '';
  const observed = {};
  const request = (task, body = {}) => api('opm', { task, field: fieldID, ...body });
  const units = (spec) => spec[metric ? 1 : 2];
  const project = (k, value) => value * K.factor(k, metric);
  const pending = () => job && ['queued','running'].includes(job.state);
  content.innerHTML = heading('', 'Two-phase waterflood with Open Porous Media') + `
    <div class="opm">
      <div class="card opmBar">
        <label>Grid source<select id="opmSource"><option value="">Synthetic waterflood</option></select></label>
        ${select('opmUnits','Units',[['field','Field'],['metric','Metric']],metric ? 'metric' : 'field')}
        <span id="opmHealth" role="status"></span>
        <button id="opmDeck">${icon('download')} Export .DATA</button>
        <button id="opmGrid">Export GRDECL</button>
        <button id="opmRun" class="primary" disabled>${icon('run')} Run OPM Flow</button>
      </div>
      <div id="issue" role="alert" hidden></div>
      <div class="opmPair">
        <div class="card opmBody">
          <h2>Waterflood controls</h2>
          <form id="opmForm"></form>
          <small>Keep producer BHP below initial pressure and injector BHP above it.</small>
        </div>
        <div class="card opmBody">
          <h2>Well placement</h2>
          <div id="opmMap"></div>
          <small>Top layer permeability in mD. Both vertical wells complete every layer.</small>
        </div>
      </div>
      <section class="card opmBody" id="opmResults" aria-live="polite"></section>
      <details class="card opmBody"><summary>Model assumptions and units</summary>
        <p>This example uses water and dead oil, closed boundaries, uniform initial pressure, zero capillary pressure and hypothetical rock and fluid properties. Review the exported deck before using it for field decisions.</p>
        <p>Saved geomodels supply the grid, porosity, permeability and initial water saturation. Set the two well pressures and fluid properties here. The single-phase history and well location are excluded.</p>
        <p>Pore volume = Σ Δx Δy Δz φ. Vertical permeability = Kh × Kv/Kh. Deck inputs use metres, bar absolute, cP and days. Flow reports surface volumes at standard conditions.</p>
        <p>Run OPM Flow uses a separate site worker. Without it, export OILPIX.DATA and run the deck on a host with OPM Flow installed.</p>
        <code>flow OILPIX.DATA</code>
      </details>
    </div>`;
  function health() {
    const run = within('#opmRun');
    run.disabled = busy || pending() || !online || !writer;
    within('#opmDeck').disabled = busy;
    within('#opmGrid').disabled = busy;
    within('#opmSource').disabled = busy;
    within('#opmHealth').textContent = !fieldID ? 'Select a field to run Flow.' : !writer ?
      'Deck export only' : online ? 'OPM worker online' : 'Worker offline · Deck export available';
  }
  function drawForm() {
    const f = within('#opmForm');
    f.innerHTML = Object.entries(fields).map(([key, [name,,,min,max]]) => {
      const unit = units(fields[key]);
      const label = unit === '–' ? name : name + ' · ' + unit;
      const display = controls[key] == null ? '' : Number(project(key, controls[key]).toPrecision(12));
      return input(key, label, display, 'number', `required step="${key==='steps'?1:'any'}" min="${project(key,min)}" max="${project(key,max)}"`);
    }).join('');
    f.oninput = (e) => {
      const item = e.target;
      controls[item.name] = item.value === '' ? null : item.valueAsNumber / K.factor(item.name, metric);
    };
    f.onsubmit = (e) => e.preventDefault();
  }
  function drawMap() {
    const {nx,ny,nz,dx,dy,dz,phi,perm} = mesh;
    const pv = dz.reduce((sum,h,i) => sum + dx * dy * h * phi[i], 0);
    const layer = perm.slice(0,nx*ny), lo = Math.min(...layer), hi = Math.max(...layer);
    const cells = layer.map((k,i) => {
      const x=i%nx, y=ny-1-Math.floor(i/nx);
      const t = hi === lo ? .5 : Math.log(k/lo) / Math.log(hi/lo);
      return `<rect x="${x}" y="${y}" width="1" height="1" stroke="#ffffff88" stroke-width=".035" fill="hsl(${209-45*t} 55% ${34+33*t}%)"><title>I ${x+1} · J ${ny-y} · ${sig(k)} mD</title></rect>`;
    }).join('');
    within('#opmMap').innerHTML = `<div class="opmGeo"><svg role="img" aria-label="Grid index map" viewBox="0 0 ${nx} ${ny}">
      ${cells}<circle cx=".5" cy="${ny-.5}" r=".35" fill="#1e49b4" stroke="white" stroke-width=".08"/>
      <circle cx="${nx-.5}" cy=".5" r=".35" fill="#c55210" stroke="white" stroke-width=".08"/></svg>
      <div><small>Grid cells</small><strong>${nx} × ${ny} × ${nz}</strong>
      <small>Pore volume</small><strong>${sig(project('pv',pv))} ${metric?'m³':'rb'}</strong>
      <small>Permeability</small><strong>${sig(lo)} – ${sig(hi)} mD</strong>
      <span class="opmIn">Injector · (1, 1)</span><span class="opmOut">Producer · (${nx}, ${ny})</span></div></div>`;
  }
  function drawResults() {
    const box=within('#opmResults');
    if (!job) {
      box.innerHTML='<h2>Flow results</h2><p>Results appear after a successful OPM run. Each user can access their latest run in this field for one hour.</p>';
      return;
    }
    const title = `<h2>${job.engine?'Synthetic reference · OPM Flow 2024.10':'Latest Flow run'}</h2><small>Deck SHA-256 · <code>${esc(job.digest)}</code></small>`;
    if (job.state!=='done') {
      const info=job.state==='failed' ? 'Flow did not finish. Review the deck and worker logs.' :
        job.state==='running' ? 'Running OPM Flow…' : 'Waiting for the OPM worker…';
      box.innerHTML=title+`<p>${info}</p>`;
      return;
    }
    const data=job.result, last=data.at(-1), v=K.variables, names=Object.keys(v);
    const label=(k)=>v[k][0]+' · '+units(v[k]);
    const values=(r,k)=>project(k,r[k]);
    box.innerHTML=title+`<p>${job.engine?'Saved output from the unedited synthetic case. These values do not change when you edit the controls.':'Outputs belong to this run. Edited controls apply to the next run.'}</p>
      <div class="opmStats">${['FPR','FOPT','FWPT','FWIT'].map(k=>`<div><small>${v[k][0]}</small><strong>${sig(values(last,k))} ${units(v[k])}</strong></div>`).join('')}</div>
      <div class="opmBar">
        ${select('opmSeries','Result vector',names.map(k=>[k,label(k)]),variable)}
        ${select('opmPlot','Plot type',[['line','Line'],['area','Area'],['bar','Bar'],['scatter','Scatter']],chartType)}
        <button id="opmCSV">Results CSV</button>
      </div>
      ${observed[variable]?'<div><span class="opmKey">Simulated</span><span class="opmKey">Observed</span></div>':''}
      <div class="chart" id="opmPlot"></div>
      <details class="opmMatch"><summary>Compare observations</summary>
        <p>Paste two columns without headers, sorted by increasing elapsed day. Use the current vector and units. Observations stay in this tab.</p>
        <label>${label(variable)}<textarea id="opmHistory" rows="3"></textarea></label>
        <div class="line wrap"><button id="opmCompare">Compare</button><button id="opmClear">Clear observations</button>
        <output id="opmError"></output></div>
      </details>
      <details><summary>Report values</summary>${table(['Time · d',...names.map(label)],
        data.map(r=>`<tr><td>${sig(r.TIME)}</td>${names.map(k=>`<td>${sig(values(r,k))}</td>`).join('')}</tr>`).join(''))}</details>`;
    const graph=within('#opmPlot');
    const history=within('#opmHistory');
    const comparison=observed[variable];
    if (comparison) {
      history.closest('details').open=true;
      history.value=comparison.points.map(([t,y])=>t+','+Number(project(variable,y).toPrecision(12))).join('\n');
      within('#opmError').textContent='MAE · '+sig(project(variable,comparison.mae))+' '+units(v[variable]);
    }
    const series=[{label:v[variable][0],color:'#027d71',unit:units(v[variable]),
      points:data.map(r=>[r.TIME,values(r,variable)])}];
    if (comparison) series.push({label:'Observed',color:'#c55210',unit:units(v[variable]),
      points:comparison.points.map(([x,y])=>[x,project(variable,y)])});
    graph.redraw=()=>chart(graph,series,{type:chartType,zero:false,xLabel:'Elapsed days',yLabel:label(variable)});
    graph.redraw();
    within('#opmCompare').onclick=guard(()=>{
      observed[variable]=K.match(data,history.value,variable,metric);
      report(null);
      drawResults();
    });
    within('#opmClear').onclick=()=>{delete observed[variable]; report(null); drawResults();};
    within('[name=opmSeries]').onchange=(e)=>{variable=e.target.value;drawResults();};
    within('[name=opmPlot]').onchange=(e)=>{chartType=e.target.value;graph.redraw();};
    within('#opmCSV').onclick=()=>{
      const rows=data.map(r=>Object.fromEntries([['TIME (d)',r.TIME],...names.map(k=>[k+' ('+units(v[k])+')',values(r,k)])]));
      csv('opm-'+job.digest.slice(0,12),rows,Object.keys(rows[0]));
    };
  }
  function report(e) {
    const box=within('#issue');
    box.textContent=e?.message||'';
    box.hidden=!e;
  }
  // Poll only the active user's job and stop on navigation. A finished run
  // stays separate from the editable current case and carries its deck digest.
  function watch() {
    clearTimeout(timer);
    if (!pending()) return;
    const id=job.id;
    timer=setTimeout(async()=>{
      if (!active() || job?.id!==id) return;
      try {
        const answer=await request('status',{id});
        if (!active() || job?.id!==id) return;
        const changed=job.state!==answer.job.state;
        job=answer.job;
        online=answer.online;
        health();
        if (changed) drawResults();
        watch();
      } catch (e) {
        if (active()) {
          report(e);
          job=null;
          health();
          drawResults();
        }
      }
    },2500);
  }
  async function launch(task) {
    if (busy || !within('#opmForm').reportValidity()) return;
    busy=true;
    health();
    report(null);
    try {
      const response=await request(task,{model:{...mesh,...controls}});
      if (!active()) return;
      if (task==='run') {
        for (const key of Object.keys(observed)) delete observed[key];
        job=response.job;
        drawResults();
        watch();
      } else {
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([response.deck],{type:'text/plain'}));
        link.download=task==='grid'?'OILPIX.GRDECL':'OILPIX.DATA';
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),3000);
      }
    } catch (e) {
      if (active()) report(e);
    } finally {
      busy=false;
      if (active()) health();
    }
  }
  within('#opmDeck').onclick=()=>launch('deck');
  within('#opmGrid').onclick=()=>launch('grid');
  within('#opmRun').onclick=()=>launch('run');
  const source=within('#opmSource');
  source.onchange=async()=>{
    const next=source.value;
    report(null);
    busy=true;
    health();
    try {
      const saved=next ? await window.ProjectStore.load(+next) : null;
      if (!active()) return;
      if (next && saved.kind!=='geomodel') throw Error('Open a saved geomodel.');
      mesh=next ? K.project(saved.data) : K.synthetic();
      selection=next;
      drawMap();
    } catch (e) {
      if (active()) { source.value=selection; report(e); }
    } finally {
      busy=false;
      if (active()) health();
    }
  };
  const stop=new AbortController();
  window.addEventListener('sf-before-render',()=>{ clearTimeout(timer); stop.abort(); generation++; },{once:true,signal:stop.signal});
  const picker=within('[name=opmUnits]');
  picker.onchange=()=>window.sfUnits.setMetric(picker.value==='metric');
  window.addEventListener('sf-units',()=>{
    if (!active()) return;
    metric=!!window.sfUnits.metric;
    picker.value=metric?'metric':'field';
    drawForm();
    drawMap();
    drawResults();
  },{signal:stop.signal});
  drawForm();
  drawMap();
  drawResults();
  health();
  const ticket=generation;
  try {
    const info=fieldID ? await request('info') : {job:null,online:false,writer:false};
    if (!info.job) {
      const response=await fetch('samples/opm-waterflood.json');
      if (response.ok) info.job=await response.json();
    }
    if (!active() || ticket!==generation) return;
    ({job,online,writer}=info);
    health();
    drawResults();
    watch();
    if (!fieldID) return;
    const list=await window.ProjectStore.list('geomodel');
    if (!active()) return;
    for (const item of list) {
      const option=new Option(item.name+' · v'+item.version,item.id);
      option.translate=false;
      source.add(option);
    }
  } catch (e) { if (active()) report(e); }
};
