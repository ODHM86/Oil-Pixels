'use strict';

/* A section's Modules button opens a dialog over the current page, preserving unsaved
 * inputs. Only a manifest travels to the API. No package is loaded as JavaScript. */
(() => {
  const call = (op, fields = {}) => api('modules', { op, ...fields });
  const samplePath = (m) => 'samples/' + encodeURIComponent(m.id) + '.opmodule.json';
  const action = (id, label, index = '', cls = '') =>
    `<button type="button" class="${cls}" data-sm="${id}" data-index="${index}">${esc(label)}</button>`;
  function download(m, source) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([source], { type: 'application/json' }));
    a.download = m.id + '-' + m.version + '.opmodule.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  const stepVersion = (version) => {
    const [major, minor, patch] = version.split('.').map(Number);
    return [major, minor, patch + 1].join('.');
  };
  // Display conversions share the engineering unit definitions. A script always uses
  // unrounded native values, even if the operator switches presets more than once.
  const converter = (metric) => EngineeringUnits.build(EngineeringUnits.preset(metric));
  function renderResults(results, metric) {
    const convert = converter(metric);
    return results.map((r) => {
      const c = convert(r.unit);
      return `<div><small>${esc(r.label)}</small><strong>${esc(sig(c.show(r.value)))} ${esc(c.unit)}</strong></div>`;
    }).join('');
  }

  async function openModules() {
    if (!user || panel.open) return;
    const canInstall = Boolean(user.installer) && !user.guest;
    const context = page;
    const label = title(context) || 'Workspace';
    const sectionName = (name) => name === '*' ? 'All sections' : title(name) || name;
    let catalog, allSections = false, metric = !!window.sfUnits?.metric;
    let current, preview, selectedFile, expected = '', draft = '', dirty = false, results, request = 0;
    const host = document.createElement('div');
    host.className = 'sf-modules';
    panel.setAttribute('aria-label', (window.opText || String)('Modules') + ' · ' + (window.opText || String)(label));
    panel.replaceChildren(host);
    panel.showModal();
    const find = (selector) => $(selector, host);
    function closeGuard(e) {
      if (dirty && !confirm((window.opText || String)('Discard your module draft? Export a copy first to keep it.'))) e.preventDefault();
    }
    panel.addEventListener('cancel', closeGuard);
    panel.addEventListener('close', () => {
      panel.removeEventListener('cancel', closeGuard);
      panel.removeAttribute('aria-label');
    }, { once: true });
    const alert = (err) => {
      if (!host.isConnected) return;
      const issue = find('[role=alert]');
      if (!issue) return;
      issue.textContent = err.message || 'Unable to complete this request.';
      issue.hidden = false;
      issue.scrollIntoView({ block: 'nearest' });
    };
    function paint(html, active = '') {
      if (!host.isConnected) return;
      host.innerHTML = `<div class="line between"><div><small>${esc(label)}</small><h2>Modules</h2></div>
        ${action('close','Close')}</div>
        <div class="sm-tabs" ${catalog ? '' : 'hidden'}>${[['library','My modules'],['catalog','Downloads'],
          ...(canInstall ? [['import','Install or update'],['author','Own modules development']] : [])]
          .map(([key, name]) => action(key,name,'',key === active ? 'sm-current' : '')).join('')}</div>
        <p role="alert" class="warning" hidden></p>${html}`;
      panel.scrollTop = 0;
      find('.sm-current')?.focus({preventScroll:true});
    }

    function list(isCatalog = false) {
      const items = isCatalog ? catalog.samples : catalog.installed;
      const visible = items.map((m, i) => ({m,i})).filter(({m}) =>
        allSections || m.sections.includes('*') || m.sections.includes(context));
      const rows = visible.map(({m, i}) => {
        const installed = catalog.installed.find((other) => m.id === other.id);
        return `<section class="sm-item"><div><h3${m.author === 'Oil Pixels' ? '' : ' translate="no"'}>${esc(m.name)} <small>v${esc(m.version)}</small></h3>
          <small><span translate="no">${esc(m.author)}</span> / ${m.sections.map(key=>`<span>${esc(sectionName(key))}</span>`).join(', ')}</small>
          <p>${esc(m.description)}</p></div>
          <div class="sm-actions">
            ${action(isCatalog ? 'demo' : 'run',isCatalog ? 'Try example' : 'Run',i,'primary')}
            ${isCatalog ? `<a class="button" href="${samplePath(m)}" download>Download</a>
              ${canInstall && (!installed || installed.version !== m.version) ? action('reviewSample', installed ? 'Check update' : 'Install',i) : ''}` :
            canInstall ? action('edit','Edit script',i) + action('export','Export',i) + action('update','Update',i) + action('remove','Remove',i,'sm-danger') : ''}
          </div></section>`;
      }).join('');
      const vendors = isCatalog && canInstall ? catalog.offers.map((v,i) =>
        `<section class="sm-item"><div><h3 translate="no">${esc(v.name)}</h3><p>${esc(new URL(v.url).hostname)}</p></div><div class="sm-actions">
          <a class="button" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Visit publisher</a>
          ${action('vendor','Check downloaded file',i)}</div></section>`).join('') : '';
      paint(`<div class="sm-filter"><h3>${isCatalog ? 'Example calculators' : 'Installed calculators'}</h3>
          ${action('filter',allSections ? 'Show this section only' : 'Show all sections')}</div>
        ${rows || `<div class="sm-empty">No calculators installed for this selection. ${action('catalog','Browse downloads')}</div>`}
        ${isCatalog ? `<p>These examples run without installation. Select Download to save a reusable package.</p>
          ${canInstall ? `<h3>Purchased modules</h3><p>Complete purchases with the publisher, then check their package before installation.</p>
            ${vendors || action('import','Open a purchased file')}` : ''}` : ''}
        ${!canInstall ? '<p>Only the original installer can add, export or change workspace modules.</p>' : ''}`,
        isCatalog ? 'catalog' : 'library');
      host.dataset.view = isCatalog ? 'catalog' : 'library';
    }
    async function refresh() {
      catalog = await call('list');
      list();
    }
    const units = () => `<div class="sm-units"><label>Display units <select data-sm-units>
      ${opts([['field','Field'],['metric','Metric']], metric ? 'metric' : 'field')}</select></label></div>`;
    function runner(m, sample) {
      current = {m, sample};
      results = null;
      const convert = converter(metric);
      paint(`<div class="sm-filter"><h3${m.author === 'Oil Pixels' ? '' : ' translate="no"'}>${esc(m.name)} <small>v${esc(m.version)}</small></h3>${units()}</div>
        <p>${esc(m.description)}</p><form class="sm-run">
        <div class="sm-fields">${m.inputs.map((f) => {
          const c = convert(f.unit);
          return `<label>${esc(f.label)} <span>${esc(c.unit)}</span>
            <input type="number" required step="any" data-value="${esc(f.key)}" name="v_${esc(f.key)}"></label>`;
        }).join('')}</div>
        <div class="sm-actions"><button type="submit" class="primary">Calculate</button>
        ${action('reset','Reset')}${action(sample ? 'catalog' : 'library','Back')}</div></form>
        <div class="sm-results" aria-live="polite"></div>
        <p>Check the assumptions and results against independent data before making a field decision.</p>`);
      showInputs(Object.fromEntries(m.inputs.map((f) => [f.key,f.default])));
    }
    function showInputs(values) {
      const convert = converter(metric);
      current.m.inputs.forEach((f) => {
        const c = convert(f.unit), el = find(`[data-value="${f.key}"]`);
        el.previousElementSibling.textContent = c.unit;
        el.min = +c.show(f.min).toPrecision(13);
        el.max = +c.show(f.max).toPrecision(13);
        el.dataset.base = values[f.key];
        el.value = values[f.key] === '' ? '' : +c.show(+values[f.key]).toPrecision(13);
        el.dataset.shown = el.value;
      });
    }
    function readInputs() {
      const convert = converter(metric);
      return Object.fromEntries(current.m.inputs.map((f) => {
        const el = find(`[data-value="${f.key}"]`);
        let value = el.value;
        if (value !== '') value = value === el.dataset.shown ? +el.dataset.base :
          +value === +el.min ? f.min : +value === +el.max ? f.max : convert(f.unit).base(+value);
        return [f.key,value];
      }));
    }
    function importPanel(name = '', expectedSha = '', updating = '') {
      selectedFile = null;
      expected = expectedSha;
      paint(`<h3>${esc(name || 'Review a module package')}</h3>
        <p>Choose a .opmodule.json file (up to 24 KiB). Only calculator formulas can run. Check the publisher’s SHA-256 if available.</p>
        <form class="sm-import">
        <label>Package file<input type="file" required accept=".json,application/json"></label>
        <label>Publisher SHA-256 ${expectedSha ? '(required)' : '(optional)'}
          <input name="checksum" type="text" maxlength="64" pattern="[0-9a-fA-F]{64}" value="${esc(expectedSha)}" ${expectedSha ? 'readonly' : ''}></label>
        <div class="sm-actions"><button type="submit" class="primary">Review package</button></div></form>`,'import');
      find('.sm-import').dataset.updating = updating;
    }
    function author(source) {
      draft = source;
      paint(`<h3>Own modules development</h3><p>Use a unique ID for a new calculator. Increase the version to replace an installed one. Each output may use inputs and earlier outputs by key.</p>
        <details><summary>Formula language and units</summary>
          <p>Use +, − (type -), *, /, ^, parentheses, abs, sqrt, ln, log10, exp, min and max. Example gas rate in Mscf/d = qo * gor / 1000. The script uses field units even when results display in metric.</p>
          <p>Variable names start with a lowercase letter and use lowercase letters, digits and underscores. Specify 1–16 inputs and 1–12 outputs.</p>
          <p>Section IDs (use * for all) — ${esc(catalog.sections.join(', '))}</p>
          <p>Unit IDs — ${esc(catalog.units.join(', '))}</p></details>
        <form class="sm-author"><label>Formula package in JSON
          <textarea required rows="16" spellcheck="false" autocorrect="off" autocapitalize="off"></textarea></label>
          <div class="sm-actions"><button class="primary">Test and review</button>
          ${action('undo','Undo to last saved script')}${action('template','New template')}</div>
        </form>`,'author');
      find('textarea').value = source;
    }
    async function check(raw, checksum = '', fromEditor = false, updating = '') {
      const info = await call('preview',{source:raw,expected:checksum});
      const m = info.module;
      if (updating && updating !== m.id) throw Error('This package has a different ID. Choose an update for ' + updating + '.');
      preview = {...info,raw,expected:checksum,fromEditor};
      const submit = info.current ? 'Save update' : 'Install module';
      paint(`<div class="sm-filter"><h3${m.author === 'Oil Pixels' ? '' : ' translate="no"'}>${esc(m.name)} <small>v${esc(m.version)}</small></h3>${units()}</div>
        <p>${esc(m.description)}</p><p>${esc(m.id)} / ${esc(m.author)} / ${esc(m.sections.map(sectionName).join(', '))}</p>
        <h3>Default test results</h3><div class="sm-results">${renderResults(info.results,metric)}</div>
        <p>${checksum ? 'Publisher checksum matched.' : 'Publisher identity unverified. Only import a package you trust.'}</p>
        <div class="sm-hash">SHA-256 ${esc(info.digest)}</div>
        <details><summary>Review the script and its field units</summary><pre>${esc(raw)}</pre></details>
        ${info.current ? `<p>Installed version ${esc(info.current)}. Updates must use a higher version.</p>` : ''}
        <div class="sm-actions">${info.newer ? action('install',submit,'','primary') : ''}
          ${action('download','Export package')}${action('revise',fromEditor ? 'Back to editor' : 'Edit a copy')}
          ${action('library','Cancel')}</div>`);
    }
    let original = '';
    async function template() {
      const file = await fetch('samples/production-check.opmodule.json', {cache:'no-cache'});
      if (!file.ok) throw Error('Template unavailable. Reload the page.');
      const data = await file.json();
      data.name = 'My production check';
      data.id = 'my-production-check';
      data.author = user.name.slice(0,80);
      data.sections = catalog.sections.includes(context) ? [context] : ['*'];
      original = JSON.stringify(data,null,2);
      dirty = false;
      author(original);
    }
    async function trigger(button) {
      const id = button.dataset.sm, i = +button.dataset.index;
      const item = catalog?.installed[i], sample = catalog?.samples[i];
      if (dirty && ['catalog','library','import','template','close','undo'].includes(id) &&
          !confirm((window.opText || String)('Discard your module edits? Export a copy first to keep them.'))) return;
      if (['catalog','library','import','template','close','undo'].includes(id)) dirty = false;
      switch (id) {
        case 'close': return panel.close();
        case 'library': return list();
        case 'catalog': return list(true);
        case 'filter': allSections = !allSections; return list(host.dataset.view === 'catalog');
        case 'demo': return runner(sample,true);
        case 'run': return runner(item,false);
        case 'reset': return runner(current.m,current.sample);
        case 'import': return importPanel();
        case 'vendor': {
          const v = catalog.offers[i];
          return importPanel(v.name,v.sha256);
        }
        case 'update': return importPanel('Update '+item.name,'',item.id);
        case 'author': return dirty ? author(draft) : template();
        case 'template': return template();
        case 'undo': dirty=false; return author(original);
        case 'edit': {
          const {source} = await call('source',{id:item.id});
          original = source;
          const copy = JSON.parse(source);
          copy.version = stepVersion(copy.version);
          dirty = true;
          return author(JSON.stringify(copy,null,2));
        }
        case 'reviewSample': {
          const file = await fetch(samplePath(sample),{cache:'no-cache'});
          if (!file.ok) throw Error('Example unavailable. Reload the page.');
          return check(await file.text());
        }
        case 'export': {
          const {source} = await call('source',{id:item.id});
          return download(JSON.parse(source),source);
        }
        case 'remove': {
          const data = await call('source',{id:item.id});
          if (!confirm((window.opText || String)(`Remove ${item?.name} v${item?.version} from every section? Export a copy first to keep the script.`))) return;
          await call('remove',{id:item.id,version:item.version,digest:data.digest});
          toast('Module removed');
          return refresh();
        }
        case 'install': {
          const m = preview.module;
          if (!confirm((window.opText || String)(`Apply ${m.name} v${m.version} to this workspace? Check its formulas and default results first.`))) return;
          const {raw, expected, digest, previous} = preview;
          await call('install',{source: raw, expected, digest, previous, confirm:true});
          dirty = false;
          toast('Module saved');
          allSections = !m.sections.includes(context) && !m.sections.includes('*');
          return refresh();
        }
        case 'download': return download(preview.module,preview.raw);
        case 'revise':
          if (!preview.fromEditor) {
            const copy = {...preview.module,id:'my-'+preview.module.id.slice(0,61),author:user.name.slice(0,80),version:'1.0.0'};
            original = JSON.stringify(copy,null,2);
            dirty = true;
            return author(original);
          }
          return author(preview.raw);
      }
    }
    async function submit(form) {
      if (form.matches('.sm-author')) {
        draft = find('textarea').value;
        return check(draft,'',true);
      }
      if (form.matches('.sm-import')) {
        selectedFile = find('[type=file]').files[0];
        if (!selectedFile || selectedFile.size > 24576) throw Error('Choose a JSON file up to 24 KiB.');
        expected = form.elements.checksum.value;
        return check(await selectedFile.text(),expected,false,form.dataset.updating);
      }
      if (form.matches('.sm-run')) {
        const n = ++request;
        const {m,sample} = current;
        const data = await call('run',{id:m.id,version:m.version,sample,values:readInputs()});
        if (!form.isConnected || n !== request) return;
        results=data.results;
        find('.sm-results').innerHTML=renderResults(results,metric);
      }
    }
    let pending=false;
    async function busy(fn) {
      if (pending) return;
      pending=true;
      find('[role=alert]').hidden = true;
      host.setAttribute('aria-busy','true');
      try { await fn(); }
      catch(e){ alert(e); }
      finally { host.removeAttribute('aria-busy'); pending=false; }
    }
    host.onclick = (e) => {
      const b = e.target.closest('[data-sm]');
      if (b) busy(() => trigger(b));
    };
    host.onsubmit = (e) => { e.preventDefault(); busy(() => submit(e.target)); };
    host.oninput = (e) => {
      if (e.target.matches('textarea')) {
        draft = e.target.value;
        dirty = draft !== original;
      }
      if (e.target.matches('[data-value]')) {
        ++request;
        results=null;
        find('.sm-results').replaceChildren();
      }
    };
    host.onchange = (e) => {
      if (!e.target.matches('[data-sm-units]')) return;
      const running = !!find('.sm-run');
      const previous = running ? readInputs() : null;
      metric = e.target.value === 'metric';
      if (running) showInputs(previous);
      find('.sm-results').innerHTML = renderResults((running ? results : preview.results)||[],metric);
    };
    paint('<p>Loading modules…</p>');
    try { await refresh(); }
    catch(e) {
      paint('<p>Could not open the catalog. Close this window and try again.</p>');
      alert(e);
    }
  }
  document.addEventListener('click', guard(async(e) => {
    if (e.target.closest('[data-act="modules"]')) await openModules();
  }));
})();
