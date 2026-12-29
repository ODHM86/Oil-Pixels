<?php
declare(strict_types=1);

/** The journal commits in the same transaction as its write. Each account
 * can undo the latest reversible action once, even after reconnecting.
 * Never accept a client-supplied snapshot. Only the marker ID is public.
 */
function latestUndo(bool $lock=false): ?array {
    global $user;
    if (!in_array($user['role']??'',['engineer','admin'],true)) return null;
    $select=$lock?'id,action,summary,changes':'id,action,summary';
    $entry=one("SELECT $select FROM sf_audit WHERE user_id=? AND action IN ('Undo available','Undo applied')
        ORDER BY id DESC LIMIT 1".($lock?' FOR UPDATE':''),[$user['id']]);
    return ($entry['action']??'')==='Undo available'?$entry:null;
}

function rememberAsset(string $kind,int $id,string $name,?array $before=null,bool $deleted=false): void {
    $mode=$deleted?'Deleted':($before?'Edited':'Added');
    audit('Undo available',"$mode $kind · $name",compact('kind','id','before','deleted'));
}

/** $changes holds [id, version after save, previous row or null].
 * Chunk the journal to stay below packet limits even with long notes.
 */
function rememberProduction(string $summary,array $changes): void {
    global $db;
    if (!$changes) return;
    $parts=[];
    foreach (array_chunk($changes,100) as $group) {
        audit('Report snapshots','Production · '.count($group).' reports',$group);
        $parts[]=(int)$db->lastInsertId();
    }
    audit('Undo available',$summary,['kind'=>'production','parts'=>$parts]);
}

function undoProduction(array $parts): void {
    global $user;
    $columns=['well_id','day','oil','gas','water','hours','whp','notes','updated_by'];
    $set=implode('=?,',$columns).'=?';
    foreach ($parts as $part) {
        $snapshot=one("SELECT changes FROM sf_audit WHERE user_id=? AND id=? AND action='Report snapshots'",[$user['id'],$part]);
        if (!$snapshot) throw new InvalidArgumentException('History is incomplete. No reports changed.');
        foreach (json_decode($snapshot['changes'],true,32,JSON_THROW_ON_ERROR) as [$id,$version,$before]) {
            // A single mismatch rolls back all earlier restores in this batch.
            if ($before) {
                $values=array_map(static fn($k)=>$before[$k],$columns);
                $write=query("UPDATE sf_production SET $set,version=version+1 WHERE id=? AND version=?",[...$values,$id,$version]);
            } else {
                $write=query('DELETE FROM sf_production WHERE id=? AND version=?',[$id,$version]);
            }
            if ($write->rowCount()!==1)
                throw new InvalidArgumentException('A report has changed since this save. No reports were undone.');
        }
    }
}

/** Closed mapping for every dynamic identifier in the deletion path. */
const ASSET_TABLES=['country'=>'sf_countries','region'=>'sf_regions','basin'=>'sf_basins',
    'field'=>'sf_fields','reservoir'=>'sf_reservoirs','well'=>'sf_wells'];

function assetSnapshot(string $kind,int $id): array {
    $table=ASSET_TABLES[$kind];
    $row=one("SELECT * FROM $table WHERE id=? FOR UPDATE",[$id]);
    if (!$row) throw new InvalidArgumentException("The $kind no longer exists. Reload to see the latest data.");
    if ($kind==='field') $row+=one('SELECT basin_id,version FROM sf_field_basins WHERE field_id=? FOR UPDATE',[$id])??[];
    if ($kind==='well') $row+=one('SELECT reservoir_id FROM sf_well_reservoirs WHERE well_id=? FOR UPDATE',[$id])??[];
    return $row;
}

/** Remove only parent assignments. Never cascade through child assets,
 * data or model references, including well links embedded in project JSON.
 */
function removeAsset(string $kind,array $row): void {
    $id=$row['id'];
    $links=match ($kind) {
        'country'=>['sf_regions'=>['country_id','regions']],
        'region'=>['sf_basins'=>['region_id','basins']],
        'basin'=>['sf_field_basins'=>['basin_id','fields']],
        'field'=>['sf_reservoirs'=>['field_id','reservoirs'],'sf_wells'=>['field_id','wells'],'sf_projects'=>['field_id','saved projects']],
        'reservoir'=>['sf_well_reservoirs'=>['reservoir_id','wells']],
        'well'=>['sf_production'=>['well_id','production reports'],'sf_well_logs'=>['well_id','well logs'],
            'sf_cases'=>['well_id','saved cases'],'sf_telemetry'=>['well_id','telemetry']]
    };
    foreach ($links as $child=>[$column,$label]) {
        if (one("SELECT 1 FROM $child WHERE $column=? LIMIT 1 FOR UPDATE",[$id]))
            throw new InvalidArgumentException("Cannot delete this $kind. It still has linked $label.");
    }
    if ($kind==='well') {
        $projects=query('SELECT data FROM sf_projects WHERE field_id=? FOR UPDATE',[$row['field_id']]);
        while ($project=$projects->fetch()) {
            $data=json_decode($project['data'],true,128,JSON_THROW_ON_ERROR);
            array_walk_recursive($data,static function($value,$key) use ($id) {
                if (in_array($key,['well_id','wellId'],true) && $value==$id)
                    throw new InvalidArgumentException('Cannot delete this well. A saved project still references it.');
            });
        }
        query('DELETE FROM sf_well_reservoirs WHERE well_id=?',[$id]);
    }
    if ($kind==='field') query('DELETE FROM sf_field_basins WHERE field_id=?',[$id]);
    $table=ASSET_TABLES[$kind];
    query("DELETE FROM $table WHERE id=?",[$id]);
}

function deleteAsset(array $d): void {
    $kind=choice($d['kind']??null,array_keys(ASSET_TABLES),'asset type');
    $id=bulkInteger($d['id']??null,'asset ID');
    $before=assetSnapshot($kind,$id);
    if (($before['version']??0)!==(int)($d['version']??0) || $before['name']!==($d['name']??null))
        throw new InvalidArgumentException("The $kind changed. Reload before deleting.");
    removeAsset($kind,$before);
    audit('Deleted '.$kind,$before['name'],['before'=>$before]);
    rememberAsset($kind,$id,$before['name'],$before,true);
}

function undoAsset(array $change): void {
    $kind=$change['kind'];
    $id=$change['id'];
    $before=$change['before'];
    $table=ASSET_TABLES[$kind];
    if (!$change['deleted']) {
        $current=assetSnapshot($kind,$id);
        if (($current['version']??1)!==1+($before['version']??0))
            throw new InvalidArgumentException("The $kind has changed since this save. Undo cancelled.");
        if (!$before) {
            removeAsset($kind,$current);
            return;
        }
    }
    // Restore the original primary key. Revisions always advance, invalidating
    // stale forms from before both this change and the original write.
    $columns=match($kind) {
        'country'=>['name'], 'region'=>['country_id','name'], 'basin'=>['region_id','name'],
        'field'=>['name','basin','demo'], 'reservoir'=>['field_id','name'],
        'well'=>['field_id','name','status','lift','tvd','md','tubing_id','api','gas_sg','temp_f','pr','pi','rsb','version'],
    };
    if (isset($before['version'])) $before['version']+=$change['deleted']?1:2;
    $values=array_map(static fn($key)=>$before[$key],$columns);
    if ($change['deleted']) {
        $fields=implode(',',$columns);
        $marks=str_repeat('?,',count($columns)).'?';
        query("INSERT INTO $table (id,$fields) VALUES ($marks)",[$id,...$values]);
    } else {
        $set=implode('=?,',$columns).'=?';
        query("UPDATE $table SET $set WHERE id=?",[...$values,$id]);
    }
    if ($kind==='well') {
        query('DELETE FROM sf_well_reservoirs WHERE well_id=?',[$id]);
        if (isset($before['reservoir_id'])) query('INSERT INTO sf_well_reservoirs(well_id,reservoir_id) VALUES (?,?)',[$id,$before['reservoir_id']]);
    }
    if ($kind==='field') {
        query('DELETE FROM sf_field_basins WHERE field_id=?',[$id]);
        query('INSERT INTO sf_field_basins(field_id,basin_id,version) VALUES (?,?,?)',[$id,$before['basin_id'],$before['version']]);
    }
}

function undoLatest(array $d): void {
    $entry=latestUndo(true);
    if (!$entry || (int)$entry['id']!==(int)($d['id']??0))
        throw new InvalidArgumentException('Your last save changed or has already been undone. Reload to continue.');
    $change=json_decode($entry['changes'],true,32,JSON_THROW_ON_ERROR);
    try {
        if ($change['kind']==='production') undoProduction($change['parts']);
        else undoAsset($change);
    } catch (PDOException $e) {
        if ($e->getCode()==='23000') throw new InvalidArgumentException('A related asset, name or date changed. Nothing was undone.');
        throw $e;
    }
    audit('Undo applied',$entry['summary'],['source'=>$entry['id']]);
}

/** Include empty branches after the last field is moved or removed. */
function emptyBranches(): array {
    return allRows("SELECT 'basin' AS kind,b.id,b.name,r.name AS parent FROM sf_basins b JOIN sf_regions r ON r.id=b.region_id
        WHERE NOT EXISTS (SELECT 1 FROM sf_field_basins x WHERE x.basin_id=b.id)
        UNION ALL SELECT 'region',r.id,r.name,c.name FROM sf_regions r JOIN sf_countries c ON c.id=r.country_id
        WHERE NOT EXISTS (SELECT 1 FROM sf_basins b WHERE b.region_id=r.id)
        UNION ALL SELECT 'country',c.id,c.name,'' FROM sf_countries c
        WHERE NOT EXISTS (SELECT 1 FROM sf_regions r WHERE r.country_id=c.id)");
}
