#!/usr/bin/env python3
"""Loopback bulk API tests. Use only on a disposable installed workspace.
The test retains a QA field with two wells, production, logs and audit entries.
--large commits and updates 5,000 production rows and 50,000 curve samples.
"""
import argparse
from datetime import date, timedelta
import getpass
import json
from pathlib import Path
import runpy
import secrets

http = runpy.run_path(str(Path(__file__).with_name('http.py')))
Client = http['Client']
check = http['check']


def fixture(client):
    tag = 'Bulk ' + secrets.token_hex(5)
    fid = client.api('field', name=tag, basin='QA Basin')['id']
    for suffix in ['A', 'B']:
        client.api('well', name=tag + suffix, field_id=fid, status='Producing', lift='ESP',
                   tvd=7000, md=7500, tubing_id=2.441, api=34, gas_sg=0.75,
                   temp_f=172, pr=3500, pi=1.65, rsb=450)
    a, b = client.api('dashboard', field=fid)['wells']
    return fid, a, b


def submit(client, data, counts):
    def valid(result):
        check(result['ok'] and result['error_count'] == 0 and result['token'], 'Clean preview')
        check(tuple(result[k] for k in ('inserts', 'updates', 'skipped')) == counts, 'Batch counts')

    preview = client.api('bulkPreview', **data)
    valid(preview)
    valid(client.api('bulkCommit', token=preview['token'], **data))
    return preview['token']


def production(client, fid, a, b):
    day = '2024-02-29'
    first = dict(well=a['name'].lower(), day=day, oil=100, gor=750, wcut=20,
                 notes='Retain me', whp=211.5, hours=18)
    second = dict(well_id=b['id'], day=day, oil=25, gas=50, water=100)
    data = dict(kind='production', field=fid, policy='insert', rows=[first, second])

    def records():
        return sorted(client.api('production', field=fid, start=day, end=day)['rows'],
                      key=lambda r: r['well_id'])

    client.api('bulkPreview', 403, csrf=False, **data)
    client.api('bulkCommit', 422, **data)
    client.api('bulkPreview', 422, **dict(data, rows=[first] * 5001))
    invalid = [dict(second, oil=-1), dict(first, well_id=a['id']), dict(second, well_id=4294967295),
               dict(second, day='2024-02-30'), dict(first, well_id=b['id'])]
    preview = client.api('bulkPreview', **dict(data, rows=[first, *invalid]))
    check(not preview['ok'] and not preview['token'] and preview['error_count'] == 5 and
          [r['row'] for r in preview['errors']] == [2, 3, 4, 5, 6], 'Indexed input errors')
    check(not records(), 'Preview is read only')
    original = submit(client, data, (2, 0, 0))
    client.api('bulkCommit', 409, token=original, **data)
    r, s = records()
    check(float(r['gas']) == 75 and float(r['water']) == 25 and float(s['hours']) == 24,
          'Production derivation and default hours')
    check(client.api('bulkPreview', **data)['error_count'] == 2, 'Insert-only conflict')
    submit(client, dict(data, policy='skip', rows=[dict(first, oil=300)]), (0, 0, 1))
    check(records() == [r, s], 'Skip preserves versions')
    replace = dict(data, policy='upsert', rows=[dict(well_id=a['id'], day=day, oil=101)])
    stale = client.api('bulkPreview', **replace)['token']
    client.api('bulkCommit', 409, **dict(replace, rows=[second]), token=stale)
    submit(client, dict(replace, rows=[dict(well_id=a['id'], day=day, gas=80, notes='')]), (0, 1, 0))
    client.api('bulkCommit', 409, token=stale, **replace)
    saved, other = records()
    check(saved['version'] == r['version'] + 1 and float(saved['gas']) == 80 and other == s,
          'Saved single correction and rejected stale preview')
    check(all(saved[k] == r[k] for k in ('notes', 'whp', 'hours', 'oil', 'water')),
          'Unmapped production values survived correction')
    print('Passed production batch validation, derivation, policies and stale previews')


