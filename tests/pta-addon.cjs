'use strict';
// Exercise the real installer in a private, temporary PHP + SQLite site.
// The test never opens a user-supplied URL or copies installation settings.
const {chromium} = require('playwright');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const crypto = require('node:crypto'), assert = require('node:assert/strict');

(async () => {
  const root = path.resolve(__dirname,'..');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'oilpixels-addon-'));
  const port = crypto.randomInt(20000,30000), url = 'http://127.0.0.1:'+port+'/';
  const file = path.join(root,'public/samples/automated-pta.opmodule.json');
  const source = fs.readFileSync(file,'utf8');
  const {models,version} = JSON.parse(source);
  assert.deepEqual(models,require('../public/assets/pta-models').catalog.map(m=>m.id));
  const digest = crypto.createHash('sha256').update(source).digest('hex');
  const pack = {source,digest,confirm:true};
  let server, browser;
  try {
    for (const dir of ['src','public']) fs.cpSync(path.join(root,dir),path.join(tmp,dir),{recursive:true});
    for (const dir of ['config','data']) fs.mkdirSync(path.join(tmp,dir));
    fs.copyFileSync(path.join(root,'data/papers.csv'), path.join(tmp,'data/papers.csv'));
    server = spawn('php',['-S','127.0.0.1:'+port,'-t','public'],{
      cwd:tmp, env:{PATH:process.env.PATH,HOME:tmp,TMPDIR:tmp}, stdio:'ignore',
    });
    browser = await chromium.launch();
    // Chromium can launch faster than PHP on a cold start. Confirm that this
    // server is serving our exact release before sending any installation data.
    const ready=await browser.newContext();
    try {
      let response;
      for(let attempt=0;attempt<80;attempt++){
        assert.equal(server.exitCode,null,'Local PHP server exited before startup');
        try {
          response=await ready.request.get(url+'samples/automated-pta.opmodule.json',{timeout:800});
          break;
        }catch{
          await new Promise(resolve=>setTimeout(resolve,100));
        }
      }
      assert.ok(response?.ok(),'Local module package unavailable');
      assert.equal(await response.text(),source);
    }finally{await ready.close();}
    const page=await browser.newPage({viewport:{width:1366,height:890}});
    page.setDefaultTimeout(7500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const admin={name:'Installer',email:'installer@example.org',password:crypto.randomBytes(18).toString('hex')};
    await page.goto(url);
    const response=await page.request.post(url+'install.php',{headers:{'X-OilPixels':'1'},data:{
      step:'install',driver:'sqlite',token:fs.readFileSync(path.join(tmp,'config/install.key'),'utf8').trim(),
      sample:true,admin}});
    assert.ok(response.ok(),await response.text());
    await page.goto(url);
    await page.fill('[name=email]',admin.email);
    await page.fill('[name=password]',admin.password);
    await page.click('form button.primary');
    await page.waitForSelector('nav');
    const api = async (client,action,params={},expected=200,csrf=true)=>{
      const token = csrf && action!=='init' && action!=='login' && action!=='guestLogin'
        ? (await api(client,'init')).user.csrf : '';
      const res=await client.post(url+'api.php',{headers:{'X-OilPixels':'1','X-CSRF':token},data:{action,...params}});
      assert.equal(res.status(),expected,action+' '+(params.op||'')+' expected '+expected+', received '+res.status());
      return res.json();
    };
    const addon = (op,params={},code=200,csrf=true)=>api(page.request,'ptaAddon',{op,...params},code,csrf);
    const panel = page.locator('#pta-admin');
    const control = id=>page.locator('[data-pta-admin="'+id+'"]');
    const nav = id=>page.locator('nav [data-id="'+id+'"]');
    assert.equal(await nav('autoPTA').count(),0);
    const dash=await api(page.request,'dashboard',{days:1});
    const field=+dash.field;
    const second=(await api(page.request,'field',{name:'Second field',basin:'Training'})).id;
    const project={kind:'auto_pta',name:'Training case',field,data:{
      format:'oilpixels.test/1',units:'FIELD',field,well:+dash.wells[0].id,model:'radial',mode:'drawdown',
      p:{p0:4500,q:240,tp:1000,k:8,h:60,phi:.18,ct:.000012,mu:1.2,B:1.15},params:{rw:.3},
      rows:Array.from({length:10},(_,i)=>[i+1,4100-i]),rates:[],
    }};
    await api(page.request,'saveProject',project,403);
    await nav('store').click();
    await page.fill('#store-search','automated-pta');
    await page.locator('#store-list [data-show]').click();
    const pending=page.waitForEvent('download');
    await page.click('#manifest-download');
    const download=await pending;
    const savedFile=path.join(tmp,'downloaded.opmodule.json');
    await download.saveAs(savedFile);
    assert.equal(fs.readFileSync(savedFile,'utf8'),source);
    await page.keyboard.press('Escape');
    await addon('install',pack,403,false);
    await addon('install',{...pack,confirm:false},409);
    await addon('install',{...pack,digest:'0'.repeat(64)},409);
    await addon('preview',{source:'{}'},422);
    await addon('install',{...pack,source:source+' '},422);
    await addon('install',{...pack,bundled:true},422);
    assert.equal((await addon('status')).installed,false);
    await nav('administration').click();
    await control('bundled').click();
    await control('install').waitFor();
    assert.ok((await panel.textContent()).includes(digest));
    assert.equal(await panel.locator('li').count(),models.length);
    await page.selectOption('[data-language]','es');
    assert.equal(await control('install').textContent(),'Instalar módulo');
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=window.innerWidth));
    await control('install').click();
    await control('open').waitFor();
    await page.setViewportSize({width:1366,height:890});
    await nav('autoPTA').waitFor();
    await page.reload();
    await nav('autoPTA').waitFor();
    assert.deepEqual((await addon('status')).models,models);
    await addon('install',pack,409);
    await addon('remove',{version,digest,confirm:false},409);
    await addon('remove',{version,digest:'stale',confirm:true},409);
    assert.equal((await api(page.request,'modules',{op:'list'})).installed.length,0);
    await api(page.request,'modules',{op:'remove',id:'@automated-pta',digest,version},422);
    const ref=await api(page.request,'saveProject',project);
    assert.equal(ref.version,1);
    for(const change of [{units:'METRIC'},{field:second},{model:'other'},{well:9999999},{rows:[[0,4200]]}])
      await api(page.request,'saveProject',{...project,data:{...project.data,...change}},422);
    await api(page.request,'saveProject',{...project,field:second,data:{...project.data,field:second}},422);
    for(const role of ['viewer','engineer','guest']){
      const context=await browser.newContext();
      if(role==='guest') await api(context.request,'guestLogin');
      else {
        const account={name:role,email:role+'@example.org',password:crypto.randomBytes(18).toString('hex'),role};
        await api(page.request,'addUser',account);
        await api(context.request,'login',account);
      }
      assert.equal((await api(context.request,'init')).user.automatedPTA,role!=='guest');
      const state=await api(context.request,'ptaAddon',{op:'status'});
      assert.deepEqual(state.models,role==='guest'?[]:models);
      for(const op of ['preview','install','remove'])
        await api(context.request,'ptaAddon',{op,version,...pack},403);
      if(role==='guest'){
        await api(context.request,'projects',{kind:'auto_pta',field},403);
      } else {
        const list=await api(context.request,'projects',{kind:'auto_pta',field});
        assert.equal(list.rows[0].id,ref.id);
        await api(context.request,'project',{field:second,id:ref.id},404);
        const test=await api(context.request,'project',{field,id:ref.id});
        assert.deepEqual(test.data,project.data);
        if(role==='viewer') await api(context.request,'saveProject',{...project,...ref},403);
        else {
          const next=await api(context.request,'saveProject',{...project,...ref});
          assert.equal(next.version,2);
          await api(context.request,'saveProject',{...project,...ref},409);
        }
      }
      await context.close();
    }
    await nav('administration').click();
    await control('remove-review').click();
    await control('cancel').click();
    await control('remove-review').click();
    await control('remove').click();
    await control('bundled').waitFor();
    assert.equal(await nav('autoPTA').count(),0);
    await nav('pta').waitFor();
    await api(page.request,'project',{field,id:ref.id},403);
    await api(page.request,'projects',{kind:'auto_pta',field},403);
    await api(page.request,'saveProject',project,403);
    await page.setInputFiles('#pta-package',{name:'altered.opmodule.json',mimeType:'application/json',buffer:Buffer.from(source+' ')});
    await panel.locator('[role=alert]').waitFor();
    assert.equal(await control('install').count(),0);
    await page.setInputFiles('#pta-package',savedFile);
    await control('install').click();
    await control('open').waitFor();
    const restored=await api(page.request,'project',{field,id:ref.id});
    assert.equal(restored.version,2);
    assert.deepEqual(restored.data,project.data);
    await exercisePressureTest(page,models);
    await page.click('[data-apt=library]');
    await page.locator('dialog[open] input').fill('Permian 012');
    page.once('dialog',d=>d.accept());
    await page.locator('dialog [data-use]').click();
    assert.equal(await page.inputValue('#apt-form [name=p0]'),'994.48');
    await page.click('nav [data-id=fieldLibrary]');
    await page.waitForSelector('#practice-plot svg');
    await page.selectOption('[name=practice-field]','volve');
    await page.selectOption('[name=practice-data]','pressure');
    await page.waitForSelector('#practice-output th:text-is("wlbDstFinShutInPress")');
    assert.equal(await page.locator('#practice-output tbody tr').count(),3);
    await page.click('nav [data-id=dashboards]');
    await page.click('#board-grid',{position:{x:1,y:1}});
    await page.locator('[data-add=bar]').dragTo(page.locator('.dashboard-drop'));
    assert.equal(await page.locator('[data-tile]').count(),1);
    await page.locator('details:has(#board-table) summary').click();
    await page.fill('#board-table','Month,Budget USD,Actual USD\nJan,100000,93000\nFeb,80000,84000');
    await page.click('#board-apply');await page.selectOption('[data-y]','Actual USD');
    await page.click('[data-add=kpi]');await page.selectOption('[data-y] >> nth=1','Actual USD');
    assert.match(await page.locator('[data-plot]').last().innerText(),/84000/);
    await page.locator('[data-grip="1"]').dragTo(page.locator('[data-tile="0"]'));
    await page.click('#board-save');await page.click('nav [data-id=overview]');await page.click('nav [data-id=dashboards]');
    assert.equal(await page.locator('[data-type]').first().inputValue(),'kpi');
    console.log('Verified pressure library import and persistent custom dashboard mapping, drag and reorder.');
    const audit=await api(page.request,'audit');
    assert.equal(audit.rows.filter(r=>r.summary==='Automated PTA '+version).length,3);
    assert.deepEqual(errors,[]);
    console.log('Verified PTA installation from bundle and file, preview, persistence, role and CSRF guards, removal, audit, mobile Spanish layout, App Store download, project isolation, revisions and recovery.');
  } finally {
    if(browser) await browser.close();
    if(server && server.exitCode===null){const stopped=once(server,'exit');server.kill();await stopped;}
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});

