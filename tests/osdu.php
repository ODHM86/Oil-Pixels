<?php
declare(strict_types=1);

// Integration checks on an empty, in-memory installation. No tenant contact.
require_once __DIR__.'/../tools/osdu.php';
function checkOsdu(bool $condition,string $what): void {
    if (!$condition) throw new RuntimeException($what);
}
function rejectsOsdu(callable $fn,string $why): void {
    try { $fn(); }
    catch (InvalidArgumentException|RuntimeException $e) {
        checkOsdu(str_contains($e->getMessage(),$why),$e->getMessage());
        return;
    }
    throw new RuntimeException('Expected rejection of '.$why);
}
$db=portableConnection(true);
installPortableSchema();
$db->exec("INSERT INTO sf_users (name,email,password_hash,role) VALUES ('Engineer','a@example.org','!','engineer');
    INSERT INTO sf_fields (name,basin) VALUES ('North','B'),('Excluded','B');
    INSERT INTO sf_wells (field_id,name,status,lift,tvd,md,tubing_id,api,gas_sg,temp_f,pr,pi,rsb)
    VALUES (1,'West','Producing','ESP',1200,1300,3,32,.7,130,2400,2,350),
           (1,'East','Producing','ESP',1200,1300,3,32,.7,130,2400,2,350),
           (2,'Elsewhere','Producing','ESP',1200,1300,3,32,.7,130,2400,2,350);
    INSERT INTO sf_production (well_id,day,oil,gas,water,hours,whp,updated_by,notes)
    VALUES (1,'2026-03-02',100,NULL,10,24,NULL,1,'private note'),
           (1,'2026-03-01',400,360,100,12,1234,1,'private note'),
           (1,'2026-03-03',200,300,100,24,900,1,'outside date'),
           (2,'2026-03-02',0,0,0,0,NULL,1,'idle'),
           (3,'2026-03-02',600,300,100,24,1700,1,'outside field')");
$db->exec('PRAGMA query_only=ON');
$base=OsduDaily::example();
$export=new OsduDaily($base);
$from='2026-03-01'; $to='2026-03-02';
$output=sys_get_temp_dir().'/osdu-'.bin2hex(random_bytes(12)).'.json';
try {
    $n=$export->write($export->reports($db,$from,$to),$output);
    checkOsdu($n===3,'Inclusive interval and field scope');
    $raw=file_get_contents($output);
    $rows=json_decode($raw,true,16,JSON_THROW_ON_ERROR);
    checkOsdu(!str_contains($raw,'private note') && !str_contains($raw,'updated_by'),'Unmapped attributes excluded');
    [$a,$b,$c]=$rows;
    checkOsdu($a['data']['ReportDate']===$from && $b['data']['ReportDate']===$to,'Report order');
    checkOsdu($a['data']['OilVolume']+$b['data']['OilVolume']===500,'Daily totals');
    checkOsdu($a['data']['GasVolume']*1000===360000,'Gas scale');
    checkOsdu(array_key_exists('GasVolume',$b['data']) && $b['data']['GasVolume']===null
        && $c['data']['GasVolume']===0,'Unknown gas and measured zero stay distinct');
    checkOsdu($b['data']['MappingVersion']===2 && $export->schema()['properties']['GasVolume']['type']===['number','null'],
        'Nullable gas v2 schema');
    checkOsdu($a['data']['ProducingHours']===12 && $b['data']['WellheadPressure']===null,'Hours and null pressure');
    checkOsdu($c['data']['WellID']===$base['wells'][2] && $c['data']['ProducingHours']===0,'Zero-volume report');
    checkOsdu($a['acl']===$base['acl'] && $a['legal']===$base['legal'],'Tenant rights');
    checkOsdu(count(array_unique(array_column($rows,'id')))===3,'Unique records per well and day');
    checkOsdu(preg_match('/^example:DailyProduction:[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D',$a['id'])===1,'Stable UUIDv5');
    $reports=iterator_to_array($export->reports($db,$from,$to));
    $corrected=array_replace($reports[0],['oil'=>390,'report_version'=>2,'well_name'=>'Renamed']);
    checkOsdu($export->record($corrected)['id']===$a['id'],'Correction retains ID');
    $metric=new OsduDaily(array_replace($base,['units'=>'metric','rename'=>['OilVolume'=>'Oil']]));
    $record=$metric->record($reports[0]);
    $data=$record['data'];
    checkOsdu(abs($data['Oil']-400*.158987294928)<1e-9 && $data['Units']['Oil']==='m³','Metric oil');
    checkOsdu(abs($data['GasVolume']-360*28.316846592)<1e-9 && abs($data['WellheadPressure']-1234*.06894757293168)<1e-9,'Metric gas and pressure');
    checkOsdu($metric->schema()['required']===array_keys($data) && $metric->schema()['properties']['Units']['const']===$data['Units'],'Tenant schema');
    $renamed=new OsduDaily(array_replace($base,['units'=>'metric','rename'=>['GasVolume'=>'ReportedGas']]));
    $missing=$renamed->record($reports[1])['data'];
    checkOsdu($missing['ReportedGas']===null && $missing['Units']['ReportedGas']==='Sm³'
        && $renamed->schema()['properties']['ReportedGas']['type']===['number','null'],'Metric null and gas rename');
    rejectsOsdu(fn()=>$export->write($reports,$output),'new file');
    checkOsdu(file_get_contents($output)===$raw,'Existing file preserved');
    unlink($output);
    $legacy=new OsduDaily(array_replace($base,['mappingVersion'=>1,'kind'=>'example:wks:DailyProduction:1.0.0']));
    checkOsdu($legacy->schema()['properties']['GasVolume']['type']==='number'
        && $legacy->schema()['properties']['MappingVersion']['const']===1,'Existing tenant schema preserved');
    checkOsdu($legacy->record($reports[0])['id']===$a['id']
        && $legacy->record($reports[2])['data']['GasVolume']===0.0,'Legacy numeric exports and stable record IDs');
    rejectsOsdu(fn()=>$legacy->write($reports,$output),'mappingVersion 2');
    checkOsdu(!file_exists($output),'No partial legacy file on missing gas');
    $incomplete=new OsduDaily(array_replace($base,['wells'=>[1=>$base['wells'][1]]]));
    rejectsOsdu(fn()=>$incomplete->write($reports,$output),'Missing field or well');
    checkOsdu(!file_exists($output),'Incomplete output removed');
    rejectsOsdu(fn()=>$export->write($export->reports($db,$to,$from),$output),'End date');
    rejectsOsdu(fn()=>$export->write([],$output),'No reports');
    rejectsOsdu(fn()=>$export->write($reports,__DIR__.'/../public/osdu-test.json'),'outside public');
    foreach ([
        [['mappingVersion'=>3],'mappingVersion'],[['kind'=>'osdu:wks:MissingVersion'],'versioned kind'],
        [['acl'=>['owners'=>[],'viewers'=>[]]],'owners'],[['partition'=>'another'],'reference'],
        [['legal'=>['legaltags'=>['tag'],'otherRelevantDataCountries'=>['NO']]],'otherRelevantDataCountries'],
        [['rename'=>['ReportDate'=>'OilVolume']],'unique'],[['wells'=>[1=>$base['wells'][1],2=>$base['wells'][1]]],'Duplicate'],
    ] as [$change,$message]) rejectsOsdu(fn()=>new OsduDaily(array_replace($base,$change)),$message);
} finally {
    if (file_exists($output)) unlink($output);
}
echo "OSDU local export passed for scope, totals, schema, mapping, permissions, units, corrections and failure cleanup.\n";