def optional_gas(client, fid, a, b):
    day = '2024-03-01'
    row = dict(well_id=a['id'], day=day, oil=100, water=25, hours=24)
    interval = dict(field=fid, start=day, end=day)
    client.api('record', **row)
    data = dict(kind='production', field=fid, policy='upsert',
                rows=[dict(row, well_id=b['id'], qg=12.5)])
    submit(client, data, (1, 0, 0))
    result = client.api('production', **interval)
    original, measured = result['rows']
    check(original['gas'] is None and float(measured['gas']) == 12.5 and
          result['series'][0]['gas'] is None and result['total']['gas'] is None and
          float(result['total']['oil']) == 200, 'Partial gas totals must remain unknown')
    check(client.api('production', export=True, **interval)['rows'] == result['rows'],
          'Export keeps missing gas')
    check(client.api('dashboard', field=fid, end=day, days=1)['series'][0]['gas'] is None,
          'Dashboard does not hide missing gas')
    submit(client, dict(data, rows=[dict(row, gas=0), dict(row, well_id=b['id'], gas='')]), (0, 2, 0))
    result = client.api('production', **interval)
    updated, prior = result['rows']
    check(float(updated['gas']) == 0 and float(prior['gas']) == 12.5 and
          float(result['total']['gas']) == 12.5, 'Measured zero and blank upsert')
    client.api('record', **dict(row, id=updated['id'], version=updated['version'], gor=500))
    client.api('record', **dict(row, id=updated['id'], version=updated['version']+1, gas=None))
    check(float(client.api('production', **interval)['total']['gas']) == 62.5,
          'Editor derives gas then preserves it on blank correction')
    print('Passed unknown, measured zero, derived and preserved gas across API and export')


def logs(client, fid, a, b):
    first = dict(well_id=a['id'], depth=1000, values={'GR': 80.125, 'SP': -10})
    second = dict(well_id=a['id'], depth=999.1234, values={'GR': 0})
    third = dict(well=b['name'], depth=1000, values={'SP': -90})
    data = dict(kind='logs', field=fid, policy='insert', log_name='Open hole',
                units={'GR': 'API', 'SP': 'mV'}, types={'GR':'gr','SP':'sp'}, rows=[first, second, third])
    scope = dict(field=fid, well_id=a['id'])
    name = dict(scope, log_name=data['log_name'])
    duplicate = dict(first, depth=1000.0001)
    invalid = client.api('bulkPreview', **dict(data, rows=[first, duplicate]))
    check(invalid['error_count'] == 1 and invalid['errors'][0]['row'] == 2, 'Rounded depth duplicate')
    submit(client, data, (3, 0, 0))
    info, = client.api('wellLogs', **scope)['logs']
    check(info == dict(log_name='Open hole', min_depth=999.123, max_depth=1000,
                       count=2, units=data['units'], types=data['types'], version=1), 'Log ranges and units')
    check(client.api('wellLogs', field=fid, well_id=b['id'])['logs'][0]['units'] == {'SP': 'mV'},
          'Independent curve headers per well')
    page = client.api('logSamples', **name, offset=1, limit=1)
    check(page['count'] == 2 and page['rows'] == [dict(depth=1000, values=first['values'])],
          'Log depth order and offset')
    depth = page['rows'][0]['depth']
    interval = client.api('logSamples', **name, from_depth=depth, to_depth=depth)
    check(interval['count'] == 1 and interval['rows'][0]['depth'] == depth, 'Inclusive depth filter')
    client.api('logSamples', 422, **name, from_depth=100, to_depth=50)
    client.api('logSamples', 422, **name, limit=5001)
    client.api('wellLogs', 422, field=fid + 1, well_id=a['id'])
    upsert = dict(data, policy='upsert', types={}, rows=[dict(first, values={'GR': 43})])
    rejected = client.api('bulkPreview', **dict(upsert, units={'GR': 'wrong'}))
    check(rejected['error_count'] == 1 and not rejected['token'], 'Unit change rejected')
    stale = client.api('bulkPreview', **upsert)['token']
    add = dict(upsert, units={'rhob': 'g/cm3'}, rows=[dict(first, values={'RHOB': 2.45})])
    submit(client, add, (0, 1, 0))
    client.api('bulkCommit', 409, token=stale, **upsert)
    submit(client, upsert, (0, 1, 0))
    samples = client.api('logSamples', **name)
    check(samples['units'] == dict(data['units'], RHOB='g/cm3') and
          samples['rows'][1]['values'] == dict(SP=-10, GR=43, RHOB=2.45), 'Sparse multi-curve update')
    audit = client.api('audit')['rows']
    snapshots = [json.loads(row['changes']) for row in audit if row['action'] == 'Updated log sample']
    check(any(e['before']['readings']['GR'] == 80.125 and e['after']['readings']['GR'] == 43
              for e in snapshots), 'Corrections retain before and after in audit')
    header, = client.api('wellLogs', **scope)['logs']
    check(header['types'] == data['types'], 'Auto correction retains explicit main log assignments')
    args = dict(name, version=header['version'], types={'GR':'gr','RHOB':'density'})
    client.api('mapLogTypes', 403, csrf=False, **args)
    client.api('mapLogTypes', 422, **dict(args, types={'RHOB':'unknown'}))
    stale = client.api('bulkPreview', **upsert)['token']
    client.api('mapLogTypes', **args)
    client.api('mapLogTypes', 422, **args)
    client.api('bulkCommit', 409, token=stale, **upsert)
    check(client.api('wellLogs', **scope)['logs'][0]['types'] == args['types'] and
          client.api('logSamples', **name) == samples, 'Remapping preserves the original measurements')
    print('Passed well log storage, sparse updates, unit checks, paging and audit history')


