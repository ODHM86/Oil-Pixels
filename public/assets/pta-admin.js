'use strict';
// The model pack is declarative. Only the server approves exact known bytes.
// Keep reviewed file text in memory until install, cancel or navigation.
function mountPtaAdmin(host, state) {
  const { t } = Study;
  let review = null, removing = false, busy = false, issue = '';
  const call = (op, args) => api('ptaAddon', { op, ...args });
  const title = () => t('Automated PTA|PTA automatizado');
  const err = {
    'Use the original Automated PTA package for this release.': 'Usa el paquete original de PTA automatizado para esta versión.',
    'The module changed. Reopen Administration and review it again.': 'El módulo cambió. Abre Administración y vuelve a revisarlo.',
    'Another installation or upgrade is in progress.': 'Hay otra instalación o actualización en curso.',
    'Review the package and confirm your choice.': 'Revisa el paquete y confirma tu elección.',
  };
  function control(id, text, style = '') {
    return `<button type="button" data-pta-admin="${id}" class="${style}" ${busy ? 'disabled' : ''}>${t(text)}</button>`;
  }
  function modelName(id) {
    const item = typeof PTAModels !== 'undefined' && PTAModels.catalog.find(m=>m.id===id);
    return esc(item ? t(item.name) : id);
  }
  function paint() {
    if (!host.isConnected) return;
    const pack = review?.package;
    const models = pack?.models ?? state.models;
    const heading = state.installed ? t('Installed|Instalado') : state.recorded
      ? t('Incompatible package|Paquete incompatible')
      : pack ? t('Verified package|Paquete verificado') : t('Available|Disponible');
    const version = pack?.version ?? state.version;
    let actions;
    if (removing) {
      actions = control('remove','Confirm removal|Confirmar eliminación') + control('cancel','Cancel|Cancelar');
    } else if (state.recorded) {
      actions = (state.installed ? control('open','Open module|Abrir módulo','primary') : '') +
        control('remove-review','Remove module|Eliminar módulo');
    } else if (pack) {
      actions = control('install','Install module|Instalar módulo','primary') + control('cancel','Cancel|Cancelar');
    } else {
      actions = control('bundled','Review bundled package|Revisar paquete incluido','primary') +
        control('choose','Choose package|Elegir paquete') +
        `<input id="pta-package" type="file" accept=".opmodule.json,.json,application/json" hidden>
         <a href="samples/automated-pta.opmodule.json" download>${t('Download package|Descargar paquete')}</a>`;
    }
    const details = removing
      ? t('Remove access for the entire workspace? Core pressure transients and stored records will remain.|¿Eliminar el acceso en todo el espacio? Se conservarán las pruebas de presión básicas y los registros guardados.')
      : state.recorded && !state.installed
        ? t('Remove the outdated package, then install the matching version.|Elimina el paquete anterior e instala la versión compatible.')
        : t('Automatic pressure-test matching for your team. Includes field and metric units.|Ajuste automático de pruebas de presión para tu equipo. Incluye unidades de campo y métricas.');
    host.innerHTML = `<div class="line between">
      <h2>${title()} ${version ? '<small>v'+esc(version)+'</small>' : ''}</h2>
      <strong>${heading}</strong>
    </div>
    <p>${details}</p>
    ${pack || state.recorded ? `<div class="pta-pack-hash">
      <small>Oil Pixels · ${t('Model package|Paquete de modelos')} · ${esc(review?.name || 'automated-pta.opmodule.json')}</small>
      <small>SHA-256 · <code>${esc(review?.digest ?? state.digest)}</code></small>
    </div>` : ''}
    ${models.length ? `<details><summary>${models.length} ${t('pressure models|modelos de presión')}</summary>
      <ol>${models.map(id=>'<li>'+modelName(id)+'</li>').join('')}</ol></details>` : ''}
    <div class="line wrap">${actions}</div>
    ${issue ? `<p class="warning" role="alert">${esc(err[issue] ? t(issue+'|'+err[issue]) : issue)}</p>` : ''}
    ${busy ? `<small role="status">${t('Working…|Procesando…')}</small>` : ''}`;
    const input = $('#pta-package',host);
    if (input) input.onchange = () => {
      const file = input.files[0];
      if (file) act('upload', file);
    };
  }
  async function act(action, file) {
    if (busy || !host.isConnected) return;
    if (action==='open') return navigate('autoPTA');
    if (action==='choose') return $('#pta-package',host).click();
    issue='';
    if (action==='cancel' || action==='remove-review') {
      review = null;
      removing = action==='remove-review';
      return paint();
    }
    busy=true;
    paint();
    try {
      if (action==='bundled' || action==='upload') {
        if (file && (file.size===0 || file.size>24576)) throw Error(t('Choose a nonempty package of up to 24 KiB.|Elige un paquete de hasta 24 KiB que no esté vacío.'));
        // Preserve all UTF-8 bytes, including a BOM, for the server's digest.
        const source = file ? {source:new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer())} : {bundled:true};
        if (!host.isConnected) return;
        review = {...await call('preview',source),source,name:file?.name};
      } else if (action==='install' || action==='remove') {
        const args = action==='install'
          ? {...review.source,digest:review.digest}
          : {digest:state.digest,version:state.version};
        const result = await call(action, {...args,confirm:true});
        if (!host.isConnected) return;
        user.automatedPTA = result.installed;
        toast(result.installed ? t('Automated PTA installed|PTA automatizado instalado') : t('Automated PTA removed|PTA automatizado eliminado'));
        await render();
      }
    } catch (e) {
      issue=e.message;
    } finally {
      busy=false;
      paint();
    }
  }
  host.onclick=guard(async e=>{
    const action=e.target.closest('[data-pta-admin]')?.dataset.ptaAdmin;
    if (action) await act(action);
  });
  Study.watch(paint);
  paint();
}
