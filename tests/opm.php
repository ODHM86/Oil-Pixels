<?php
declare(strict_types=1);
// Offline tests need only PDO SQLite. --flow additionally runs real Linux OPM.
require __DIR__.'/../src/OPMWorker.php';
function check(bool $ok,string $label): void { if (!$ok) throw new RuntimeException($label); }
function rejected(callable $fn): void {
    try { $fn(); } catch (InvalidArgumentException|DomainException $e) { return; }
    throw new RuntimeException('Invalid OPM request was accepted.');
}
// Exercise the handler with the same authorization inputs as the main API.
function fail(string $error,int $status): never { throw new DomainException($error,$status); }
function choice(string $value,array $choices,string $name): string {
    if (!in_array($value,$choices,true)) throw new InvalidArgumentException($name);
    return $value;
}
function installerId(): int { return 1; }
function one(string $query,array $params): ?array {return $params===[7]?['id'=>7]:null;}
function audit(string $action,string $label): void { global $events; $events[]=[$action,$label]; }

$flat=fn($v)=>array_fill(0,100,$v);
$model=['nx'=>10,'ny'=>10,'nz'=>1,'dx'=>50,'dy'=>50,'tops'=>$flat(2000),'dz'=>$flat(10),
    'phi'=>$flat(.2),'perm'=>$flat(100),'sw'=>$flat(.25),'kvkh'=>.1,'initial'=>250,'producer'=>200,
    'injector'=>300,'muo'=>2,'muw'=>.5,'days'=>365,'steps'=>24];
$web=['field'=>7,'model'=>$model];
$deck=OpmDeck::build($model);
$grid=OpmDeck::grid($model);
check(str_contains($grid,"SPECGRID\n 10 10 1 1 F /") && str_contains($grid,'ZCORN') && str_contains($grid,'100*1 /'),'GRDECL');
$sample=__DIR__.'/../public/samples/opm-waterflood.json';
if (is_file($sample)) check(hash('sha256',$deck)===json_decode(file_get_contents($sample),true)['digest'],'Reference deck checksum');
check(str_contains($deck,"DIMENS\n 10 10 1 /") && !str_contains($deck,'INCLUDE'),'Grid');
foreach ([['phi'=>[]],['sw'=>$flat(1.1)],['dx'=>INF],['muo'=>"2 /\nINCLUDE"],['days'=>0],
          ['steps'=>1.5],['injector'=>100],['nz'=>10],['extra'=>1],['perm'=>$flat('1')]] as $bad)
    rejected(fn()=>OpmDeck::build($bad+$model));
$dir=sys_get_temp_dir().'/opm-test-'.bin2hex(random_bytes(12));
mkdir($dir,0700);
putenv('OILPIXELS_OPM_DIR='.$dir);
try {
    foreach ([['role'=>'viewer','id'=>1],['role'=>'admin','id'=>2],['role'=>'engineer','guest'=>true,'id'=>1]] as $user) {
        check(opmRequest(['task'=>'deck']+$web)['deck']===$deck,'Read-only download');
        foreach (['run','status'] as $task) rejected(fn()=>opmRequest(['task'=>$task]+$web));
    }
    $user=['id'=>3,'role'=>'engineer'];
    rejected(fn()=>opmRequest(['task'=>'run']+$web)); // Offline.
    $q=OpmQueue::connect(true);
    check(!OpmWorker::cycle($q,'/usr/bin/flow') && OpmQueue::online($q),'Worker pulse');
    $job=opmRequest(['task'=>'run']+$web)['job'];
    check(count($events)===1 && $job['digest']===hash('sha256',$deck),'Job identity');
    rejected(fn()=>opmRequest(['task'=>'run']+$web)); // No duplicate unfinished runs.
    check(!OpmQueue::read($q,1,7,$job['id']) && !OpmQueue::read($q,3,8,$job['id']),'Private result');
    if (in_array('--flow',$argv,true)) {
        $flow=getenv('OILPIXELS_FLOW')?:'/usr/bin/flow';
        check(OpmWorker::cycle($q,$flow),'Worker consumption');
        $record=OpmQueue::read($q,3,7,$job['id']);
        check($record['state']==='done','Real OPM run');
        $rows=$record['result'];
        $last=end($rows);
        check(abs($last['TIME']-365)<0.001 && abs($last['FPR']-256.867)<1 && abs($last['FOPT']-29080.51)<500,'Waterflood reference');
        printf("Flow: %d timesteps, %.4f bara, %.2f Sm3 oil.\n",count($rows),$last['FPR'],$last['FOPT']);
    }
    $q->exec('UPDATE jobs SET submitted=0');
    check(!OpmQueue::read($q,3,7,$job['id']),'Job expiration');
    // Small unformatted summary fixture tests the decoder without Flow.
    $block=fn($data)=>pack('N',strlen($data)).$data.pack('N',strlen($data));
    $vector=fn($name,$type,$count,$data)=>$block(pack('a8Na4',str_pad($name,8),$count,$type)).$block($data);
    $chars=fn($values)=>implode('',array_map(fn($v)=>str_pad($v,8),$values));
    $base=$dir.'/CHECK';
    file_put_contents($base.'.SMSPEC',$vector('KEYWORDS','CHAR',8,$chars(array_keys(OpmSummary::UNITS))).
        $vector('UNITS','CHAR',8,$chars(array_values(OpmSummary::UNITS))));
    file_put_contents($base.'.UNSMRY',$vector('PARAMS','REAL',8,pack('G*',1,250,5,5,4,4,9,9)));
    check(OpmSummary::read($base,1)[0]['FPR']===250.0,'Summary decoding');
    try { OpmSummary::read($base,2); throw new LogicException('Truncation undetected'); }
    catch (RuntimeException $e) { check(str_contains($e->getMessage(),'Incomplete'),'Duration'); }
    echo "OPM deck, role, queue, ownership and summary tests passed.\n";
} finally {
    unset($q);
    foreach (new FilesystemIterator($dir) as $entry) unlink($entry->getPathname());
    rmdir($dir);
}
