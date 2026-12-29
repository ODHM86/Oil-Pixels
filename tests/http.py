#!/usr/bin/env python3
"""Opt-in loopback integration tests for a disposable, installed Oil Pixels.

python3 tests/http.py --disposable --port 8080 --admin admin@example.org

A terminal prompts for the password unless --password-file is supplied. Each run
retains a uniquely named QA field, well, readings, case, two disabled QA users
and their audit records. Run against a scratch database only. No delete API is
needed. This script never edits the supplied administrator or existing fields.
"""
import argparse
import getpass
import json
from pathlib import Path
import secrets
import sys

# Running tests/http.py directly would otherwise shadow the stdlib http package.
sys.path[:] = [p for p in sys.path if Path(p).resolve() != Path(__file__).resolve().parent]
from http.client import HTTPConnection
from http.cookies import SimpleCookie

checks = 0


def check(ok, description):
    global checks
    if not ok:
        raise AssertionError(description)
    checks += 1


class Client:
    def __init__(self, port):
        self.port = port
        self.cookie = ''
        self.csrf = ''

    def request(self, path, status=200, data=None, csrf=True):
        # No proxy, remote host or automatic redirects, including for logins.
        conn = HTTPConnection('127.0.0.1', self.port, timeout=90)
        headers = {'X-OilPixels': '1', 'Content-Type': 'application/json'}
        if self.cookie:
            headers['Cookie'] = self.cookie
        if csrf and self.csrf:
            headers['X-CSRF'] = self.csrf
        action = data['action'] if data else path
        try:
            conn.request('POST' if data else 'GET', path,
                         json.dumps(data) if data else None, headers)
            response = conn.getresponse()
            body = response.read()
            # Avoid exposing credentials, cookies and database contents on failures.
            check(response.status == status, f'{action} expected HTTP {status}, got {response.status}')
            if response.getheader('Set-Cookie'):
                jar = SimpleCookie(response.getheader('Set-Cookie'))
                if 'oilpixels_sid' in jar:
                    token = jar['oilpixels_sid']
                    check(token['httponly'] and token['samesite'].lower() == 'strict',
                          'Session cookie attributes')
                    self.cookie = 'oilpixels_sid=' + token.value if token.value else ''
            payload = json.loads(body)
            if status >= 400:
                check(bool(payload.get('error')), f'{action} error message')
            return payload
        finally:
            conn.close()

    def api(self, action, expected_status=200, csrf=True, **fields):
        return self.request('/api.php', expected_status, dict(action=action, **fields), csrf)

    def login(self, email, password, role):
        self.api('login', email=email, password=password)
        init = self.api('init')
        user = init['user']
        check(user['role'] == role and user['email'] == email.lower(), 'Account identity')
        self.csrf = user['csrf']
        check(self.cookie and self.csrf, 'Login session')
        return init


