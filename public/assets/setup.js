'use strict';
const get = (s) => document.querySelector(s);
const db = get('#db'),
  admin = get('#admin'),
  reconnect = get('#reconnect'),
  ready = get('#ready');
function show(panel) {
  for (const el of [db, admin, reconnect, ready]) el.hidden = el !== panel;
  const index = panel === db ? 0 : panel === ready ? 2 : 1;
  document.querySelectorAll('.steps b').forEach((el, n) => el.classList.toggle('active', n === index));
  get('#error').hidden = true;
}
if (db) {
  const driver=db.elements.driver;
  if(driver){
    driver.onchange=()=>{
      const portable=driver.value==='sqlite';
      get('#db-connection').disabled=get('#db-connection').hidden=portable;
      get('#fileHint').hidden=!portable;
    };
    driver.onchange();
  }
  let connection;
  const back = document.querySelectorAll('.back');
  show(db);
  for (const button of back)
    button.onclick = () => {
      connection = null;
      admin.reset();
      reconnect.reset();
      show(db);
    };
  for (const form of [db, admin, reconnect])
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = form.querySelector('.primary'),
        original = btn.textContent;
      btn.disabled = true;
      back.forEach((button) => (button.disabled = true));
      const values = Object.fromEntries(new FormData(form));
      let payload;
      if (form === db) {
        btn.textContent = 'Connecting…';
        connection = values;
        payload = { ...connection, step: 'test' };
      } else if (form === reconnect) {
        btn.textContent = 'Verifying installer…';
        payload = { ...connection, step: 'reconnect', installer: values };
      } else {
        btn.textContent = 'Creating tables and loading citations…';
        payload = { ...connection, step: 'install', admin: values, sample: admin.elements.sample.checked };
      }
      get('#error').hidden = true;
      try {
        const res = await fetch('install.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-StrataField': '1' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok && !data.configured) throw Error(data.error);
        if (form === db && !data.configured) {
          if (data.existing) {
            get('#found').textContent = connection.driver==='sqlite'?`Found portable workspace (${data.server}).`:`Found StrataField in ${connection.database} on ${connection.host} (${data.server}).`;
            show(reconnect);
          } else {
            get('#server').textContent = 'Connected to ' + data.server + '.' +
              (data.enforcesChecks ? '' : ' This server ignores SQL CHECK constraints. Enter and import field data through StrataField so the application can validate it.');
            show(admin);
          }
        } else {
          if (data.configured) {
            get('#ready h1').textContent = 'Connection already configured';
            get('#ready p').textContent = data.error;
          } else if (data.reconnected) {
            get('#ready h1').textContent = 'Workspace reconnected';
            get('#ready p').textContent = 'Sign in with your existing account. If a database upgrade is required, the original installer can review it after sign-in.';
          } else {
            get('#ready p').textContent =
              'Setup is locked. ' + data.count.toLocaleString() +
              ' paper records are ready to search. Sign in with your new administrator account.';
          }
          connection = null;
          for (const el of [db, admin, reconnect]) el.reset();
          show(ready);
        }
      } catch (e) {
        get('#error').textContent = e.message;
        get('#error').hidden = false;
      } finally {
        btn.disabled = false;
        back.forEach((button) => (button.disabled = false));
        btn.textContent = original;
      }
    };
}
