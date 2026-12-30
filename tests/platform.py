#!/usr/bin/env python3
"""Opt-in loopback test. Creates test fields, projects and one disabled user."""
from pathlib import Path
import argparse
import json
import hashlib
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
        # Link one existing sample well only on this disposable installation.
        c.api('well',name=suffix+'-well',field_id=target,status='Producing',lift='Natural flow',
              tvd=4000,md=4100,tubing_id=3,api=30,gas_sg=.7,temp_f=135,pr=3100,pi=2,rsb=400)
        well = c.api('dashboard',field=target,days=1)['wells'][0]
        route=dict(op='append',field=int(well['field_id']),well_id=int(well['id']),effective='2026-01-15',
                   pad='Pad',node='Node',flowline='Line',completion='QA-'+suffix,status='connected')
        viewer.api('assetLinks',403,**route)
        c.api('assetLinks',422,**dict(route,field=other))
        ref=c.api('assetLinks',**route)
        c.api('assetLinks',409,**route)
        links=viewer.api('assetLinks',field=route['field'],op='list')['rows']
        check(links[0]['id']==ref['id'] and links[0]['data']['completion']==route['completion'],'Route audit')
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
        snapshot=dict(schema=1,engine='ops-1',unit_system='FIELD',field=int(target),plan={},
                      series=[],wells=[],layout=['oil'],centers=[],orders=[],materials=[],partners=[],aro=[])
        payload=json.dumps(snapshot)
        digest='ops-'+hashlib.sha256(payload.encode()).hexdigest()
        info=dict(field=target,kind='enterprise')
        check(viewer.api('projects',**info,fingerprint=payload)['run_id']==digest,'Run ID')
        ops=dict(**info,name='Period',data=dict(payload=payload,run_id=digest))
        viewer.api('saveProject',403,**ops)
        c.api('saveProject',409,**dict(ops,data=dict(payload=payload,run_id='wrong')))
        c.api('saveProject',422,**dict(ops,field=other))
        c.api('projects',422,**info,fingerprint=json.dumps(dict(snapshot,wells=[{'id':-1}])))
        ref=c.api('saveProject',**ops)
        c.api('saveProject',**ops,**ref)
        c.api('saveProject',409,**ops,**ref)
        rows=viewer.api('projects',**info,history=ref['id'])['rows']
        check(len(rows)==1 and int(rows[0]['version'])==1,'One preserved revision')
        rev=viewer.api('project',field=target,id=rows[0]['id'])
        check(rev['data']==ops['data'] and rev['kind']=='enterprise_rev','Original input and ID')
        c.api('saveProject',422,**dict(ops,kind='enterprise_rev'))
        viewer.api('project',404,id=rev['id'],field=other)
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
