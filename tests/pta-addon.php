<?php
declare(strict_types=1);

// No live installation configuration or keys are required for the model-pack checks.
if (PHP_SAPI!=='cli') exit;
require_once __DIR__.'/../src/base.php';
require_once __DIR__.'/../src/Modules.php';

function checkPTA(bool $ok,string $message): void {
    if (!$ok) throw new RuntimeException($message);
}
function rejectPTA(callable $call): void {
    try { $call(); }
    catch (InvalidArgumentException) { return; }
    throw new RuntimeException('Expected rejection.');
}
$raw=file_get_contents(__DIR__.'/../public/samples/automated-pta.opmodule.json');
$pack=PtaAddon::read($raw);
checkPTA($pack['format']==='oilpixels.pta/1' && $pack['id']==='automated-pta','Check the package type.');
checkPTA($pack['unit_systems']===['FIELD','METRIC'],'Check the declared display systems.');
checkPTA(count($pack['models'])===count(array_unique($pack['models'])) && count($pack['models'])>=30,'Check model inventory.');
rejectPTA(fn()=>PtaAddon::read($raw." "));
rejectPTA(fn()=>PtaAddon::read(str_replace('radial','unsupported',$raw)));
rejectPTA(fn()=>PtaAddon::read(str_repeat('x',24577)));
rejectPTA(fn()=>PtaAddon::read([]));
rejectPTA(fn()=>FieldModule::slug(PtaAddon::SLOT));
rejectPTA(fn()=>FieldModule::read($raw));
echo "Verified PTA manifest, digest, model inventory and formula isolation.\n";

if (!in_array('sqlite',PDO::getAvailableDrivers(),true)) {
    echo "In-memory checks skipped. Install pdo_sqlite to include them.\n";
    exit;
}
$db=portableConnection(true);
installPortableSchema();
$user=['id'=>3,'role'=>'viewer'];
checkPTA(!PtaAddon::status()['installed'],'Unexpected active pack.');
query('INSERT INTO sf_modules(slug,version,manifest,modified_by,modified_at) VALUES(?,?,?,?,?)',
    [PtaAddon::SLOT,$pack['version'],$raw,1,'2026-01-01 00:00:00']);
checkPTA(PtaAddon::status()['models']===$pack['models'],'Stored model list changed.');
checkPTA(moduleRequest(['op'=>'list'])['installed']===[],'The formula library read a non-formula.');
query('UPDATE sf_modules SET version=? WHERE slug=?',['0.0.0',PtaAddon::SLOT]);
checkPTA(!PtaAddon::status()['installed'],'Inconsistent stored version enabled.');
query('UPDATE sf_modules SET version=?, manifest=? WHERE slug=?',[$pack['version'],'{}',PtaAddon::SLOT]);
$state=PtaAddon::status();
checkPTA(!$state['installed'] && $state['recorded'] && $state['models']===[],'Modified pack enabled.');
echo "Verified inactive, active and incompatible PTA status.\n";
