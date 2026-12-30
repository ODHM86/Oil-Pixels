<?php
declare(strict_types=1);
require __DIR__.'/../src/base.php';
require __DIR__.'/../src/Bulk.php';
require __DIR__.'/../src/setup.php';

$checks=0;
function expectBulk(bool $valid,string $message): void {
    global $checks;
    if (!$valid) throw new RuntimeException($message);
    ++$checks;
}
function rejectBulk(callable $call,string $message): void {
    try { $call(); }
    catch (InvalidArgumentException $e) { expectBulk(true,$message); return; }
    throw new RuntimeException($message);
}

$first=bulkProduction(['oil'=>100,'wcut'=>20,'gor'=>750],null);
expectBulk($first===['oil'=>100.0,'gas'=>75.0,'water'=>25.0,'hours'=>24.0,'whp'=>null,'notes'=>''],'Derived water, gas and defaults');
$old=['hours'=>17,'whp'=>'210.200','notes'=>'Keep']+$first;
$changed=bulkProduction(['oil'=>120,'whp'=>'','notes'=>null,'water'=>'  '],$old);
expectBulk($changed['oil']===120.0 && $changed['whp']===210.2 && $changed['notes']==='Keep' &&
    $changed['hours']===17.0 && $changed['water']===25.0 && $changed['gas']===75.0,'Blank and omitted cells preserve existing data');
expectBulk(bulkProduction(['wcut'=>50],$old)['water']===100.0,'Derive water from stored oil');
expectBulk(bulkProduction(['gor'=>500],$old)['gas']===50.0,'Derive gas from stored oil');
foreach ([[],['gas'=>' '],['gas'=>null],['qg'=>'','gor'=>null]] as $blank) {
    $input=$blank+['oil'=>100,'water'=>20];
    expectBulk(bulkProduction($input,null)['gas']===null,'Absent gas stays unknown for a new report');
    expectBulk(bulkProduction($input,$old)['gas']===75.0,'Absent gas preserves the prior value');
}
expectBulk(bulkProduction(['qg'=>0],$old)['gas']===0.0,'qg accepts measured zero');
expectBulk(bulkProduction(['qg'=>'0.001','gas'=>''],$old)['gas']===.001,'qg is measured in Mscf');
expectBulk(bulkProduction(['gas'=>'','gor'=>'0'],$old)['gas']===0.0,'Zero GOR derives zero gas');
rejectBulk(fn()=>bulkProduction(['qg'=>10,'gas'=>5],$old),'Conflicting gas aliases accepted');
expectBulk(bulkProduction(['wcut'=>20.01,'gor'=>750.5]+$first,null)===$first,'Allow rounding in redundant ratios');
expectBulk(bulkProduction(['oil'=>0,'water'=>42,'gas'=>0,'wcut'=>100],null)['water']===42.0,'Pure water with measured amount');
expectBulk(bulkProduction(['oil'=>0,'water'=>0,'gas'=>0,'hours'=>0],null)['hours']===0.0,'Shut-in day');
foreach ([
    ['oil'=>-1],['hours'=>25],['hours'=>0],['whp'=>0],['whp'=>INF],['wcut'=>19],['gor'=>800],
    ['oil'=>0,'gor'=>0],['oil'=>0,'water'=>0,'wcut'=>0],['wcut'=>100],['gas'=>'1,000'],['notes'=>[]],
    ['water'=>true],['gas'=>NAN],['gor'=>-1],['oil'=>1e10],['whp'=>-1],['qo'=>1]
] as $bad) rejectBulk(fn()=>bulkProduction($bad+$first,null),'Bad production accepted');
foreach ([['oil'=>1,'gas'=>1],['gas'=>1,'water'=>1],['oil'=>1,'gas'=>1,'wcut'=>100],[]] as $bad)
    rejectBulk(fn()=>bulkProduction($bad,null),'Incomplete production accepted');

$units=bulkUnits(['gr'=>'API','RHOB'=>'g/cm³','sp'=>'mV']);
$readings=bulkReadings(['values'=>['gr'=>0,'RHOB'=>null,'SP'=>-31]],$units,['SP'=>'mV']);
expectBulk($readings===['GR'=>0.0,'SP'=>-31.0],'Zero, negative and blank log measurements');
foreach ([['gr'=>null],['gr'=>''],['GR'=>'API','gr'=>'API'],['0'=>'API'],['bad name'=>'1'],[]] as $bad)
    rejectBulk(fn()=>bulkUnits($bad),'Invalid curve map accepted');
foreach ([['SP'=>-1],['gr'=>'NA'],['GR'=>10,'gr'=>22],['TOC'=>20],['GR'=>null],['GR'=>INF]] as $bad)
    rejectBulk(fn()=>bulkReadings(['values'=>$bad],$units,['SP'=>'V']),'Invalid readings accepted');
foreach ([true,1.5,'1e0','1.0',[],0,-1] as $bad) rejectBulk(fn()=>bulkInteger($bad,'ID'),'Invalid ID accepted');

foreach (['5.7.44-48'=>false,'8.0.18'=>false,'8.0.19'=>true,'8.4.0'=>true,'10.11.11-MariaDB'=>false] as $version=>$alias) {
    $mode=parseDatabaseVersion($version)['rowAlias'];
    $sql=bulkInsertSql('sf_log_samples',['well_id','log_name','depth','readings'],2,['readings'],$mode);
    $expected=$alias?' AS incoming ON DUPLICATE KEY UPDATE readings=incoming.readings':' ON DUPLICATE KEY UPDATE readings=VALUES(readings)';
    expectBulk(str_ends_with($sql,'(?,?,?,?),(?,?,?,?)'.$expected.',version=sf_log_samples.version+1'),"Unexpected update syntax on $version");
    $insert=bulkInsertSql('sf_log_samples',['well_id','log_name','depth','readings'],2,[],$mode);
    expectBulk(!str_contains($insert,'UPDATE'),"Create-only import can overwrite data on $version");
}
echo "Passed $checks bulk validation checks.\n";
