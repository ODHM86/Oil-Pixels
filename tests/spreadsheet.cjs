'use strict';
// End-to-end import test for PHP with PDO SQLite and Playwright Chromium.
// A disposable site binds only to the loopback interface. No supplied URL,
// credentials or installation database is read or modified.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'oilpixels-grid-'));
 const port=19000+crypto.randomInt(10000);
 const url='http://127.0.0.1:'+port+'/';
 let proc,b;
 try {
   for(const dir of ['src','public']) fs.cpSync(path.resolve(__dirname,'..',dir),path.join(tmp,dir),{recursive:true});
   fs.mkdirSync(path.join(tmp,'config'));
   fs.mkdirSync(path.join(tmp,'data'));
   fs.copyFileSync(path.resolve(__dirname,'../data/papers.csv'),path.join(tmp,'data/papers.csv'));
   const env={PATH:process.env.PATH,HOME:tmp,TMPDIR:tmp};
   proc=spawn('php',['-S','127.0.0.1:'+port,'-t','public'],{cwd:tmp,env,stdio:'ignore'});
   b=await chromium.launch();
   assert.equal(proc.exitCode,null);
   const p=await b.newPage({viewport:{width:1366,height:890}});
   p.setDefaultTimeout(6500);
   const err=[];
   p.on('pageerror',e=>err.push(e.message));
   const go=async n=>p.locator('nav [data-id="'+n+'"]').click();
   await p.goto(url);
   const info={name:'Installer',email:'test@example.org',password:crypto.randomBytes(18).toString('hex')};
   const initial=await p.request.post(url+'install.php',{headers:{'X-OilPixels':'1'},data:{
     step:'install',driver:'sqlite',token:fs.readFileSync(path.join(tmp,'config/install.key'),'utf8').trim(),
     sample:true,admin:info}});
   assert.ok(initial.ok(),await initial.text());
   await p.goto(url);
 await p.fill('[name=email]',info.email);await p.fill('[name=password]',info.password);await p.click('form button.primary');
 await p.waitForSelector('nav');
 await p.selectOption('[data-language]','en');
 await go('production');
 await p.click('[data-act="import"]');
 const well=await p.locator('#sheetWell option').nth(1).textContent();
 const file='Nombre del pozo,Fecha de producción,Petróleo (BPD),Qw (bbl/d),Gas (Mscf/d),Other,Filler\n'+Array.from({length:64},(_,i)=>[i===0?well:'',new Date(Date.UTC(2027,0,i+1)).toISOString().slice(0,10),200+i,i+1,0,456,789].join(',')).join('\n');
 await p.setInputFiles('#sheetFile',{name:'sample.csv',mimeType:'text/csv',buffer:Buffer.from(file)});
 await p.waitForSelector('[data-row="49"]');
 const map=async()=>p.locator('[data-map]').evaluateAll(l=>l.map(q=>q.value));
 assert.deepEqual(await map(),['well','day','oil','water','gas','','']);
 await p.selectOption('[data-map="2"]','');await p.click('[data-sheet=autoMap]');assert.equal((await map())[2],'oil');
 const cell=(i,j)=>p.locator('[data-row="'+i+'"][data-col="'+j+'"]');
 await cell(0,0).click();await p.locator('td.anchor .fill-handle').dblclick();assert.equal(await cell(49,0).inputValue(),well);
 await p.click('[data-sheet=next]');assert.equal(await cell(63,0).inputValue(),well);await p.click('[data-sheet=prev]');
 await cell(0,2).click();let src=await p.locator('td.anchor .fill-handle').boundingBox(),dest=await cell(4,2).boundingBox();
 await p.mouse.move(src.x+7,src.y+7);await p.mouse.down();await p.mouse.move(dest.x+15,dest.y+8,{steps:12});await p.mouse.up();
 assert.equal(await cell(4,2).inputValue(),'200');assert.equal(await cell(5,2).inputValue(),'205');await p.click('[data-sheet=undoSheet]');
 assert.equal(await cell(4,2).inputValue(),'204');
 await cell(2,2).click();await cell(5,3).click({modifiers:['Shift']});
 await p.keyboard.press('Delete');assert.equal(await cell(5,3).inputValue(),'');assert.equal(await cell(2,2).inputValue(),'');assert.equal(await cell(6,3).inputValue(),'7');
 await p.click('[data-sheet=undoSheet]');
 const col=i=>p.locator('[data-select-col="'+i+'"]');
 await col(4).click();await col(6).click({modifiers:[process.platform==='darwin'?'Meta':'Control']});p.once('dialog',d=>d.accept());await p.click('[data-sheet=deleteCols]');
 assert.deepEqual(await map(),['well','day','oil','water','']);
 await col(2).click();await col(3).click({modifiers:['Shift']});await p.click('[data-sheet=clearCells]');assert.equal(await cell(1,2).inputValue(),'');await p.click('[data-sheet=undoSheet]');
 await p.selectOption('[data-language]','es');await cell(2,2).click();
 await p.click('[data-sheet=preview]');await p.waitForSelector('[data-sheet=commit]');
 await cell(0,2).fill('201');assert.ok(await p.locator('[data-sheet=commit]').isHidden());
 await p.click('[data-sheet=preview]');
 await p.click('[data-sheet=commit]');await p.waitForSelector('[data-act=import]');
 const res=await p.evaluate(async()=>api('production',{start:'2027-01-01',end:'2027-03-05',field:db.field,export:true}));
 assert.equal(res.rows.length,64);assert.ok(res.rows.every(r=>r.gas===null));assert.equal(res.total.gas,null);
 console.log('Verified field CSV, auto mapping, fill, drag, range clear/undo, noncontiguous column delete, 64 null gas reports.');
 assert.deepEqual(err,[]);
 } finally {
   if(b)await b.close();
   if(proc && proc.exitCode===null){const stopped=once(proc,'exit');proc.kill();await stopped;}
   fs.rmSync(tmp,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
