<?php
declare(strict_types=1);

function currentSchema(): bool {
    try { return one("SELECT version FROM sf_migrations WHERE version='1.1.0'")!==null; }
    catch (PDOException $e) { if ($e->getCode()==='42S02') return false; throw $e; }
}
function createAssetTables(): void {
    global $db;
    foreach (['assets.sql','logs.sql'] as $file) {
        $ddl=file_get_contents(__DIR__.'/'.$file);
        if (!$ddl) throw new InvalidArgumentException("Missing schema file $file.");
        foreach (explode(';',$ddl) as $sql) if (trim($sql)!=='') $db->exec($sql);
    }
}
function assetName(mixed $name): string {
    $value=clean($name,'asset name',90,true);
    return $value===''?'Unassigned':$value;
}
// The only interpolated identifiers come from this closed set.
function assetId(string $kind,string $name,?int $parent=null): int {
    global $db;
    $key=match($kind) {
        'countries'=>null, 'regions'=>'country_id', 'basins'=>'region_id', 'reservoirs'=>'field_id'
    };
    $columns=$key?"$key,name":'name';
    $marks=$key?'?,?':'?';
    query("INSERT INTO sf_$kind ($columns) VALUES ($marks) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)",
        $key?[$parent,$name]:[$name]);
    return (int)$db->lastInsertId();
}
function assetBasin(array $d): int {
    $country=assetId('countries',assetName($d['country']??''));
    $region=assetId('regions',assetName($d['region']??''),$country);
    return assetId('basins',assetName($d['basin']??''),$region);
}
function assignReservoir(int $field,int $well,string $name): void {
    $reservoir=assetId('reservoirs',$name,$field);
    query('INSERT INTO sf_well_reservoirs(well_id,reservoir_id) VALUES(?,?) ON DUPLICATE KEY UPDATE reservoir_id=?',[$well,$reservoir,$reservoir]);
}
function populateAssets(): void {
    foreach (allRows('SELECT * FROM sf_fields ORDER BY id') as $f) {
        $field=$f['id'];
        $location=$f['demo']?['country'=>'United States','region'=>'Texas']:[];
        query('INSERT INTO sf_field_basins(field_id,basin_id) VALUES(?,?)',[$field,assetBasin($f+$location)]);
        if ($f['demo']) {
            foreach (allRows('SELECT id,name FROM sf_wells WHERE field_id=?',[$field]) as $w) {
                $zone=preg_match('/^CR-(10[1-9]|11[0-2])H$/',$w['name'],$m)?((int)$m[1]<=106?'Wolfcamp A':'Wolfcamp B'):'Unassigned';
                assignReservoir($field,$w['id'],$zone);
            }
        } else {
            $rid=assetId('reservoirs','Unassigned',$field);
            query('INSERT INTO sf_well_reservoirs(well_id,reservoir_id) SELECT id,? FROM sf_wells WHERE field_id=?',[$rid,$field]);
        }
    }
    query("INSERT INTO sf_migrations(version) VALUES('1.1.0')");
}
function upgradeWorkspace(): void {
    global $db;
    if (!one("SELECT GET_LOCK(CONCAT('sf_',MD5(DATABASE())),3) AS locked")['locked']) fail('Upgrade in progress. Reload shortly.',409);
    if (currentSchema()) return;
    createAssetTables();
    $db->beginTransaction();
    populateAssets();
    audit('Upgrade','StrataField 1.1.0 · asset hierarchy and well logs');
    $db->commit();
}
function saveField(array $d): int {
    global $db;
    $name=clean($d['name']??'','field name');
    $basin=assetName($d['basin']??'');
    $bid=assetBasin($d);
    if (!empty($d['id'])) {
        $id=(int)$d['id'];
        $before=one('SELECT f.name,b.basin_id,b.version FROM sf_fields f JOIN sf_field_basins b ON b.field_id=f.id WHERE f.id=? FOR UPDATE',[$id]);
        if (!$before || (int)($d['version']??0)!==$before['version']) throw new InvalidArgumentException('The field changed. Reload before editing.');
        query('UPDATE sf_fields SET name=?,basin=? WHERE id=?',[$name,$basin,$id]);
        query('UPDATE sf_field_basins SET basin_id=?,version=version+1 WHERE field_id=?',[$bid,$id]);
        audit('Updated field',$name,['before'=>$before,'after'=>['name'=>$name,'basin_id'=>$bid]]);
    } else {
        query('INSERT INTO sf_fields(name,basin) VALUES(?,?)',[$name,$basin]);
        $id=(int)$db->lastInsertId();
        query('INSERT INTO sf_field_basins(field_id,basin_id) VALUES(?,?)',[$id,$bid]);
        audit('Added field',$name);
    }
    return $id;
}
function addReservoir(array $d): void {
    $name=clean($d['name']??'','reservoir name');
    $f=one('SELECT id,name FROM sf_fields WHERE id=?',[$d['field']??0]);
    if (!$f) throw new InvalidArgumentException('Select a field.');
    query('INSERT INTO sf_reservoirs(field_id,name) VALUES(?,?)',[$f['id'],$name]);
    audit('Added reservoir',$f['name'].' / '.$name);
}
