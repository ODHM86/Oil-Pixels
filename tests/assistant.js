'use strict';
// Exercise the local text adapter with a stub. No model downloads or network calls.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const context=vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(__dirname+'/../public/assets/assistant.js','utf8'),context);
const {checkProposal,namedValues,interpretLocally}=context;
const fields=[{key:'pr',label:'Reservoir pressure',unit:'psia',min:100,max:8000}];
const convert=()=>({unit:'bara',base:x=>x/0.06894757293168,show:x=>x*0.06894757293168});
const check=entry=>checkProposal(entry,fields,convert);
const parsed=check(namedValues('pr=206.84271879504'));
assert.ok(Math.abs(parsed.pr-3000)<1e-7);
for(const text of ['pr=3e500','pr=150,pr=170','x=3','pr=5','pr=6+5','__proto__=3','pr=100 psia','pr=',''])
  assert.throws(()=>check(namedValues(text)));
for(const invalid of [null,[],{}, {pr:'3300'}, {pr:NaN},{pr:Infinity},{pr:100,sql:42}])
  assert.throws(()=>check(invalid));
(async()=>{
  await assert.rejects(interpretLocally('100 bar',fields,convert),/no compatible/);
  let destroyed=false;
  context.window.LanguageModel={
    availability:async()=>'available',
    create:async()=>({
      prompt:async(text,opt)=>{
        assert.equal(opt.responseConstraint.additionalProperties,false);
        assert.deepEqual(Object.keys(opt.responseConstraint.properties),['pr']);
        return '{"pr":206.84271879504}';
      },
      destroy(){destroyed=true;}
    })
  };
  assert.equal(check(await interpretLocally('Reservoir pressure of 206.84271879504 bara',fields,convert)).pr,parsed.pr);
  assert.ok(destroyed);
  console.log('Assistant named inputs, metric conversion, invalid proposals and local model adapter passed.');
})().catch(err=>{console.error(err);process.exitCode=1;});