def field_operations(engineer, viewer, tag):
    field = dict(name=tag, basin='QA Basin')
    viewer.api('field', 403, **field)
    fid = engineer.api('field', **field)['id']
    check(isinstance(fid, int) and fid > 0, 'New field ID')
    engineer.api('field', 409, **field)

    def dashboard():
        return viewer.api('dashboard', field=fid)

    initial = dashboard()
    check(any(f['id'] == fid and f['name'] == tag and f['basin'] == field['basin']
              for f in initial['fields']) and not initial['wells'], 'Isolated QA field')

    viewer.api('upgrade', 403)
    engineer.api('upgrade', 403)
    viewer.api('bulkPreview', 403)
    viewer.api('bulkCommit', 403)
    viewer.api('reservoir', 403, field=fid, name='North')
    engineer.api('reservoir', field=fid, name='North')
    engineer.api('reservoir', 409, field=fid, name='North')
    change = dict(field, id=fid, country='Test country', region='Test region', version=1)
    engineer.api('field', **change)
    engineer.api('field', 422, **dict(change, country='Stale'))
    location = next(f for f in dashboard()['fields'] if f['id']==fid)
    check(location['country']=='Test country' and location['region']=='Test region'
          and location['version']==2, 'Field path with stale edit protection')

    well = dict(name=tag + ' W1', reservoir='North', field_id=fid, status='Producing', lift='ESP',
                tvd=7100, md=7450, tubing_id=2.441, api=34, gas_sg=0.75,
                temp_f=172, pr=3500, pi=1.65, rsb=450)
    viewer.api('well', 403, **well)
    engineer.api('well', 422, **dict(well, md=1))
    engineer.api('well', **well)
    first, = dashboard()['wells']
    check(first['field_id'] == fid and first['name'] == well['name'], 'Created QA well')
    wid = first['id']
    update = dict(well, id=wid, version=first['version'], tubing_id=2.875)
    engineer.api('well', **update)
    engineer.api('well', 409, **dict(update, tubing_id=3.1))
    current, = dashboard()['wells']
    check(float(current['tubing_id']) == 2.875 and current['version'] == first['version'] + 1,
          'Stale well edit rejected')

    check(current['reservoir']=='North', 'Well assigned to field reservoir')
    window = dict(field=fid, well=wid, start='2024-02-01', end='2024-02-29')

    def production():
        return viewer.api('production', **window)

    row = dict(well_id=wid, day='2024-02-27', hours=22, oil=100.5, water=56,
               gas=80.25, whp=211, notes=tag)
    viewer.api('record', 403, **row)
    engineer.api('record', 422, **dict(row, day='2023-02-29'))
    engineer.api('record', 422, **dict(row, hours=0))
    engineer.api('record', **row)
    engineer.api('record', 409, **row)
    original, = production()['rows']
    selected = viewer.api('production', **window, reservoir=current['reservoir_id'])
    check(len(selected['series'])==1 and float(selected['series'][0]['oil'])==100.5, 'Reservoir plot by day')
    check(not viewer.api('production', **window, reservoir=4294967295)['rows'], 'Reservoir filter')
    check(original['well_id'] == wid and original['notes'] == tag, 'QA record identity')
    corrected = dict(row, id=original['id'], version=original['version'], oil=101.25)
    engineer.api('record', **corrected)
    engineer.api('record', 409, **dict(corrected, oil=102))
    saved, = production()['rows']
    check(float(saved['oil']) == 101.25 and saved['version'] == original['version'] + 1,
          'Stale production edit rejected')

    batch = [dict(row, day='2024-02-28'), dict(row, day='2024-02-29')]
    viewer.api('import', 403, rows=batch)
    for bad in (row, dict(batch[1], oil=-1)):
        engineer.api('import', 422, rows=[batch[0], bad])
        check(production()['rows'] == [saved], 'Entire failed import rolled back')
    engineer.api('import', rows=batch)
    reports = production()
    totals = reports['total']
    check(totals['n'] == 3 and float(totals['oil']) == 302.25 and
          float(totals['gas']) == 240.75 and float(totals['water']) == 168,
          'Imported production totals')
    exported = viewer.api('production', export=True, offset=1, **window)
    check(exported['rows'] == reports['rows'][1:], 'Export offset')
    daily = dashboard()['series']
    check(len(daily) == 3 and sum(float(x['oil']) for x in daily) == 302.25,
          'Dashboard agrees with production ledger')
    print('Passed field, well, production, stale edits and atomic import')
    return fid, wid


