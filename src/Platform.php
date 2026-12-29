<?php
declare(strict_types=1);
require_once __DIR__.'/version.php';
require_once __DIR__.'/Updates.php';

// Application patches can share the same migration history.
const OILPIXELS_SCHEMA_VERSION='1.3.0';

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
    if (!one("SELECT version FROM sf_migrations WHERE version='1.2.0'"))
        query("INSERT INTO sf_migrations(version) VALUES('1.2.0')");
    query("INSERT INTO sf_migrations(version) VALUES(?)",[OILPIXELS_SCHEMA_VERSION]);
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
    $db->beginTransaction();
    if ($legacy) populateAssets();
    registerPlatform($user['id']);
    audit('Upgrade','Oil Pixels database '.OILPIXELS_SCHEMA_VERSION.' · module registry, installer administration, projects and telemetry');
    $db->commit();
}
function projectKind(array $d): string {
    return choice($d['kind']??null,['network','geomodel','twin','analytics'],'project type');
}
function readProjects(array $d): array {
    $field=(int)($d['field']??0);
    if ($d['action']==='projects') {
        return ['rows'=>allRows('SELECT id,name,updated_at,version FROM sf_projects WHERE field_id=? AND kind=? ORDER BY updated_at DESC,id DESC',[$field,projectKind($d)])];
    }
    $row=one('SELECT id,name,kind,data,updated_at,version FROM sf_projects WHERE id=? AND field_id=?',[(int)($d['id']??0),$field]);
    if (!$row) fail('This project is unavailable in the selected field.',404);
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
    $kind=projectKind($d);
    $name=clean($d['name']??'','project name',100);
    $field=(int)($d['field']??0);
    if (!one('SELECT id FROM sf_fields WHERE id=?',[$field])) fail('Select a field.');
    if (!is_array($d['data']??null)) fail('Missing project data.');
    $json=json_encode($d['data'],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    if (strlen($json)>3000000) fail('Limit saved models to 3 MB. Reduce the grid or history.',413);
    $id=(int)($d['id']??0);
    $version=1;
    $db->beginTransaction();
    if ($id) {
        $version=(int)($d['version']??0)+1;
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
    audit('Saved model',"$kind · $name · field $field · revision $version");
    $db->commit();
    return compact('id','version');
}
