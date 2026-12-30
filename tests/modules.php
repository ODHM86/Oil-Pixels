<?php
declare(strict_types=1);

// Run from the repository root with php tests/modules.php.
// The lifecycle checks use an in-memory database and never read installation credentials.
if (PHP_SAPI!=='cli') exit;
require_once __DIR__.'/../src/base.php';
require_once __DIR__.'/../src/Updates.php';
require_once __DIR__.'/../src/Modules.php';

function checkModule(bool $test,string $message): void {
    if (!$test) throw new RuntimeException($message);
}
function rejectsModule(callable $fn): void {
    try { $fn(); }
    catch (InvalidArgumentException) { return; }
    throw new RuntimeException('Invalid module accepted.');
}
// fail() normally sends a response and exits. Mark an early exit as a test failure.
$completed=false;
register_shutdown_function(function() use (&$completed) {
    if (!$completed) exit(1);
});

foreach ([
    '2^3^2'=>512, '-2^2'=>-4, '(-2)^2'=>4, '2^-2'=>.25, '2+8/4*2'=>6,
    'ln(exp(1))'=>1, '0.2e2 + .4E-1'=>20.04, 'min(7,max(2,4))'=>4,
    'sqrt(abs(-16)) + log10(100)'=>6, 'qo * gor / 1000'=>360
] as $script=>$answer) {
    $actual=ModuleExpression::run($script,['qo'=>400,'gor'=>900]);
    checkModule(abs($actual-$answer)<1e-10,'Incorrect result for '.$script);
}
foreach (['','2foo','2(2)','log10(0)','ln(-1)','0^-1','1/0','1e300*1e300','sqrt(-2)',
    '1+2)', 'min(4)', 'max(1,2,3)', 'x.y', 'unknown + 1', '2 +', 'value=1', 'x[0]',
    'custom(1)', '1; 2', 'abs(1,2)', '1e', str_repeat('-',101).'1', str_repeat(' ',401).'1'
] as $script) rejectsModule(fn()=>ModuleExpression::run($script,[]));

$cases=['production-check'=>[360,500,20],'well-drawdown'=>[700,1.2],'pore-volume'=>[44688195.936]];
foreach ($cases as $id=>$answers) {
    $raw=file_get_contents(__DIR__.'/../public/samples/'.$id.'.opmodule.json');
    $m=FieldModule::read($raw);
    checkModule($m['id']===$id,'Catalog/file mismatch.');
    $results=FieldModule::calculate($m);
    checkModule(count($answers)===count($results),'Wrong result count.');
    foreach ($answers as $i=>$value)
        checkModule(abs($results[$i]['value']-$value)<1e-6,'Wrong default result for '.$id);
    checkModule(!isset(FieldModule::summary($m)['outputs']),'Source included in public summary.');
}
$raw=file_get_contents(__DIR__.'/../public/samples/production-check.opmodule.json');
$m=FieldModule::read($raw);
// The 2.0 envelope declares provenance while the calculator remains formula/1.
$envelope=$m+['schema_version'=>'2.0.0','domains'=>['surveillance'],'unit_systems'=>['FIELD','METRIC'],
    'determinism'=>['engine'=>'oilpixels.formula/1','tolerance'=>1e-6]];
checkModule(FieldModule::read(json_encode($envelope))['domains']===['surveillance'],'Typed envelope.');
foreach (['domains'=>[],'unit_systems'=>['FIELD'],'determinism'=>['engine'=>'other','tolerance'=>1e-6]] as $key=>$value)
    rejectsModule(fn()=>FieldModule::read(json_encode([$key=>$value]+$envelope)));