def large(client, fid, well):
    first = date(2000, 1, 1)
    rows = [dict(well_id=well['id'], day=str(first + timedelta(days=i)), oil=i, gas=23, water=51)
            for i in range(5000)]
    data = dict(kind='production', field=fid, policy='upsert', rows=rows)
    submit(client, data, (5000, 0, 0))
    for row in rows:
        row['oil'] += 1
    submit(client, data, (0, 5000, 0))
    report = client.api('production', field=fid, start=str(first), end=rows[-1]['day'])
    check(int(report['total']['n']) == 5000 and float(report['total']['oil']) == 12502500,
          'Full batch production totals')
    units = {'C' + str(i): '1' for i in range(10)}
    rows = [dict(well_id=well['id'], depth=i / 2, values={k: i for k in units}) for i in range(5000)]
    data = dict(kind='logs', field=fid, policy='upsert', log_name='Stress', units=units, rows=rows)
    submit(client, data, (5000, 0, 0))
    for row in rows:
        row['values']['C0'] = -7
    submit(client, data, (0, 5000, 0))
    samples = client.api('logSamples', field=fid, well_id=well['id'], log_name='Stress', limit=5000)
    check(len(samples['rows']) == 5000 and samples['rows'][-1]['values']['C0'] == -7,
          'Full batch log values and export')
    print('Passed 5,000 daily records and 50,000 log measurements, both insert and update')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--disposable', required=True, action='store_true')
    parser.add_argument('--port', type=int, default=8080)
    parser.add_argument('--admin', required=True)
    parser.add_argument('--password-file', type=Path)
    parser.add_argument('--large', action='store_true')
    args = parser.parse_args()
    client = Client(args.port)
    password = (args.password_file.read_text().rstrip('\r\n') if args.password_file
                else getpass.getpass('Disposable administrator password: '))
    client.login(args.admin, password, 'admin')
    try:
        fid, a, b = fixture(client)
        production(client, fid, a, b)
        optional_gas(client, fid, a, b)
        logs(client, fid, a, b)
        if args.large:
            large(client, fid, a)
    finally:
        client.api('logout')


if __name__ == '__main__':
    main()
