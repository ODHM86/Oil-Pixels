'use strict';
const get = (s) => document.querySelector(s);
const db = get('#db'),
  admin = get('#admin'),
  steps = [db, admin, get('#ready')];
function show(i) {
  steps.forEach((el, n) => {
    el.hidden = n !== i;
    document.querySelectorAll('.steps b')[n].classList.toggle('active', i === n);
  });
  get('#error').hidden = true;
}
if (db) {
  show(0);
  get('#back').onclick = () => show(0);
  for (const form of [db, admin])
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = form.querySelector('.primary'),
        original = btn.textContent;
      btn.disabled = get('#back').disabled = true;
      btn.textContent = form === db ? 'Connecting…' : 'Creating tables and loading citations…';
      get('#error').hidden = true;
      try {
        const res = await fetch('install.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-StrataField': '1' },
          body: JSON.stringify({
            ...Object.fromEntries(new FormData(db)),
            step: form === db ? 'test' : 'install',
            admin: Object.fromEntries(new FormData(admin)),
            sample: admin.elements.sample.checked,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw Error(data.error);
        if (form === db) {
          get('#server').textContent = 'Connected to ' + data.server + '.' +
            (data.enforcesChecks ? '' : ' This server ignores SQL CHECK constraints. Enter and import field data through StrataField so the application can validate it.');
          show(1);
        } else {
          get('#ready p').textContent =
            'Setup is locked. ' +
            data.count.toLocaleString() +
            ' paper records are ready to search. Sign in with your new administrator account.';
          db.reset();
          admin.reset();
          show(2);
        }
      } catch (e) {
        get('#error').textContent = e.message;
        get('#error').hidden = false;
      } finally {
        btn.disabled = get('#back').disabled = false;
        btn.textContent = original;
      }
    };
}
