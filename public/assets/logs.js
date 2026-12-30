'use strict';

// A curve's mnemonic and unit belong to the measurement. Its main log type
// selects presentation defaults only. Keep these identifiers in sync with LOG_TYPES.
const LogPlots = (() => {
  const type = (label, names, color, ranges = {}, log = false) =>
    ({ label, names: names.split(' '), color, ranges, log });
  const ohms = { ohm: [0.2, 2000] }, fraction = { frac: [0, 1], percent: [0, 100] };
  const porosity = { frac: [0.45, -0.15], percent: [45, -15] };
  const hole = { in: [6, 16], cm: [15, 40], mm: [150, 400] };
  const types = {
    gr: type('Gamma ray', 'GR GRC CGR SGR GRD GRR GAM GAMMA GAMMARAY GRZONE GRCOR', '#007a4e', { api: [0, 150] }),
    k: type('Potassium', 'K POTA POTASSIUM KTH KLOG', '#a64f0f', { percent: [0, 5] }),
    u: type('Uranium', 'U URAN URANIUM', '#0067a8', { ppm: [0, 10] }),
    th: type('Thorium', 'TH THOR THORIUM', '#8841af', { ppm: [0, 25] }),
    sp: type('Spontaneous potential', 'SP SSP PSP SPONTANEOUSPOTENTIAL', '#215cac', { mv: [-100, 50] }),
    caliper: type('Caliper', 'CAL CALI CALIPER HCAL DCAL1 CALS C1 C2', '#974088', hole),
    bit: type('Bit size', 'BS BIT BITSIZE BITDIA', '#344258', hole),
    deep: type('Deep resistivity', 'RT RD RDEP RDEEP RESD RESDEEP ILD LLD AT90 AIT90 HDRS DRES RES RESISTIVITY', '#b43428', ohms, true),
    medium: type('Medium resistivity', 'RMED RMEDIUM RESM ILM LLM AT60 AT30 AIT60 AIT30', '#26704e', ohms, true),
    shallow: type('Shallow resistivity', 'RS RSHAL RSHALLOW RLLS RESS LLS SFL SFLU SFLA AT20 AT10 AIT20 AIT10', '#215cac', ohms, true),
    flushed: type('Flushed zone resistivity', 'RXO MSFL MLL RXOZ', '#8741ad', ohms, true),
    conductivity: type('Conductivity', 'COND CONDUCTIVITY CILD CILM', '#005e7e'),
    density: type('Bulk density', 'RHOB RHOZ DEN DENS ZDEN RHO BULKDENSITY', '#b43428',
      { gcc: [1.95, 2.95], kgm3: [1950, 2950] }),
    correction: type('Density correction', 'DRHO DENC RHOCORR', '#905121',
      { gcc: [-0.25, 0.25], kgm3: [-250, 250] }),
    pef: type('Photoelectric factor', 'PEF PE PEFZ PEFL', '#7333aa', { pe: [0, 10] }),
    neutron: type('Neutron porosity', 'NPHI NPHIL NPOR TNPH CNL NPH NEUT NEUTRON NEUTRONPOROSITY', '#215cac', porosity),
    dphi: type('Density porosity', 'DPHI PHID DPHZ DPHI_LS', '#b43428', porosity),
    phit: type('Total porosity', 'PHI PHIT POR TPHI PHITOTAL POROSITY', '#0a684d', porosity),
    phie: type('Effective porosity', 'PHIE EPHI PHIEFF POR_E', '#7c4296', porosity),
    sonic: type('Compressional sonic', 'DT DTC DTCO AC SONIC DT4P DTP', '#104db7',
      { usft: [140, 40], usm: [460, 130] }),
    shear: type('Shear sonic', 'DTS DTSM DTSH DT4S', '#973291', { usft: [280, 80], usm: [920, 260] }),
    sw: type('Water saturation', 'SW SWT SWE SWIR SWH WATER_SATURATION', '#1663b1', fraction),
    vsh: type('Shale volume', 'VSH VSHL VSHGR VSHALE VCL VCLAY', '#8f512b', fraction),
    perm: type('Permeability', 'PERM PERMX KLOGH KHORIZ PERMEABILITY', '#a73e1b', { md: [0.01, 1000] }, true),
    temperature: type('Temperature', 'TEMP TEMPERATURE TEMP_F TEMP_C BHT', '#b43428'),
    pressure: type('Pressure', 'PRES PRESSURE BHP FPRES', '#056669'),
    other: type('Other curve', '', '#146f81'),
  };
  const compact = value => value.toUpperCase().replace(/[ _.\-]/g, '');
  const aliases = new Map(Object.entries(types).flatMap(([id, t]) => t.names.filter(Boolean).map(n => [compact(n), id])));
  const infer = code => aliases.get(compact(code)) || 'other';
  const choices = code => [['', 'Auto · ' + types[infer(code)].label],
      ...Object.entries(types).map(([key, t]) => [key, t.label])];
  const units = {
    api:'api', gapi:'api', mv:'mv', in:'in', inch:'in', inches:'in', '"':'in', cm:'cm', mm:'mm',
    'ohmm':'ohm', 'ωm':'ohm', 'ohmsm':'ohm', 'ohmmeter':'ohm',
    'g/cm3':'gcc', 'g/cc':'gcc', 'g/c3':'gcc', 'gcm3':'gcc', 'gm/cc':'gcc', 'kg/m3':'kgm3', kgm3:'kgm3',
    'v/v':'frac', '1':'frac', frac:'frac', fraction:'frac', decimal:'frac', 'm3/m3':'frac',
    '%':'percent', pct:'percent', percent:'percent', pu:'percent', ppm:'ppm', md:'md',
    'us/ft':'usft', 'us/f':'usft', 'us/m':'usm', 'usec/ft':'usft', 'usec/m':'usm', 'b/e':'pe', 'barns/e':'pe',
  };
  function unitKey(unit) {
    const name = unit.normalize('NFKD').toLowerCase().replace(/[μµ]/g, 'u').replace(/[·.\s*-]/g, '');
    return units[name] || '';
  }
  // Defaults expand to include all plottable data in the selected block.
  // Manual endpoints override this behavior, including reversed coordinates.
  function defaults(code, kind, unit) {
    const spec = types[kind], range = spec.ranges[unitKey(unit)];
    return { code, kind, unit, scale: range && spec.log ? 'log' : 'linear', range,
      mismatch: !range && Object.keys(spec.ranges).length > 0, left: null, right: null };
  }
  function curves(log) {
    return Object.entries(log.units).map(([code, unit]) => defaults(code, log.types?.[code] || infer(code), unit));
  }
  const resistivity = ['deep', 'medium', 'shallow', 'flushed'];
  const presets = {
    all: ['All curves'],
    triple: ['Triple combo', ['gr','caliper','bit','sp'], resistivity, ['density','neutron','pef','dphi']],
    resistivity: ['Resistivity', resistivity, ['conductivity']],
    porosity: ['Porosity', ['density','neutron','dphi'], ['phit','phie'], ['sonic','shear']],
    saturation: ['Petrophysics', ['gr','vsh'], ['phit','phie'], ['sw'], ['perm']],
    single: ['Single curve'],
  };
  function preset(list, id, code) {
    if (id === 'single') return [{ ...(list.find(c=>c.code===code) || list[0]), track: 1 }];
    if (id === 'all') return list.map((c,i) => ({ ...c, track:i+1 }));
    let track = 0;
    return presets[id].slice(1).flatMap(group =>
      group.flatMap(kind=>list.filter(c=>c.kind===kind)).map((c,i) => {
        if (i % 4 === 0) track++;
        return { ...c, track };
      }));
  }
  // Validate data read back from local storage before using it for a plot.
  function valid(c) {
    const bounds = (c.left==null && c.right==null) ||
      ([c.left,c.right].every(v=>Number.isFinite(v) && Math.abs(v)<=1e30 && (!v || Math.abs(v)>=1e-30) &&
        (c.scale!=='log' || v>0)) && c.left!==c.right && (c.scale!=='log' || Math.log10(c.left)!==Math.log10(c.right)));
    return bounds && ['linear','log'].includes(c.scale) &&
      Number.isInteger(c.track) && c.track>=1 && c.track<=100;
  }
  function save(name, selected) {
    name = name.trim();
    if (!name || name.length > 60) throw Error('Enter a template name of up to 60 characters.');
    // No depth samples, log names, wells, credentials or database identifiers.
    return { name, axes: selected.map(({code,kind,unit,scale,track,left,right}) =>
      ({code,kind,unit,scale,track,left,right})) };
  }
  function library(key) {
    try {
      const records = JSON.parse(localStorage.getItem(key) || '[]');
      return records.slice(0,50).filter(t => t && typeof t.name==='string' && t.name.length<=60 &&
        Array.isArray(t.axes) && t.axes.length>0 && t.axes.length<=100 &&
        t.axes.every(c => c && Object.hasOwn(types,c.kind) && typeof c.code==='string' &&
          typeof c.unit==='string' && valid(c)));
    } catch { return []; }
  }
  // First reserve exact matches, then fill vacant slots by main log type,
  // consuming each code once. Never use numeric bounds on a different unit.
  function restore(axes, list) {
    const unused = new Set(list);
    const take = predicate => {
      const item = list.find(c => unused.has(c) && predicate(c));
      if (item) unused.delete(item);
      return item;
    };
    const exact = axes.map(a=>take(c=>c.kind===a.kind && c.code===a.code));
    let missing=0, reset=0;
    const selected = axes.flatMap((a,i)=>{
      const c = exact[i] || (a.kind!=='other' && take(v=>v.kind===a.kind));
      if (!c) { missing++; return []; }
      const out = {...c, track:a.track};
      if (a.unit===c.unit) Object.assign(out,{scale:a.scale,left:a.left,right:a.right});
      else reset++;
      return [out];
    });
    return { selected, missing, reset };
  }
  function axis(c, rows) {
    const log = c.scale==='log';
    const values = rows.map(r=>r.values[c.code]).filter(Number.isFinite);
    const data = values.filter(v=>!log || v>0);
    let left=c.left, right=c.right;
    if (left==null) {
      const range = c.range && (!log || Math.min(...c.range)>0) ? c.range : [];
      const lows=[...range,...data];
      if (!lows.length) lows.push(log ? 1 : 0, log ? 10 : 1);
      left = Math.min(...lows);
      right = Math.max(...lows);
      if (left===right || (log && Math.log10(left)===Math.log10(right))) {
        const pad=Math.abs(left)*0.1 || 1;
        left=log ? left/10 || left : left-pad;
        right=log ? right*10 : right+pad;
      }
      if (range[0]>range[1]) [left,right]=[right,left];
    }
    const f = log ? Math.log10 : v=>v;
    const at = v => Number.isFinite(v) && (!log || v>0) ? (f(v)-f(left))/(f(right)-f(left)) : null;
    return { ...c, left, right, at, dropped:values.length-data.length,
      outside:data.filter(v=>at(v)<0 || at(v)>1).length, readings:data.length };
  }
  return { types, choices, infer, defaults, curves, presets, preset, axis, save, library, valid, restore };
})();

