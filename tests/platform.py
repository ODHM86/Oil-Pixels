#!/usr/bin/env python3
"""Opt-in loopback test. Creates test fields, projects and one disabled user."""
from pathlib import Path
import argparse
import getpass
import runpy
import secrets

http = runpy.run_path(str(Path(__file__).with_name("http.py")))
Client, check = http["Client"], http["check"]


def run(args):
    c = Client(args.port)
    password = args.password_file.read_text().strip() if args.password_file else getpass.getpass()
    init = c.login(args.admin, password, 'admin')
    check(init["user"]["installer"] and not init["upgrade"], "Installer and schema")
    check(c.api('administration')['version'] == init['version'], 'Version report')
    c.api('administration', 403, csrf=False)
    c.api('upgrade')
    suffix=secrets.token_hex(6)
    email=suffix+'@example.org'
    account=dict(name='Project QA', email=email,password=secrets.token_hex(16))
    c.api('addUser',422,role='admin',**account)
    c.api('addUser',role='viewer',**account)
    viewer=Client(args.port)
    user=viewer.login(email,account['password'],'viewer')['user']
    try:
        check(not user['installer'], 'Viewer cannot administer')
        for action in ['administration','upgrade','users','toggleUser','audit','saveProject']:
            viewer.api(action,403)
        viewer.request('/upgrade.php',403)
        c.api('toggleUser',422,id=init['user']['id'],enabled=False)
        target,other=[c.api('field',name=suffix+key,basin='Test')['id'] for key in ('A','B')]
        for kind in ['network','twin','geomodel','analytics']:
            model=dict(field=target,kind=kind,name='Example',data={'t':1,'grid':[[1,2],[3,4]]})
            ref=c.api('saveProject',**model)
            check(ref['version']==1,'First revision')
            check(viewer.api('projects',field=target,kind=kind)['rows'][0]['id']==ref['id'],'List')
            check(viewer.api('project',id=ref['id'],field=target)['data']==model['data'],'Stored data')
            viewer.api('project',404,id=ref['id'],field=other)
            c.api('saveProject',409,**dict(model,field=other),**ref)
            check(c.api('saveProject',**model,**ref)['version']==2,'Revision increment')
            c.api('saveProject',409,**model,**ref)
        c.api('saveProject',422,**dict(model,kind='unknown'))
        c.api('saveProject',413,**dict(model,data={'x':'a'*3000000}))
        print('Passed installer gates, permissions, field isolation, project revisions and size limits.')
    finally:
        c.api('toggleUser',id=user['id'],enabled=False)
        c.api('logout')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--disposable',required=True,action='store_true')
    parser.add_argument('--port',type=int,default=8080)
    parser.add_argument('--admin',required=True)
    parser.add_argument('--password-file',type=Path)
    run(parser.parse_args())