// Exercise the worker, language and units, diagnostics, field case replay,
// rankings and an imported multi-rate test after reinstalling the add-on.
async function exercisePressureTest(page,models){
  const run=async method=>{
    await page.click('[data-run="'+method+'"]');
    await done();
  };
  async function done(){
    await page.waitForSelector('#apt-chart svg, #apt-status.warning',{timeout:90000});
    assert.equal(await page.locator('#apt-status.warning').count(),0,await page.locator('#apt-status').innerText());
  }
  const image=async name=>{
    if(process.env.PTA_SCREENSHOTS)await page.screenshot({path:path.join(process.env.PTA_SCREENSHOTS,name+'.png')});
  };
  page.on('pageerror',e=>console.error(e.message));
  await page.setViewportSize({width:1366,height:900});
  await page.selectOption('[data-language]','en');
  await page.click('nav [data-id=autoPTA]');
  await done();
  assert.ok(Math.abs(+(await page.inputValue('#apt-form [name=k]'))-12)<.001);
  await page.fill('#apt-form [name=k]','8');
  await run('screen');
  assert.equal(await page.locator('[data-rank]').count(),models.length);
  assert.equal(await page.inputValue('#apt-choice'),'radial');
  await image('screen');
  for(const tab of ['semi','residual','history','diagnostic']){
    await page.click('[data-view="'+tab+'"]');
    await page.waitForSelector('#apt-chart svg');
  }
  await page.click('[data-rank="1"] button');
  await page.click('[data-rank="0"] button');
  await page.selectOption('[data-language]','es');
  await page.selectOption('#unit-system','metric');
  assert.ok(Math.abs(+(await page.inputValue('#apt-form [name=p0]'))-310.264)<.01);
  await run('refine');
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>document.querySelector('aside').getBoundingClientRect().right<2);
  await image('pta-mobile');
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=window.innerWidth));
  await page.setViewportSize({width:1366,height:900});
  await page.selectOption('[data-language]','en');
  await page.selectOption('#unit-system','field');
  await page.click('[data-apt=save]');
  await page.fill('#panel [name=name]','Radial QA');
  await page.click('#panel button.primary');
  await page.waitForSelector('#panel',{state:'hidden'});
  await page.click('[data-apt=open]');
  await page.selectOption('#panel [name=caseId]',{index:0});
  await page.click('#panel button.primary');
  await page.waitForSelector('#panel',{state:'hidden'});
  await done();
  for (const mode of ['injection','falloff','buildup','history']){
    await page.selectOption('[name=aptMode]',mode);
    await done();
  }
  await page.fill('#apt-rates','0,240\n12,360\n24,0');
  await page.fill('#apt-form [name=k]','12');
  const rows='h,pressure\n1,4164.694\n3,4129.024\n6,4106.516\n12,4084.006\n14,3900.095\n20,3866.004\n24,3853.500\n30,4429.895';
  await page.setInputFiles('[data-file=samples]',{name:'bhp.csv',mimeType:'text/csv',buffer:Buffer.from(rows)});
  await page.waitForFunction(()=>document.querySelector('#apt-samples').value.includes('4429.895'));
  await run('fixed');
  assert.ok(Number(await page.locator('.apt-kpis strong').nth(2).innerText())<.001);
  await image('history');
  for(const kind of ['csv','json','svg']){
    const dl=page.waitForEvent('download');
    await page.click('[data-apt="'+kind+'"]');
    const file=await dl;
    assert.ok(file.suggestedFilename().endsWith('.'+kind));
    assert.ok(fs.statSync(await file.path()).size>300);
  }
  await page.setInputFiles('[data-file=samples]',{name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from('1,3900\n1,3800')});
  await page.waitForSelector('#apt-status.warning');
  assert.equal(await page.locator('#apt-chart').count(),0);
  assert.equal(await page.inputValue('#apt-samples'),rows);
  await page.fill('#apt-samples','1,3900\n1,3800');
  await page.click('[data-run=fixed]');
  await page.waitForSelector('#apt-status.warning');
  assert.equal(await page.locator('#apt-chart').count(),0);
  console.log('Verified 38 ranked models, all five modes, field case, metric, charts and exports.');
}
