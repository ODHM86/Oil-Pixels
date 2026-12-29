<?php
declare(strict_types=1);

// php tests/production13.php uses an ephemeral in-memory workspace.
require_once __DIR__.'/../src/base.php';
require_once __DIR__.'/../src/Portable.php';
require_once __DIR__.'/../src/Assets.php';
require_once __DIR__.'/../src/Bulk.php';
require_once __DIR__.'/../src/operations.php';

function expect13(bool $good,string $message): void {
    if (!$good) throw new RuntimeException($message);
}
function write13(callable $fn): mixed {
    global $db;
    $db->beginTransaction();
    try {
        $result=$fn();
        $db->commit();
        return $result;
    } catch (Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        throw $error;
    }
}
function reject13(callable $fn,string $reason): void {
    try { write13($fn); }
    catch (InvalidArgumentException $error) {
        expect13(str_contains($error->getMessage(),$reason),$error->getMessage());
        return;
    }
    throw new RuntimeException("Expected rejection due to $reason.");
}
function undo13(): void { write13(fn()=>undoLatest(['id'=>latestUndo()['id']])); }

$db=portableConnection(true);
installPortableSchema();
query("INSERT INTO sf_users(name,email,password_hash,role) VALUES ('A','a@example.org','!','engineer'),('B','b@example.org','!','engineer')");
$user=['id'=>1,'role'=>'engineer','csrf'=>'test'];
$fid=write13(fn()=>saveField(['name'=>'F','country'=>'Country','region'=>'Region','basin'=>'Basin']));
$initial=dashboard(['field'=>$fid,'end'=>'2099-12-31','days'=>73049]);
expect13($initial['start']==='1900-01-01' && $initial['days']===73049,'Maximum inclusive range');
expect13(dashboard(['field'=>$fid,'days'=>1])['days']===1,'Single day');
reject13(fn()=>dashboard(['days'=>0]),'days');
reject13(fn()=>dashboard(['days'=>73050]),'days');
write13(fn()=>saveField(['name'=>'Moved','id'=>$fid,'version'=>1,'basin'=>'Other']));
undo13();
$field=dashboard(['field'=>$fid])['fields'][0];
expect13($field['name']==='F' && $field['country']==='Country' && $field['version']===3,'Undo field path');
write13(fn()=>addReservoir(['field'=>$fid,'name'=>'North']));
undo13();
expect13(!one('SELECT id FROM sf_reservoirs'),'Undo creation');
$values=['field_id'=>$fid,'name'=>'W','status'=>'Producing','lift'=>'Natural flow','tvd'=>7500,'md'=>9500,
    'tubing_id'=>3,'api'=>35,'gas_sg'=>.78,'temp_f'=>200,'pr'=>4200,'pi'=>1.5,'rsb'=>580,'reservoir'=>'North'];
write13(fn()=>saveWell($values));
$wid=one('SELECT id FROM sf_wells')['id'];
write13(fn()=>saveWell(['id'=>$wid,'version'=>1,'name'=>'X','reservoir'=>'South']+$values));
undo13();
$well=dashboard(['field'=>$fid])['wells'][0];
expect13($well['name']==='W' && $well['reservoir']==='North' && $well['version']===3,'Undo well and reservoir change');
$delete=['id'=>$wid,'name'=>'W','kind'=>'well','version'=>3];
reject13(fn()=>deleteAsset(['version'=>1]+$delete),'changed');
write13(fn()=>deleteAsset($delete));
expect13(one('SELECT id FROM sf_wells')===null,'Delete empty well');
undo13();
$well=dashboard(['field'=>$fid])['wells'][0];
expect13($well['id']===$wid && $well['version']===4 && $well['reservoir']==='North','Restore deleted well and parent');
$base=['well_id'=>$wid,'day'=>'2024-01-01','oil'=>100,'gas'=>75,'water'=>25,'hours'=>24,'whp'=>110];
write13(fn()=>writeProduction($base));
reject13(fn()=>deleteAsset(['version'=>4]+$delete),'production reports');
$marker=latestUndo();
$user['id']=2;
expect13(latestUndo()===null,'Undo must be account scoped');
reject13(fn()=>undoLatest($marker),'already been undone');
$user['id']=1;
undo13();
reject13(fn()=>undoLatest($marker),'already been undone');
expect13(!one('SELECT id FROM sf_production'),'Undo a new report');
write13(fn()=>writeProduction($base));
$id=one('SELECT id FROM sf_production')['id'];
write13(fn()=>writeProduction(['id'=>$id,'version'=>1,'oil'=>150]+$base));
undo13();
expect13((float)one('SELECT oil FROM sf_production')['oil']===100.0,'Undo correction');

