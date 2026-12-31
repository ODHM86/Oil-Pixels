<?php
declare(strict_types=1);
require_once __DIR__.'/version.php';
require_once __DIR__.'/Updates.php';
require_once __DIR__.'/PtaAddon.php';

// Application patches can share the same migration history.
const OILPIXELS_SCHEMA_VERSION='1.5.0';

function platformReady(): bool {
    return currentSchema() && one("SELECT version FROM sf_migrations WHERE version=?",[OILPIXELS_SCHEMA_VERSION])!==null;
}
function createPlatformTables(): void {
    global $db;
    foreach (['platform.sql','telemetry.sql'] as $file) {
        $ddl=file_get_contents(__DIR__.'/'.$file);
        if (!$ddl) throw new InvalidArgumentException("Missing schema file $file.");
        foreach (explode(';',$ddl) as $sql) if (trim($sql)!=='') $db->exec($sql);
    }
}
function registerPlatform(int $installer): void {
    if (!one('SELECT installer_id FROM sf_installation WHERE singleton=1'))
        query('INSERT INTO sf_installation(singleton,installer_id) VALUES(1,?)',[$installer]);
    foreach (['1.2.0','1.3.0'] as $prior) {
        if (!one("SELECT version FROM sf_migrations WHERE version=?",[$prior]))
            query("INSERT INTO sf_migrations(version) VALUES(?)",[$prior]);
    }
    query("INSERT INTO sf_migrations(version) VALUES(?)",[OILPIXELS_SCHEMA_VERSION]);
}
/**
 * Under the installer lock, make daily gas nullable without rewriting known
 * zeros. MySQL DDL may commit independently of the migration marker. Check the
 * column on retry, including an interrupted installation with leftover tables.
 * Portable DDL belongs to the same transaction as the migration marker.
 */