$inputs=['qo'=>200,'qw'=>200,'gor'=>1200];
checkModule(array_column(FieldModule::calculate($m,$inputs),'value')===[240.0,400.0,50.0],'Manual calculation failed.');
rejectsModule(fn()=>FieldModule::calculate($m,[]));
rejectsModule(fn()=>FieldModule::calculate($m,['qo'=>0]+$inputs));
rejectsModule(fn()=>FieldModule::calculate($m,['x'=>1]+$inputs));
rejectsModule(fn()=>FieldModule::read(str_repeat(' ',24577)));
rejectsModule(fn()=>FieldModule::read('{'));
foreach ([
    ['version'=>'1.01.0'], ['id'=>'../module'], ['id'=>'bad_id'], ['sections'=>['invalid']],
    ['format'=>'other'], ['extra'=>1], ['outputs'=>[]], ['inputs'=>array_fill(0,17,$m['inputs'][0])],
    ['inputs'=>[['key'=>'constructor']+$m['inputs'][0]]], ['inputs'=>[['unit'=>'invalid']+$m['inputs'][0]]],
    ['inputs'=>[['min'=>'0']+$m['inputs'][0]]], ['inputs'=>[['max'=>0]+$m['inputs'][0]]],
    ['outputs'=>[['key'=>'qo']+$m['outputs'][0]]], ['outputs'=>[['formula'=>'wc+3']+$m['outputs'][0]]]
] as $change) {
    rejectsModule(fn()=>FieldModule::calculate(FieldModule::read(json_encode($change+$m,JSON_THROW_ON_ERROR))));
}
putenv('OILPIXELS_MODULE_CATALOG='.json_encode([
    ['name'=>'Valid','url'=>'https://example.org/catalog','sha256'=>str_repeat('a',64)],
    ['name'=>'Unpinned','url'=>'https://example.org/other'],
    ['name'=>'Insecure','url'=>'http://example.org','sha256'=>str_repeat('b',64)]
]));
checkModule(array_column(moduleOffers(),'name')===['Valid'],'Catalog configuration check failed.');
echo "Module parser, schema, catalog and example tests passed.\n";

if (in_array('sqlite',PDO::getAvailableDrivers(),true)) {
    $db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
    $db->exec('CREATE TABLE sf_modules(slug TEXT PRIMARY KEY, version TEXT, manifest TEXT, modified_by INTEGER, modified_at TEXT)');
    $db->exec('CREATE TABLE sf_installation(singleton INTEGER PRIMARY KEY, installer_id INTEGER)');
    $db->exec('INSERT INTO sf_installation VALUES(1,7)');
    $db->exec('CREATE TABLE sf_audit(user_id INTEGER, action TEXT, summary TEXT, changes TEXT)');
    $user=['id'=>8,'role'=>'viewer','guest'=>true];
    $catalog=moduleRequest(['op'=>'list']);
    checkModule(count($catalog['samples'])===3 && !$catalog['offers'],'Guest catalog filtering failed.');
    $run=['op'=>'run','id'=>$m['id'],'version'=>$m['version'],'values'=>$inputs];
    checkModule(moduleRequest($run+['sample'=>true])['results'][0]['value']===240.0,'Guest sample failed.');
    $user=['id'=>7,'role'=>'admin'];
    foreach (['1.0.0','1.0.1'] as $version) {
        // Legacy source must still calculate, and an Oil Pixels revision can replace it.
        $m['format']=$version==='1.0.0'?'stratafield.formula/1':'oilpixels.formula/1';
        $run['version']=$m['version']=$version;
        $data=['source'=>json_encode($m,JSON_THROW_ON_ERROR)];
        $data['expected']=hash('sha256',$data['source']);
        $info=moduleRequest(['op'=>'preview']+$data);
        checkModule($info['newer'] && $info['digest']===$data['expected'],'Invalid preview.');
        moduleRequest(['op'=>'install','confirm'=>true,'digest'=>$info['digest'],'previous'=>$info['previous']]+$data);
        checkModule(!moduleRequest(['op'=>'preview']+$data)['newer'],'Duplicate version accepted.');
        checkModule(moduleRequest(['op'=>'source','id'=>$m['id']])['source']===$data['source'],'Export mismatch.');
        checkModule(moduleRequest($run)['results'][2]['value']===50.0,'Installed script failed.');
        checkModule(count(moduleRequest(['op'=>'list'])['installed'])===1,'Invalid module count.');
    }
    moduleRequest(['op'=>'remove','id'=>$m['id'],'version'=>$version,'digest'=>$info['digest']]);
    checkModule(!moduleRequest(['op'=>'list'])['installed'],'Package not removed.');
    checkModule(count(allRows('SELECT * FROM sf_audit'))===3,'Expected an audit record per mutation.');
    echo "SQLite module lifecycle passed.\n";
} else echo "SQLite lifecycle skipped. Install pdo_sqlite to include this check.\n";
$completed=true;