// Mix inserts, updates and multiple journal parts. Any later edit must
// prevent the entire undo, including rows restored before that conflict.
$rows=[];
for ($i=0;$i<112;$i++) {
    $rows[]=['day'=>gmdate('Y-m-d',strtotime("2024-01-01 +$i days")),'oil'=>200]+$base;
}
$batch=['field'=>$fid,'kind'=>'production','policy'=>'upsert','rows'=>$rows];
foreach ([true,false] as $reversible) {
    $preview=bulkPreview($batch);
    expect13($preview['ok'] && $preview['inserts']===111 && $preview['updates']===1,'Preview classifications');
    bulkCommit($batch+['token'=>$preview['token']]);
    if ($reversible) {
        undo13();
        $records=allRows('SELECT * FROM sf_production');
        expect13(count($records)===1 && (float)$records[0]['oil']===100.0,'Undo entire mixed batch');
    } else {
        query('UPDATE sf_production SET version=version+1 WHERE day=?',[$rows[111]['day']]);
        reject13(fn()=>undoLatest(latestUndo()),'report has changed');
        expect13((int)one('SELECT COUNT(*) AS n FROM sf_production')['n']===112,'Atomic rollback on conflict');
        expect13((float)one('SELECT oil FROM sf_production WHERE id=?',[$id])['oil']===200.0,'Rollback includes earlier edits');
    }
}
$logs=['field'=>$fid,'kind'=>'logs','policy'=>'upsert','log_name'=>'Open hole','units'=>['GR'=>'API'],
    'rows'=>[['well_id'=>$wid,'depth'=>'700.000','values'=>['GR'=>42]]]];
bulkCommit($logs+['token'=>bulkPreview($logs)['token']]);
expect13(bulkPreview($logs)['updates']===1,'Canonical decimal keys for log updates');

// Delete only unlinked leaves. Protected branches must stay untouched.
reject13(fn()=>deleteAsset(['kind'=>'field','id'=>$fid,'version'=>3,'name'=>'F']),'reservoirs');
$empty=write13(fn()=>saveField(['country'=>'Empty','region'=>'Unused','basin'=>'Unused','name'=>'Isolated']));
write13(fn()=>deleteAsset(['kind'=>'field','id'=>$empty,'name'=>'Isolated','version'=>1]));
$branch=array_values(array_filter(emptyBranches(),static fn($b)=>$b['kind']==='basin' && $b['name']==='Unused'))[0];
write13(fn()=>deleteAsset($branch));
undo13();
expect13(one('SELECT name FROM sf_basins WHERE id=?',[$branch['id']])['name']==='Unused','Restore empty parent');
$plain=['country'=>'C','region'=>'R','basin'=>'B','name'=>'Spare'];
$empty=write13(fn()=>saveField($plain));
write13(fn()=>deleteAsset(['kind'=>'field','id'=>$empty,'name'=>'Spare','version'=>1]));
undo13();
$restored=dashboard(['field'=>$empty]);
expect13($restored['field']===$empty && count($restored['wells'])===0,'Restored field link');
echo "Passed hierarchy protection, isolated undo, long periods, mixed production imports and log updates.\n";