function prepareProductionSchema(): void {
    global $db;
    if (!isPortable()) {
        $gas=one("SELECT IS_NULLABLE AS optional_gas, COLUMN_TYPE AS storage_type
            FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
            AND TABLE_NAME='sf_production' AND COLUMN_NAME='gas'");
        if (!$gas || strtolower($gas['storage_type'])!=='decimal(14,3)')
            throw new RuntimeException('Unexpected sf_production.gas definition.');
        if ($gas['optional_gas']==='NO')
            $db->exec('ALTER TABLE sf_production MODIFY COLUMN gas DECIMAL(14,3) NULL');
    }
    $db->beginTransaction();
    if (isPortable()) makePortableGasOptional();
}
/**
 * Run table creation separately because MySQL DDL can commit implicitly.
 * Only mark the schema ready inside the later transaction that also assigns
 * the original installer and records the migration.
 */
function upgradePlatform(): void {
    global $db,$user;
    requireInstaller();
    if (!lockWorkspace()) fail('Another installation or upgrade is in progress.',409);
    if (platformReady()) return;
    $legacy=!currentSchema();
    if (isPortable()) installPortableSchema();
    else {
        if ($legacy) createAssetTables();
        createPlatformTables();
    }
    prepareProductionSchema();
    if ($legacy) populateAssets();
    registerPlatform($user['id']);
    audit('Upgrade','Oil Pixels database '.OILPIXELS_SCHEMA_VERSION.' · optional daily gas volumes');
    $db->commit();
}
const PROJECT_KINDS=['network','geomodel','twin','analytics','enterprise','auto_pta'];
// Deactivation makes stored tests unavailable but never deletes field data.
function requirePTAProject(): void {
    global $user;
    if (!empty($user['guest']) || !PtaAddon::status()['installed']) fail('Install Automated PTA first.',403);
}
function projectKind(array $d): string {
    $kind=choice($d['kind']??null,PROJECT_KINDS,'project type');
    if ($kind==='auto_pta') requirePTAProject();
    return $kind;
}

/**
 * The operations board stores its exact input JSON as a string so decimal
 * formatting and ordering survive a PHP/MySQL/SQLite round trip. A digest
 * identifies this snapshot, not a signature or proof of source accuracy.
 */
function enterpriseIdentity(mixed $payload,int $field): string {
    if (!is_string($payload) || strlen($payload)>3000000) fail('Invalid operations snapshot.',422);
    $s=json_decode($payload,true,20);
    if (($s['schema']??null)!==1 || ($s['engine']??null)!=='ops-1' || ($s['field']??null)!==$field ||
        ($s['unit_system']??null)!=='FIELD' || !is_array($s['plan']??null)) fail('Invalid operations snapshot.',422);
    foreach (['series','wells','layout','centers','orders','materials','partners','aro'] as $group) {
        if (!is_array($s[$group]??null) || !array_is_list($s[$group])) fail('Invalid operations snapshot.',422);
    }
    $wells=array_fill_keys(array_column(allRows('SELECT id FROM sf_wells WHERE field_id=?',[$field]),'id'),true);
    foreach (['wells','centers','orders','aro'] as $group) {
        foreach ($s[$group] as $item) {
            $well=$item[$group==='wells'?'id':'well_id']??null;
            if (!is_int($well) || !($well===0 && in_array($group,['centers','orders'],true)) && !isset($wells[$well]))
                fail('Check the field and well references.',422);
        }
    }
    return 'ops-'.hash('sha256',$payload);
}
function readProjects(array $d): array {
    $field=(int)($d['field']??0);
    if ($d['action']==='projects') {
        if (projectKind($d)==='enterprise') {
            // On plain HTTP the browser may lack Web Crypto. Hash the same
            // bytes using the server's standard SHA-256 implementation.
            if (isset($d['fingerprint'])) return ['run_id'=>enterpriseIdentity($d['fingerprint'],$field)];
            if (isset($d['history'])) {
                $key=(int)$d['history'];
                return ['rows'=>allRows("SELECT id,version,updated_at FROM sf_projects WHERE field_id=? AND kind='enterprise_rev' AND name LIKE ? ORDER BY version DESC",
                    [$field,$key.'.%'])];
            }
        }
        return ['rows'=>allRows('SELECT id,name,updated_at,version FROM sf_projects WHERE field_id=? AND kind=? ORDER BY updated_at DESC,id DESC',[$field,projectKind($d)])];
    }
    $row=one('SELECT id,name,kind,data,updated_at,version FROM sf_projects WHERE id=? AND field_id=?',[(int)($d['id']??0),$field]);
    if (!$row || !in_array($row['kind'],[...PROJECT_KINDS,'enterprise_rev'],true))
        fail('This project is unavailable in the selected field.',404);
    if ($row['kind']==='auto_pta') requirePTAProject();
    $row['data']=json_decode($row['data'],false,32,JSON_THROW_ON_ERROR);
    return $row;
}
/**
 * A browser model is a field-scoped JSON snapshot. Updates must match the
 * previously loaded revision, field and model kind in a single SQL statement.
 * A stale writer gets a conflict and must reload before applying its changes.
 */
function saveProject(array $d): array {
    global $db,$user;
    if (!in_array($user['role']??null,['admin','engineer'],true)) fail('Read-only account.',403);
    $kind=projectKind($d);
    $name=clean($d['name']??'','project name',100);
    $field=(int)($d['field']??0);
    if (!one('SELECT id FROM sf_fields WHERE id=?',[$field])) fail('Select a field.');
    if (!is_array($d['data']??null)) fail('Missing project data.');
    // PTA projects are inert inputs for replay. Reject cross-field references
    // and incorrect physical bases. The solver validates ranges on each run.
    if ($kind==='auto_pta') {
        $test=$d['data'];
        if (($test['format']??null)!=='oilpixels.test/1' || ($test['units']??null)!=='FIELD' ||
            ($test['field']??null)!==$field || !in_array($test['model']??null,PtaAddon::status()['models'],true) ||
            !in_array($test['mode']??null,['drawdown','injection','buildup','falloff','history'],true) ||
            !is_array($test['p']??null) || !is_array($test['params']??null)) fail('Invalid pressure test.');
        if (($test['well']??null)!==0 && (!is_int($test['well']??null) ||
            !one('SELECT id FROM sf_wells WHERE field_id=? AND id=?',[$field,$test['well']]))) fail('Check the source well.');
        foreach (['rows'=>5000,'rates'=>100] as $key=>$limit) {
            $series=$test[$key]??null;
            if (!is_array($series)||!array_is_list($series)||count($series)>$limit ||
                ($key==='rows'&&count($series)<8)) fail('Invalid pressure test length.');
            $last=-1;
            foreach ($series as $pair) {
                if (!is_array($pair)||!array_is_list($pair)||count($pair)!==2) fail('Invalid pressure test pair.');
                foreach ($pair as $v) if ((!is_int($v)&&!is_float($v))||!is_finite($v)) fail('Expected finite test values.');
                if ($pair[0]<0 || $pair[0]<=$last || ($key==='rows'&&$pair[1]<=0)) fail('Check test samples.');
                $last=$pair[0];
            }
        }
    }
    $json=json_encode($d['data'],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    if (strlen($json)>3000000) fail('Limit saved models to 3 MB. Reduce the grid or history.',413);
    $id=(int)($d['id']??0);
    $version=1;
    $run=null;
    if ($kind==='enterprise') {
        $run=enterpriseIdentity($d['data']['payload']??null,$field);
        if ($run!==($d['data']['run_id']??null)) fail('Operations snapshot changed. Recalculate before saving.',409);
    }
    $db->beginTransaction();
    if ($id) {
        $version=(int)($d['version']??0)+1;
        if ($kind==='enterprise') {
            // Archive the last accepted snapshot only when the writer holds
            // the current version. The archive kind cannot be written by API.
            $previous=one("SELECT data,updated_by,updated_at,version FROM sf_projects
                WHERE id=? AND field_id=? AND kind='enterprise' AND version=? FOR UPDATE",[$id,$field,$version-1]);
            if (!$previous) {
                $db->rollBack();
                fail('The project changed or belongs to another field. Reload before saving.',409);
            }
            query("INSERT INTO sf_projects(field_id,kind,name,data,updated_by,updated_at,version)
                VALUES(?,'enterprise_rev',?,?,?,?,?)",[$field,$id.'.'.$previous['version'],$previous['data'],
                    $previous['updated_by'],$previous['updated_at'],$previous['version']]);
        }
        $q=query('UPDATE sf_projects SET name=?,data=?,updated_by=?,version=version+1 WHERE id=? AND field_id=? AND kind=? AND version=?',
            [$name,$json,$user['id'],$id,$field,$kind,$version-1]);
        if ($q->rowCount()!==1) {
            $db->rollBack();
            fail('The project changed or belongs to another field. Reload before saving.',409);
        }
    } else {
        query('INSERT INTO sf_projects(field_id,kind,name,data,updated_by) VALUES(?,?,?,?,?)',[$field,$kind,$name,$json,$user['id']]);
        $id=(int)$db->lastInsertId();
    }
    audit('Saved model',"$kind · $name · field $field · revision $version",
        $run===null?null:['project'=>$id,'run_id'=>$run,'field'=>$field,'version'=>$version]);
    $db->commit();
    return compact('id','version');
}