// Every track shares the same measured-depth transform. Missing readings
// and nonpositive log values break the path. The SVG viewport clips fixed
// ranges without changing, clamping or filling any measurement.
function logChart(rows, selected, factor, depthUnit, page) {
  const groups = new Map();
  for (const c of selected) {
    if (!groups.has(c.track)) groups.set(c.track, []);
    groups.get(c.track).push(c);
  }
  const tracks=[...groups].sort(([a],[b])=>a-b);
  if (!tracks.length) return empty('No matching curves. Select All curves or edit the template.');
  const visible=tracks.slice(page*6,page*6+6);
  const first=rows[0].depth, last=rows.at(-1).depth;
  const y=d=>last===first ? 200 : (d-first)*400/(last-first);
  const depth=Array.from({length:11},(_,i)=>first===last && i!==5 ? '' :
    `<span style="top:${i*10}%">${fmt((first+i*(last-first)/10)*factor,4)}</span>`).join('');
  const axisLabel=v=>Math.abs(v)>=1e5 || (v && Math.abs(v)<0.001) ? v.toExponential(2) : sig(v);
  const column = ([n, entries]) => {
    // Align like-for-like automatic scales within one overlay. A fixed
    // user scale or a different source unit must keep its own endpoints.
    const autos=entries.map(c=>LogPlots.axis(c,rows));
    const axes=entries.map((c,i)=>{
      if (c.left!=null || !c.range) return autos[i];
      const peers=autos.filter((v,j)=>entries[j].left==null && v.scale===c.scale &&
        v.unit===c.unit && v.range?.[0]===c.range[0] && v.range?.[1]===c.range[1]);
      if (peers.length<2) return autos[i];
      const values=peers.flatMap(v=>[v.left,v.right]);
      const [left,right]=c.range[0]<c.range[1] ? [Math.min(...values),Math.max(...values)] :
        [Math.max(...values),Math.min(...values)];
      return LogPlots.axis({...c,left,right},rows);
    });
    let legend='', curves='', grid='', used=new Set();
    const f=axes[0];
    if (axes.every(c=>c.scale==='log' && c.left===f.left && c.right===f.right)) {
      const low=Math.floor(Math.log10(Math.min(f.left,f.right)));
      const high=Math.ceil(Math.log10(Math.max(f.left,f.right)));
      for (let p=low; p<=high; p++) for (let i=1; i<=(high-low>8 ? 1 : 9); i++) {
        const x=f.at(i*10**p);
        if (x>0 && x<1) grid+=`<path d="M${(x*240).toFixed(3)} 0v400" stroke="${i===1?'#b0c1ce':'#e6edf1'}"/>`;
      }
    } else {
      for (let i=1;i<10;i++) grid+=`<path d="M${24*i} 0v400" stroke="#e5edf2"/>`;
    }
    for (const a of axes) {
      const spec=LogPlots.types[a.kind];
      const color=[spec.color,'#215cac','#007a4e','#8835a4','#a33b26'].find(c=>!used.has(c)) || spec.color;
      used.add(color);
      legend+=`<div class="log-key" style="color:${color}">
        <span translate="no">${axisLabel(a.left)}</span>
        <b translate="no">${esc(a.code)} (${esc(a.unit)})</b>
        <span translate="no">${axisLabel(a.right)}</span>
        <small><span>${spec.label}</span> · <span>${a.scale==='log'?'Log₁₀':'Linear'}</span></small>
        ${!a.readings ? '<small>No plottable readings</small>' : ''}
        ${a.dropped ? `<small>Nonpositive values omitted · ${fmt(a.dropped)}</small>` : ''}
        ${a.outside ? `<small>Outside plot range · ${fmt(a.outside)}</small>` : ''}
        ${a.mismatch && a.left!=null && entries.find(c=>c.code===a.code).left==null ?
          '<small>Unfamiliar unit · Data range</small>':''}</div>`;
      let path='', dots='', connected=false;
      rows.forEach((r,i)=>{
        const v=r.values[a.code], x=a.at(v);
        if (x==null) { connected=false; return; }
        const px=(240*x).toFixed(3), py=y(r.depth).toFixed(3);
        path+=(connected?'L':'M')+px+' '+py;
        if (a.readings<=80 || (!connected && a.at(rows[i+1]?.values[a.code])==null)) {
          dots+=`<circle cx="${px}" cy="${py}" r="2.5" fill="${color}"><title>${esc(a.code)} · ${fmt(r.depth*factor,5)} ${depthUnit} · ${v} ${esc(a.unit)}</title></circle>`;
        }
        connected=true;
      });
      curves+=`<path d="${path}" stroke="${color}" fill="none" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${dots}`;
    }
    return `<section><div class="log-caption"><small>Track ${n}</small>${legend}</div>
      <svg viewBox="0 0 240 400" preserveAspectRatio="none" role="img" aria-label="Track ${n}" class="log-grid">
        ${grid}<g translate="no">${curves}</g></svg></section>`;
  };
  return `<div class="log-strip"><section class="log-md"><b>MD · ${depthUnit}</b><div class="log-grid">${depth}</div></section>
    ${visible.map(column).join('')}</div>` +
    (tracks.length>6 ? `<div class="line log-paging"><button data-tracks="-1" ${page?'':'disabled'}>Previous tracks</button>
    <span>${page+1} / ${Math.ceil(tracks.length/6)}</span>
    <button data-tracks="1" ${(page+1)*6>=tracks.length?'disabled':''}>Next tracks</button></div>` : '');
}

