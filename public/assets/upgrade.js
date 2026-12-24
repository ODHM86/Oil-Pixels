'use strict';
(() => {
  const byId = (id) => document.getElementById(id);
  const form = byId('upgradeForm'),
    btn = byId('apply'),
    summary = byId('summary'),
    confirm = byId('confirm'),
    error = byId('error');
  let digest = '';
  form.elements.package.onchange = () => {
    digest = '';
    confirm.hidden = summary.hidden = error.hidden = true;
    form.elements.password.value = '';
    form.elements.backup.checked = false;
    btn.textContent = 'Verify package';
    btn.disabled = false;
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    error.hidden = true;
    const body = new FormData(form);
    if (digest && (!body.get('backup') || !body.get('password'))) {
      error.textContent = 'Confirm the backup and enter your installer password.';
      error.hidden = false;
      return;
    }
    body.set('step', digest ? 'install' : 'inspect');
    body.set('digest', digest);
    form.elements.package.disabled = btn.disabled = true;
    try {
      const response = await fetch('upgrade.php', {
        method: 'POST',
        headers: { 'X-CSRF': form.dataset.csrf },
        body,
      });
      const result = await response.json().catch(() => {
        throw Error('Unable to read the server response. Check upload limits and server logs.');
      });
      if (!response.ok) throw Error(result.error);
      if (result.installed) {
        form.hidden = true;
        byId('complete').textContent =
          'Version ' +
          result.target +
          ' installed. Open the workspace and complete any database upgrade shown before restoring traffic.';
        byId('complete').hidden = false;
        byId('back').textContent = 'Open workspace →';
      } else {
        summary.textContent =
          'Signature verified · ' +
          result.current +
          ' → ' +
          result.target +
          ' · ' +
          result.count +
          ' files checked · ' +
          result.changed +
          ' changes.';
        summary.hidden = false;
        if (!result.writable)
          throw Error(
            'Code is read-only. Deploy the matching image or enable temporary write access to application files.',
          );
        confirm.hidden = false;
        digest = result.digest;
        btn.textContent = 'Install version ' + result.target;
      }
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    } finally {
      form.elements.password.value = '';
      form.elements.package.disabled = btn.disabled = false;
    }
  };
})();
