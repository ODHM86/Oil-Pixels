<?php
declare(strict_types=1);

// Offline migration and journal checks. No installed config, locks or records.
require_once __DIR__.'/../src/base.php';
require_once __DIR__.'/../src/setup.php';
require_once __DIR__.'/../src/Bulk.php';
require_once __DIR__.'/../src/operations.php';

function gasCheck(bool $valid,string $label): void {
    if (!$valid) throw new RuntimeException($label);
}
function gasWrite(callable $action): void {
    global $db;
    $db->beginTransaction();
    try {
        $action();
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
}
function gasRequired(): bool {
    return (bool)array_column(allRows('PRAGMA table_info(sf_production)'),'notnull','name')['gas'];
}

$user=['id'=>1,'role'=>'admin','csrf'=>'test'];
$db=portableConnection(true);
installPortableSchema();
gasCheck(!gasRequired(),'Fresh install requires gas');
$ddl=file_get_contents(__DIR__.'/../src/portable.sql');
$old=str_replace('gas REAL NULL','gas REAL NOT NULL',$ddl);
foreach ([true,false] as $empty) {
    $db=portableConnection(true);
    $db->exec($old);
    $db->exec("INSERT INTO sf_users(name,email,password_hash,role) VALUES('Installer','i@example.org','!','admin');
        INSERT INTO sf_fields(name,basin) VALUES('QA','B');
        INSERT INTO sf_wells(field_id,name,status,lift,tvd,md,tubing_id,api,gas_sg,temp_f,pr,pi,rsb)
        VALUES(1,'A','Producing','ESP',1200,1400,3,30,.7,140,2400,2,300),
              (1,'B','Producing','ESP',1200,1400,3,30,.7,140,2400,2,300);
        INSERT INTO sf_production(well_id,day,oil,gas,water,hours,notes,updated_by,updated_at,version)
        VALUES(1,'2024-01-01',10,0,12,22,'reported zero',1,'2024-01-02 00:00:00',5),
              (2,'2024-01-01',10,2.125,4,24,'prior gas',1,'2024-01-03 00:00:00',2),
              (2,'2024-01-02',10,3,4,24,'undone',1,'2024-01-04 00:00:00',1);
        DELETE FROM sf_production WHERE id=3;
        INSERT INTO sf_installation(singleton,installer_id) VALUES(1,1);
        INSERT INTO sf_migrations(version) VALUES('1.2.0'),('1.3.0')");
    populateAssets();
    if ($empty) $db->exec('DELETE FROM sf_production');
    $before=allRows('SELECT * FROM sf_production ORDER BY id');
    gasCheck(gasRequired() && !platformReady(),'Legacy workspace did not require an upgrade');
    prepareProductionSchema();
    gasCheck(!gasRequired(),'Column still required after migration');
    $db->rollBack();
    gasCheck(gasRequired() && allRows('SELECT * FROM sf_production ORDER BY id')===$before,'Interrupted migration lost data');
    prepareProductionSchema();
    registerPlatform($user['id']);
    $db->commit();
    gasCheck(platformReady() && installerId()===1 && !gasRequired(),'Migration marker or installer lost');
    gasCheck(allRows('SELECT * FROM sf_production ORDER BY id')===$before,'Report values, revision or timestamp changed');
    gasCheck((int)one("SELECT seq FROM sqlite_sequence WHERE name='sf_production'")['seq']===3,'Reused deleted report IDs');
    gasCheck((int)one("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('ix_production_day','sf_production_stamp')")['n']===2,
        'Missing production index or timestamp trigger');
    gasCheck(!one('PRAGMA foreign_key_check'),'Invalid foreign key after migration');
}

$day='2024-01-02';
$window=['field'=>1,'start'=>$day,'end'=>$day];
$base=['day'=>$day,'well_id'=>1,'oil'=>100,'water'=>15,'hours'=>24];
gasWrite(fn()=>writeProduction($base));
$report=one('SELECT * FROM sf_production WHERE well_id=1 AND day=?',[$day]);
gasCheck($report['id']===4 && $report['gas']===null,'Blank editor gas became zero');
$edit=['id'=>4,'version'=>1]+$base;
gasWrite(fn()=>writeProduction(['gor'=>500]+$edit));
gasCheck((float)production($window)['total']['gas']===50.0,'GOR derivation');
gasWrite(fn()=>writeProduction(['version'=>2,'oil'=>80,'gas'=>'  ']+$edit));
gasCheck((float)production($window)['total']['gas']===50.0,'Blank correction lost prior gas');
$batch=['field'=>1,'kind'=>'production','policy'=>'upsert',
    'rows'=>[['well_id'=>2,'gas'=>'']+$base,['gas'=>null,'oil'=>110]+$base]];
bulkCommit($batch+['token'=>bulkPreview($batch)['token']]);
$group=production($window);
gasCheck($group['total']['gas']===null && $group['series'][0]['gas']===null && $group['total']['oil']==210,
    'Mixed gas group returned a partial total');
gasCheck(dashboard(['field'=>1,'days'=>1])['series'][0]['gas']===null,'Dashboard gas coverage');
gasCheck(production($window+['export'=>true])['rows'][1]['gas']===null,'Export flattened unknown gas');
gasCheck((float)production($window+['well'=>1])['total']['gas']===50.0,'Well-only summary');
$batch['rows']=[['well_id'=>2,'day'=>$day,'qg'=>0]];
bulkCommit($batch+['token'=>bulkPreview($batch)['token']]);
gasCheck((float)production($window)['total']['gas']===50.0,'Explicit zero should complete a group');
gasWrite(fn()=>undoLatest(latestUndo()));
gasCheck(production($window)['total']['gas']===null,'Undo lost missing gas');
gasCheck(!bulkPreview(array_replace($batch,['rows'=>[['gas'=>1,'gor'=>500]+$base]]))['ok'],'Accepted inconsistent gas and GOR');
echo "Passed nullable gas migration, rollback, sequence, journal, summary, sheet and editor checks.\n";