/** Write access only for shared metadata. Plot settings are reader-local,
 * scoped by application path and account. A template never contains samples.
 */
function mountLogPlots(host, log, state, rows, factor, depthUnit, redraw) {
  const model=LogPlots, list=model.curves(log);
  const key=`oilpixels.logTemplates.1:${new URL('.',location.href).pathname}:${user.guest?'guest':user.id}`;
  let saved=model.library(key), selected=[], page=0;
  const find=s=>$(s,host);
  const raw=(name,title,pairs,current)=>`<label>${title}<select name="${name}" translate="no">${opts(pairs,current)}</select></label>`;
  host.innerHTML=`<div class="cap wrap log-controls">
    <label>Plot template<select name="logTemplate"></select></label>
    ${raw('logCurve','Curve track',list.map(c=>[c.code,c.code+' ('+c.unit+')']),state.curve)}
    <div class="grow"></div><button id="forgetLog" hidden>Delete template</button>
    ${canWrite()?'<button id="logMap">Map curves</button>':''}
    <button id="logEdit">Customize tracks</button>
  </div>
  <form class="log-editor" id="logMappings" hidden></form>
  <form class="log-editor" id="logDesigner" hidden></form>
  <div id="logWarnings" role="status"></div>
  <div id="track"></div>`;
  const picker=find('[name=logTemplate]'), single=find('[name=logCurve]');
  const editor=find('#logDesigner'), mappings=find('#logMappings'), track=find('#track');
  const custom=()=>saved.find(t=>'saved:'+t.name===picker.value);
  function menu(value) {
    picker.innerHTML=opts(Object.entries(model.presets).map(([k,[label]])=>[k,label]),value) +
      opts(saved.map(t=>['saved:'+t.name,t.name]),value,true);
    if (!picker.value) picker.value='all';
  }
  function draw() {
    track.innerHTML=logChart(rows,selected,factor,depthUnit,page);
    for (const b of $$('[data-tracks]',track)) b.onclick=()=>{page+=+b.dataset.tracks;draw();};
  }
  function show(scratch) {
    state.plot=picker.value;
    state.curve=single.value;
    state.scratch=scratch;
    single.parentElement.hidden=picker.value!=='single' || !!scratch;
    find('#forgetLog').hidden=!custom();
    const axes=scratch || custom()?.axes;
    const restored=axes ? model.restore(axes,list) : null;
    selected=restored?.selected || model.preset(list,picker.value,single.value);
    find('#logWarnings').innerHTML=[
      scratch ? '<small>Unsaved template</small>':'',
      restored?.missing ? `<small>Missing curves · ${restored.missing}</small>`:'',
      restored?.reset ? `<small>Different units · Scale reset · ${restored.reset}</small>`:'',
    ].join('');
    page=0;
    editor.hidden=true;
    draw();
  }
  menu(state.plot);
  show(state.scratch);
  picker.onchange=single.onchange=()=>show();
  const store=items=>{
    if (items.length>50) throw Error('Delete a template before saving more than 50.');
    try { localStorage.setItem(key,JSON.stringify(items)); }
    catch { throw Error('Unable to save templates in this browser.'); }
    saved=items;
  };
  find('#forgetLog').onclick=guard(()=>{
    const current=custom();
    if (!current || !confirm(opText('Delete this template from this browser?'))) return;
    store(saved.filter(t=>t!==current));
    menu('all');
    show();
  });

  if (canWrite()) {
    find('#logMap').onclick=()=>{
      if (!mappings.hidden) { mappings.hidden=true; return; }
      editor.hidden=true;
      mappings.innerHTML=`<p>Main log mappings apply to this log set for all users. Auto uses the curve code. Measurements and units stay unchanged.</p>
        <div class="log-maps">${list.map(c=>`<label><b translate="no">${esc(c.code)} (${esc(c.unit)})</b>
        <select data-code="${esc(c.code)}">${opts(model.choices(c.code),log.types?.[c.code] || '')}</select></label>`).join('')}</div>
        <div class="line"><button class="primary">Apply mappings</button>
        <button type="button">Cancel</button></div>`;
      $('button[type=button]',mappings).onclick=()=>mappings.hidden=true;
      mappings.hidden=false;
    };
    mappings.onsubmit=guard(async e=>{
      e.preventDefault();
      const types=Object.fromEntries($$('select',mappings).filter(s=>s.value).map(s=>[s.dataset.code,s.value]));
      mappings.inert=true;
      try {
        await api('mapLogTypes',{field:state.field,well_id:state.well_id,log_name:log.log_name,version:log.version,types});
        if (!host.isConnected) return;
        state.scratch=null;
        state.plot='all';
        toast('Main log mappings saved.');
        await redraw();
      } finally { mappings.inert=false; }
    });
  }
  find('#logEdit').onclick=()=>{
    if (!editor.hidden) { editor.hidden=true; return; }
    mappings.hidden=true;
    editor.innerHTML=`<p>Assign the same track number to overlay up to four curves. Clear both limits for automatic bounds. Set the left limit higher to reverse an axis.</p>
      <div class="log-options">${list.map(c=>{
        const use=selected.find(v=>v.code===c.code), a=use || c;
        return `<div class="log-option" data-code="${esc(c.code)}">
          <label class="check"><input type="checkbox" ${use?'checked':''}>
          <span><b translate="no">${esc(c.code)} (${esc(c.unit)})</b><small>${model.types[c.kind].label}</small></span></label>
          ${number('track','Track',use?.track ?? 1,'min="1" max="100"')}
          ${select('scale','Scale',[['linear','Linear'],['log','Log₁₀']],a.scale)}
          ${number('left','Left',a.left??'','placeholder="Auto"')}
          ${number('right','Right',a.right??'','placeholder="Auto"')}</div>`;
      }).join('')}</div>
      <div class="line wrap"><label>Template name<input name="name" maxlength="60" value="${esc(custom()?.name || '')}"></label>
      <button type="submit" value="save" class="primary">Save template</button>
      <button type="submit" value="preview">Preview tracks</button>
      <button type="button">Cancel</button><small>Templates stay in this browser.</small></div>
      <p class="warning" role="alert"></p>`;
    $('button[type=button]',editor).onclick=()=>editor.hidden=true;
    editor.hidden=false;
  };
  editor.onsubmit=e=>{
    e.preventDefault();
    try {
      const sizes={}, draft=[];
      for (const el of $$('.log-option',editor)) {
        if (!$('input[type=checkbox]',el).checked) continue;
        const value=name=>$('[name='+name+']',el).value;
        const bound=name=>value(name)===''?null:+value(name);
        const c={...list.find(c=>c.code===el.dataset.code), track:+value('track'),
          scale:value('scale'),left:bound('left'),right:bound('right')};
        if (!model.valid(c)) throw Error('Use integer tracks from 1 to 100 and two different limits or two blanks. Log scales require positive limits.');
        sizes[c.track]=(sizes[c.track] || 0)+1;
        if (sizes[c.track]>4) throw Error('Use up to four curves per track.');
        draft.push(c);
      }
      if (!draft.length) throw Error('Select at least one curve.');
      if (e.submitter?.value!=='save') return show(draft);
      const t=model.save($('[name=name]',editor).value,draft);
      if (saved.some(v=>v.name===t.name) && !confirm(opText('Replace the saved template with this name?'))) return;
      store([...saved.filter(v=>v.name!==t.name),t]);
      menu('saved:'+t.name);
      show();
      toast('Plot template saved in this browser.');
    } catch (err) { $('[role=alert]',editor).textContent=err.message; }
  };
}
