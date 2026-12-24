#!/usr/bin/env python3
"""Run recovery against an installed disposable loopback database using a temporary PHP site."""
import argparse
import getpass
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time

sys.path[:] = [p for p in sys.path if Path(p).resolve() != Path(__file__).resolve().parent]
from http.client import HTTPConnection


def run(args):
    source = Path(__file__).resolve().parents[1]
    connection = dict(host='127.0.0.1', port=str(args.mysql_port), database=args.database,
                      user=args.user, password=getpass.getpass('MySQL password: '))
    installer = dict(email=args.admin, password=getpass.getpass('Installer password: '))
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        for name in ('public', 'src'):
            shutil.copytree(source / name, root / name)
        private = root / 'config'
        private.mkdir(mode=0o700)
        local, key = private / 'local.php', private / 'install.key'
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        env = {k: v for k, v in os.environ.items() if not k.startswith('DB_') and k != 'INSTALL_TOKEN'}
        server = subprocess.Popen(['php', '-S', f'127.0.0.1:{port}', '-t', 'public'],
                                  cwd=root, env=env, stderr=subprocess.DEVNULL)

        def request(path, expected, body=None):
            client = HTTPConnection('127.0.0.1', port, timeout=15)
            try:
                client.request('POST' if body else 'GET', path, json.dumps(body) if body else None,
                               {'Content-Type': 'application/json', 'X-StrataField': '1'})
                response = client.getresponse()
                raw = response.read()
                if response.status != expected:
                    raise AssertionError(f'{path} expected HTTP {expected}, received {response.status}')
                return json.loads(raw) if body else raw
            finally:
                client.close()

        try:
            for attempt in range(100):
                try:
                    request('/', 302)
                    break
                except ConnectionRefusedError:
                    if server.poll() is not None or attempt == 99:
                        raise
                    time.sleep(.05)
            path = '/install.php'
            request(path, 200)
            test = dict(connection, token=key.read_text().strip(), step='test')
            request(path, 403, dict(test, token='bad'))
            if not request(path, 200, test)['existing']:
                raise AssertionError('Requires an already installed disposable workspace')
            request(path, 409, dict(test, step='install'))
            resume = dict(test, step='reconnect', installer=installer)
            request(path, 403, dict(resume, installer=dict(installer, password=secrets.token_hex(16))))
            assert not local.exists() and key.exists()
            assert request(path, 200, resume)['reconnected']
            assert not key.exists() and not (local.stat().st_mode & 0o077)
            saved = local.read_bytes()
            assert installer['email'].encode() not in saved
            assert installer['password'].encode() not in saved
            assert request(path, 409, resume)['configured'] and local.read_bytes() == saved
            request(path, 302)
            assert b'assets/app.js' in request('/', 200)
            print('Passed existing workspace detection, installer verification, private config and stale setup checks.')
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--disposable', required=True, action='store_true')
    parser.add_argument('--mysql-port', type=int, default=3306)
    for name in ('database', 'user', 'admin'):
        parser.add_argument('--' + name, required=True)
    run(parser.parse_args())