def engineering(engineer, viewer, schema, tag, fid, wid):
    modes = {'pvt', 'nodal', 'vlp', 'horizontal', 'lift', 'volumetrics', 'decline'}
    check(modes.issubset(schema), 'Engineering module coverage')
    for mode in sorted(modes):
        report = viewer.api('compute', mode=mode, inputs={})
        check(report['mode'] == mode and report['metrics'] and report['charts'],
              f'{mode} calculation results')
    case = dict(mode='pvt', inputs={'pressure': 2750}, well_id=wid, name=tag + ' PVT')
    engineer.api('compute', 422, mode='pvt', inputs={'pressure': -1})
    expected = engineer.api('compute', mode=case['mode'], inputs=case['inputs'])
    viewer.api('saveCase', 403, **case)
    engineer.api('saveCase', **case)
    cases = viewer.api('dashboard', field=fid)['cases']
    match, = [c for c in cases if c['name'] == case['name'] and c['well_id'] == wid]
    saved = viewer.api('case', id=match['id'])
    check(saved['result'] == expected, 'Saved result reproduces the calculation')
    print('Passed engineering endpoints and case persistence')


def literature(engineer, viewer):
    results = viewer.api('papers', q='PVT')
    check(results['count'] > 0 and results['rows'], 'PVT bibliography')
    paper = results['rows'][0]
    doi = paper['doi']
    check(any(t['topic'] == paper['topic'] for t in results['topics']), 'Topic list')
    filtered = viewer.api('papers', q=doi, topic=paper['topic'])
    check(any(p['doi'] == doi for p in filtered['rows']), 'DOI and topic filtering')
    for _ in range(2):
        viewer.api('bookmark', doi=doi, save=True)
    check(viewer.api('papers', saved=True)['count'] == 1, 'Idempotent bookmark')
    check(engineer.api('papers', saved=True)['count'] == 0, 'Private bookmarks')
    viewer.api('bookmark', doi=doi, save=False)
    check(viewer.api('papers', saved=True)['count'] == 0, 'Bookmark removal')
    print('Passed paper search and personal bookmarks')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--disposable', required=True, action='store_true',
                        help='Confirm that this is an expendable test installation')
    parser.add_argument('--port', type=int, default=8080)
    parser.add_argument('--admin', required=True)
    parser.add_argument('--password-file', type=Path)
    args = parser.parse_args()
    admin = Client(args.port)
    for path in ('/health.php', '/health.php?ready=1'):
        check(admin.request(path).get('ok'), path)
    admin.api('init', 401)
    password = (args.password_file.read_text().rstrip('\r\n') if args.password_file
                else getpass.getpass('Disposable administrator password: '))
    admin.login(args.admin, password, 'admin')
    tag = 'QA ' + secrets.token_hex(6)
    print('Running disposable integration checks for', tag)
    created = {}
    try:
        admin.api('dashboard', 403, csrf=False)
        engineer, viewer = Client(args.port), Client(args.port)
        for role, client in [('engineer', engineer), ('viewer', viewer)]:
            account = f"{tag.replace(' ', '').lower()}-{role}@example.org"
            secret = secrets.token_urlsafe(26)
            admin.api('addUser', role=role, email=account, password=secret, name=tag + ' ' + role)
            user, = [u for u in admin.api('users')['rows'] if u['email'] == account]
            check(user['role'] == role and user['email'] != args.admin.lower(), 'QA account')
            created[role] = user['id']
            init = client.login(account, secret, role)
            client.api('users', 403)
            client.api('toggleUser', 403, id=user['id'], enabled=True)
        print('Passed health, sign-in, CSRF and account permissions')
        fid, wid = field_operations(engineer, viewer, tag)
        engineering(engineer, viewer, init['schema'], tag, fid, wid)
        literature(engineer, viewer)
        audit = admin.api('audit')['rows']
        check(sum(tag in a['summary'] and a['action'] == 'Recorded production'
                  for a in audit) == 3, 'Rolled-back imports leave no audit entries')
        engineer.api('logout')
        engineer.api('init', 401)
        admin.api('toggleUser', id=created['viewer'], enabled=False)
        created.pop('viewer')
        viewer.api('init', 401)
        print('Passed audit, logout and disabled-session checks')
    finally:
        for uid in created.values():
            admin.api('toggleUser', id=uid, enabled=False)
        admin.api('logout')
    print(f'Passed {checks} checks. QA records retained and QA accounts disabled.')


if __name__ == '__main__':
    main()
