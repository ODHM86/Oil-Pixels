#!/usr/bin/env python3
"""Exercise the disabled-by-default gateway on an isolated loopback Cedar Ridge test installation.
Requires TELEMETRY_FIELD_ID=1 and a private test TELEMETRY_TOKEN on the PHP server.
Never point these fixtures at a production service. This test stores synthetic telemetry only.
"""
from pathlib import Path
import argparse
import json
import runpy
import time

base = runpy.run_path(str(Path(__file__).with_name('http.py')))
Client, check, HTTPConnection = base['Client'], base['check'], base['HTTPConnection']


def run(args):
    token = args.token_file.read_text().strip()
    check(len(token) >= 32, 'Set a test secret of at least 32 bytes')
    client = Client(args.port)
    client.api('login', email=args.admin, password=args.password_file.read_text().strip())
    client.csrf = client.api('init')['user']['csrf']
    params = dict(field=1, well_id=1, mode='production')

    def send(row, status, key=token, extra=None):
        conn = HTTPConnection('127.0.0.1', args.port, timeout=10)
        try:
            conn.request('POST', '/telemetry.php', json.dumps(row), {
                'Content-Type': 'application/json', 'X-StrataField-Telemetry': key, **(extra or {})})
            res = conn.getresponse()
            check(res.status == status, f'Gateway expected HTTP {status}, got {res.status}')
            body = json.loads(res.read())
            check((body == {'ok': True}) if status == 201 else bool(body.get('error')), 'Write-only response')
        finally:
            conn.close()

    def stamp(t):
        return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t))

    try:
        client.api('telemetry', 403, csrf=False, **params)
        client.api('telemetry', 422, **dict(params, field=4294967295))
        client.api('telemetry', 422, **dict(params, mode='command'))
        existing = client.api('telemetry', **params)
        check(existing['enabled'], 'Enable telemetry in this isolated installation')
        second = client.api('telemetry', **dict(params, mode='drilling'))
        now = existing['now']
        taken = {p['t'] for p in existing['rows'] + second['rows']}
        t = next(k for k in range(now, now - 500, -1) if k not in taken and k - 1 not in taken)
        prod = dict(well_id=1, sampled_at=stamp(t), mode='production', quality='good',
                    readings=dict(oil_stbd=1550, water_bbld=500, gas_mscfd=980, whp_psia=249.3))
        drilling = dict(well_id=1, sampled_at=stamp(t), mode='drilling', quality='good',
                        readings=dict(md_ft=8400, wob_klbf=22, rpm=90, torque_lbft=6200, rop_ft_h=42, bit_in=8.5))
        send(prod, 401, key='invalid')
        send(prod, 401, extra={'Origin': 'https://example.org'})
        send(prod, 415, extra={'Content-Type': 'text/plain'})
        send(dict(prod, unknown='x' * 4096), 413)
        send(dict(prod, sampled_at=stamp(now - 700)), 422)
        send(dict(prod, sampled_at=stamp(now + 600)), 422)
        send(dict(prod, sampled_at='2025-02-29T12:00:00Z'), 422)
        send(dict(prod, well_id=4294967295), 422)
        send(dict(prod, field=1), 422)
        send(dict(prod, command='invalid'), 422)
        send(dict(prod, readings=dict(prod['readings'], oil_stbd=-1)), 422)
        send(dict(prod, readings=dict(prod['readings'], whp_bara=100)), 422)
        send(dict(drilling, readings=dict(drilling['readings'], bit_in=0)), 422)
        send(dict(drilling, readings={}), 422)
        send(prod, 201)
        send(prod, 409)
        send(dict(prod, sampled_at=stamp(t - 1), quality='bad', readings={}), 201)
        send(drilling, 201)
        for fixture in [prod, drilling]:
            response = client.api('telemetry', **dict(params, mode=fixture['mode']))
            rows = response['rows']
            check(0 < len(rows) <= 120, 'Bounded history')
            check([p['t'] for p in rows] == sorted({p['t'] for p in rows}), 'Times sorted and unique')
            check(next(p['values'] for p in rows if p['t'] == t) == fixture['readings'], 'Matched channels')
            if fixture == prod:
                check(next(p for p in rows if p['t'] == t - 1)['values'] is None, 'Bad quality masked')
        print('Passed gateway auth, timestamp, scope, units, quality, deduplication and history checks.')
    finally:
        client.api('logout')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--disposable', required=True, action='store_true')
    parser.add_argument('--port', type=int, default=8080)
    parser.add_argument('--admin', required=True)
    parser.add_argument('--password-file', type=Path, required=True)
    parser.add_argument('--token-file', type=Path, required=True)
    run(parser.parse_args())
