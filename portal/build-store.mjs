// Generate a single, offline HTML artifact. No build dependencies beyond Node.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const file = path => new URL(path,import.meta.url);
const read = path => readFileSync(file(path),'utf8');
const hash = data => createHash('sha256').update(data).digest('hex');
const release = read('../src/version.php').match(/OILPIXELS_VERSION\s*=\s*'([\d.]+)'/)[1];
const approved = read('../src/PtaAddon.php').match(/APPROVED_SHA256\s*=\s*'([a-f0-9]{64})'/)[1];
// Parse only the string table in hub.js. Never run the browser application during the build.
const source = read('../public/assets/hub.js').match(/const\s+opCatalog\s*=\s*(\[[\s\S]*?\n\]);/)[1];
const rows = JSON.parse(source.replace(/'([^'\\]*)'/g,(_,s)=>JSON.stringify(s)));
assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
const pro = new Set(['eos-pvt-lab','ml-anomaly-watch','ops-dashboard-studio','econ-valuation']);
const catalog = rows.map(([id,name,domain,destination,kind,outputs])=>{
  assert.match(id,/^[a-z0-9-]+$/);
  assert.ok(['core','CLI','worker','formula','extension'].includes(kind));
  const installable = kind==='formula'||kind==='extension';
  const raw = installable ? readFileSync(file('../public/samples/'+id+'.opmodule.json')) : null;
  const spec = raw && JSON.parse(raw.toString('utf8'));
  if (spec) assert.equal(spec.id,id);
  if (id==='automated-pta') assert.equal(hash(raw),approved,'Automated PTA does not match the approved release bytes');
  // Keep manifest and study bundle fields compatible with openStore() in hub.js.
  const manifest = kind==='extension' ? {...spec,license:'Apache-2.0'} : {
    schema_version:'2.0.0',id,version:spec?.version||release,domains:[domain],kind,
    license:kind==='worker'?'external':pro.has(id)?'Pro prototype':'Apache-2.0',
    unit_systems:['FIELD','METRIC'],inputs:spec?.inputs||[{schema:destination,version:release}],
    outputs:spec?.outputs||outputs.split(','),determinism:{engine:kind==='formula'?'oilpixels.formula/1':id,tolerance:1e-6}
  };
  // Base64 keeps original whitespace and final newlines intact even on Windows.
  const bytes = raw || Buffer.from(JSON.stringify(manifest,null,2)+'\n');
  return {id,name,domain,kind,manifest,bytes:bytes.toString('base64'),sha256:hash(bytes),
    filename:id+(raw?'.opmodule.json':'.manifest.json')};
});
assert.ok(catalog.some(x=>x.id==='automated-pta'));
const data = JSON.stringify({release,catalog}).replaceAll('<','\\u003c');
const html = read('store.template.html')
  .replace('@@LOGO@@',()=>read('../public/assets/oil-pixels-dark.svg').trim())
  .replace('@@MARK@@',()=>readFileSync(file('../public/assets/mark.svg')).toString('base64'))
  .replace('@@DATA@@',()=>data);
const output = 'oil-pixels-app-store-v3.html';
if (process.argv.includes('--check')) assert.equal(read(output),html,'Rebuild the standalone catalog');
else writeFileSync(file(output),html);
console.log(release,catalog.length,'entries,',Buffer.byteLength(html),'bytes, SHA-256',hash(html));
