<?php
declare(strict_types=1);

function bulkInteger(mixed $v,string $label,int $min=1,int $max=4294967295): int {
    if ((!is_string($v) && !is_int($v)) || !ctype_digit((string)$v) || $v<$min || $v>$max)
        throw new InvalidArgumentException("Check $label.");
    return (int)$v;
}

function bulkText(mixed $v,string $label,int $limit): string {
    if (!is_string($v)) throw new InvalidArgumentException("Check $label.");
    return clean($v,$label,$limit);
}

function bulkPresent(mixed $v): bool {
    return $v!==null && (!is_string($v) || trim($v)!=='');
}

/**
 * Resolve daily gas in Mscf for both the editor and sheet imports.
 * Blanks preserve the locked report or stay unknown on insert. Explicit
 * zero is a measurement. A GOR in scf/STB can replace a prior measurement.
 */
function productionGas(array $row,float $oil,?array $old): ?float {
    $gas=$row['gas']??null;
    if (bulkPresent($row['qg']??null)) {
        if (bulkPresent($gas)) throw new InvalidArgumentException('Map gas only once, as gas or qg.');
        $gas=$row['qg'];
    }
    $measured=bulkPresent($gas);
    if (bulkPresent($row['gor']??null)) {
        $gor=num($row['gor'],'GOR (scf/STB)',0,1e15);
        if (!$oil) throw new InvalidArgumentException('GOR requires positive oil. For zero oil, report gas directly and leave GOR blank.');
        if (!$measured) $gas=$gor*$oil/1000;
    } elseif (!$measured) {
        $gas=$old['gas']??null;
        if ($gas===null) return null;
    }
    $gas=round(num($gas,'Gas (Mscf)',0,1e9),3);
    if ($measured && isset($gor)) {
        $actual=1000*$gas/$oil;
        if (abs($actual-$gor)>max(1,.005*$actual))
            throw new InvalidArgumentException('GOR disagrees with oil and gas. Check the gas units or leave GOR blank.');
    }
    return $gas;
}

/** Canonical storage units are STB, Mscf and bbl for one calendar day. */
function bulkProduction(array $row,?array $old): array {
    $data=array_filter($row,'bulkPresent');
    unset($data['well'],$data['well_id'],$data['day']);
    if (!$data || array_diff(array_keys($data),['oil','gas','qg','water','gor','wcut','hours','whp','notes']))
        throw new InvalidArgumentException('Map at least one measurement and check the production columns.');
    $oil=round(num($data['oil']??$old['oil']??null,'Oil (STB)',0,1e9),3);
    $gas=productionGas($data,$oil,$old);
    $water=$data['water']??$old['water']??null;
    if (isset($data['wcut'])) {
        $cut=num($data['wcut'],'Water cut (%)',0,100);
        if (!isset($data['water'])) {
            if (!$oil || $cut>=100) throw new InvalidArgumentException('Water cannot be derived here. Supply water directly.');
            $water=$oil*$cut/(100-$cut);
        }
    }
    $water=round(num($water,'Water (bbl)',0,1e9),3);
    if (isset($cut)) {
        if ($water+$oil<=0) throw new InvalidArgumentException('Water cut requires positive liquids.');
        if (isset($data['water']) && (abs(100*$water/($oil+$water)-$cut)>.10000001 || ($cut==100 && $oil>0)))
            throw new InvalidArgumentException('Water cut disagrees with oil and water. Use percent, or leave water cut blank.');
    }
    $hours=round(num($data['hours']??$old['hours']??24,'Hours',0,24),3);
    if (!$hours && ($oil>0 || $gas>0 || $water>0)) throw new InvalidArgumentException('Nonzero volumes require positive producing hours.');
    $whp=$data['whp']??$old['whp']??null;
    if ($whp!==null) $whp=round(num($whp,'Wellhead pressure (psia)',.001,50000),3);
    $notes=isset($data['notes'])?bulkText($data['notes'],'notes',500):($old['notes']??'');
    return compact('oil','gas','water','hours','whp','notes');
}

function bulkCurve(mixed $v): string {
    $k=strtoupper(bulkText($v,'curve mnemonic',32));
    if (!preg_match('/^[A-Z][A-Z0-9_.-]{0,31}$/D',$k))
        throw new InvalidArgumentException('Curve names must start with a letter. Use letters, digits, dots, underscores or dashes.');
    return $k;
}

function bulkUnits(mixed $columns): array {
    if (!is_array($columns) || !$columns || count($columns)>100)
        throw new InvalidArgumentException('Specify units for 1–100 curves.');
    $units=[];
    foreach ($columns as $column=>$unit) {
        $k=bulkCurve($column);
        if (isset($units[$k])) throw new InvalidArgumentException("Repeated curve $k.");
        $units[$k]=bulkText($unit,"unit for $k",32);
    }
    return $units;
}

// Stable identifiers shared by the plot library and the mapping API. These
// describe a measurement, never a conversion, rename or extra channel.
const LOG_TYPES=[
    'gr','k','u','th','sp','caliper','bit','deep','medium','shallow','flushed',
    'conductivity','density','correction','pef','neutron','dphi','phit','phie',
    'sonic','shear','sw','vsh','perm','temperature','pressure','other'
];

/** Only a known, measured mnemonic may have an explicit main log assignment. */
function logTypes(mixed $input,array $units): array {
    if (!is_array($input) || count($input)>100) throw new InvalidArgumentException('Check the main log mapping.');
    $types=[];
    foreach ($input as $name=>$type) {
        $code=bulkCurve($name);
        if (!isset($units[$code]) || isset($types[$code])) throw new InvalidArgumentException('Check the mapped curve codes.');
        $types[$code]=choice($type,LOG_TYPES,'main log type');
    }
    return $types;
}

/**
 * Keep 1.4 unit-only headers readable. @ is forbidden by bulkCurve, so this
 * reserved key cannot collide with a channel or leak into sample exports.
 */
function logHeader(string $json): array {
    $units=json_decode($json,true,32,JSON_THROW_ON_ERROR);
    $types=$units['@types']??[];
    unset($units['@types']);
    return compact('units','types');
}

function logHeaderJSON(array $units,array $types): string {
    if ($types) $units['@types']=$types;
    return json_encode($units,JSON_THROW_ON_ERROR);
}

/** Sparse log rows merge by mnemonic. A missing measurement never clears a curve. */
function bulkReadings(array $row,array $units,array $known): array {
    if (!is_array($row['values']??null) || array_diff(array_keys($row),['well','well_id','depth','values']))
        throw new InvalidArgumentException('Map measured depth and at least one curve.');
    $readings=[];
    foreach (array_filter($row['values'],'bulkPresent') as $key=>$value) {
        $k=bulkCurve($key);
        if (isset($readings[$k])) throw new InvalidArgumentException("Repeated curve $k.");
        if (!isset($units[$k])) throw new InvalidArgumentException("Supply the unit for $k.");
        if (isset($known[$k]) && $known[$k]!==$units[$k])
            throw new InvalidArgumentException("$k is stored in {$known[$k]}. Convert the values or use another log.");
        $readings[$k]=num($value,$k,-1e30,1e30);
    }
    if (!$readings) throw new InvalidArgumentException('Supply at least one curve measurement for this depth.');
    return $readings;
}

function bulkWell(array $row,array $wells,array $names): int {
    $id=bulkPresent($row['well_id']??null)?bulkInteger($row['well_id'],'well ID'):null;
    if (bulkPresent($row['well']??null)) {
        $name=mb_strtolower(bulkText($row['well'],'well name',90));
        if (!isset($names[$name]) || ($id!==null && $names[$name]!==$id))
            throw new InvalidArgumentException('Check the well name and ID against this field.');
        $id=$names[$name];
    }
    if (!isset($wells[$id])) throw new InvalidArgumentException('Select a well in this field.');
    return $id;
}

/** Query only the submitted keys, in bounded groups. Lock current versions on commit. */
function bulkExisting(array $keys,?string $log,bool $lock,bool $identityOnly=false): array {
    $result=[];
    $fields=$identityOnly?'id,version,well_id,day':'*';
    $sql=$log===null?"SELECT $fields FROM sf_production WHERE (well_id,day) IN ":
        'SELECT * FROM sf_log_samples WHERE (well_id,log_name,depth) IN ';
    foreach (array_chunk($keys,250) as $group) {
        $args=[];
        foreach ($group as [$id,$index]) {
            $args[]=$id;
            if ($log!==null) $args[]=$log;
            $args[]=$index;
        }
        $tuples=implode(',',array_fill(0,count($group),$log===null?'(?,?)':'(?,?,?)'));
        foreach (allRows($sql."($tuples)".($lock?' FOR UPDATE':''),$args) as $existing) {
            $result[$existing['well_id']][$existing['day']??number_format((float)$existing['depth'],3,'.','')]=$existing;
        }
    }
    return $result;
}

function bulkLogHeaders(array $ids,string $log,bool $lock): array {
    $headers=[];
    foreach (array_chunk($ids,500) as $group) {
        $marks=implode(',',array_fill(0,count($group),'?'));
        $sql="SELECT well_id,curve_units,version FROM sf_well_logs WHERE log_name=? AND well_id IN ($marks)";
        foreach (allRows($sql.($lock?' FOR UPDATE':''),[$log,...$group]) as $l) {
            $headers[$l['well_id']]=['version'=>(int)$l['version']]+logHeader($l['curve_units']);
        }
    }
    return $headers;
}

function bulkPreview(array $d): array { return bulkImport($d,false); }
function bulkCommit(array $d): array { return bulkImport($d,true); }

/**
 * Preview and commit share validation so the proposed changes can be recomputed
 * under database locks. The preview writes no records. Commit requires the same
 * inputs and destination versions, then writes the batch and audit together.
 */
function bulkImport(array $d,bool $commit): array {
    global $db,$user;
    if (!in_array($user['role']??null,['admin','engineer'],true)) fail('Read-only account.',403);
    $field=bulkInteger($d['field']??null,'field ID');
    $kind=choice($d['kind']??null,['production','logs'],'import type');
    $policy=choice($d['policy']??null,['insert','skip','upsert'],'duplicate policy');
    $input=$d['rows']??null;
    if (!is_array($input) || !array_is_list($input) || !$input || count($input)>5000)
        throw new InvalidArgumentException('Use 1–5,000 data rows per batch.');
    if ($commit && (!is_string($d['token']??null) || !$d['token']))
        throw new InvalidArgumentException('Preview this batch before saving.');
    $log=$kind==='logs'?bulkText($d['log_name']??null,'log name',90):null;
    $units=$log===null?[]:bulkUnits($d['units']??null);
    $types=$log===null?[]:logTypes($d['types']??[],$units);

    $db->beginTransaction();
    try {
        $sql='SELECT id,name,version FROM sf_wells WHERE field_id=? ORDER BY id';
        $wells=array_column(allRows($sql.($commit && !isPortable()?' LOCK IN SHARE MODE':''),[$field]),null,'id');
        if (!$wells) throw new InvalidArgumentException('Choose a field with at least one well.');
        $names=[];
        foreach ($wells as $id=>$well) $names[mb_strtolower($well['name'])]=$id;

        // Resolve the whole sheet first so aliases and rounded depths cannot hide duplicate keys.
        $errors=$keys=$seen=[];
        $cells=0;
        foreach ($input as $i=>$row) {
            try {
                if (!is_array($row)) throw new InvalidArgumentException('Expected a data row.');
                $id=bulkWell($row,$wells,$names);
                if ($log===null) {
                    $index=ymd($row['day']??null);
                } else {
                    $cells+=is_array($row['values']??null)?count($row['values']):0;
                    $index=number_format(num($row['depth']??null,'Measured depth (ft)',0,1000000),3,'.','');
                }
                if (isset($seen[$id][$index]))
                    throw new InvalidArgumentException("Duplicate of data row {$seen[$id][$index]}. Use one row per well and ".($log===null?'date.':'depth.'));
                $seen[$id][$index]=$i+1;
                $keys[$i]=[$id,$index];
            } catch (InvalidArgumentException $e) { $errors[$i]=$e->getMessage(); }
        }
        if ($cells>50000) throw new InvalidArgumentException('Use up to 50,000 curve samples per batch.');

        $headers=$log===null?[]:bulkLogHeaders(array_keys($seen),$log,$commit);
        $existing=bulkExisting($keys,$log,$commit);
        $newUnits=$newTypes=$changes=[];
        $inserts=$updates=$skipped=0;
        // A preview token is tied to this session, payload, destinations and their versions.
        $hash=hash_init('sha256');
        hash_update($hash,serialize([$user['id'],$user['csrf'],$field,$kind,$policy,$log,$units,$types]));
        foreach ($keys as $i=>[$id,$index]) {
            $row=$input[$i];
            $old=$existing[$id][$index]??null;
            hash_update($hash,serialize([$row,$wells[$id],$headers[$id]['version']??0,$old]));
            try {
                if ($old && $policy==='insert')
                    throw new InvalidArgumentException('Record already exists. Choose skip or update to handle existing rows.');
                if ($log===null) {
                    $data=bulkProduction($row,$old);
                } else {
                    $known=$newUnits[$id]??$headers[$id]['units']??[];
                    $values=bulkReadings($row,$units,$known);
                }
                if ($old && $policy==='skip') { $skipped++; continue; }
                if ($log!==null) {
                    $known+=array_intersect_key($units,$values);
                    if (count($known)>100) throw new InvalidArgumentException('This log would exceed 100 curves. Use a separate log.');
                    $newUnits[$id]=$known;
                    // Ignored, skipped or all-null columns must never reclassify
                    // an existing log. Several curve codes may share one type.
                    $newTypes[$id]=array_intersect_key($types,$values)+($newTypes[$id]??$headers[$id]['types']??[]);
                    $previous=$old?json_decode($old['readings'],true,32,JSON_THROW_ON_ERROR):[];
                    $data=['readings'=>json_encode($values+$previous,JSON_THROW_ON_ERROR)];
                }
                if ($old) $updates++; else $inserts++;
                $changes[]=[$id,$index,$old,$data];
            } catch (InvalidArgumentException $e) { $errors[$i]=$e->getMessage(); }
        }
        $rows=count($input);
        $error_count=count($errors);
        $ok=!$error_count;
        $token=$ok?hash_final($hash):null;
        ksort($errors);
        $messages=[];
        foreach (array_slice($errors,0,100,true) as $i=>$message) $messages[]=['row'=>$i+1,'message'=>$message];
        $result=compact('ok','rows','inserts','updates','skipped','error_count','token')+['errors'=>$messages];
        if ($commit) {
            if (!$ok || !hash_equals($token,$d['token'])) {
                $db->rollBack();
                fail('The sheet or saved records changed. Preview again before saving. No rows were imported.',409);
            }
            bulkWrite($changes,$wells,$log,$headers,$newUnits,$newTypes,$token);
            $summary=($log===null?'Production':$log)." · Field $field · $inserts added, $updates updated, $skipped skipped";
            if ($log===null && $changes) {
                // Capture generated primary keys after the inserts. Never infer
                // them from auto-increment order or from a potentially reused date.
                $saved=bulkExisting($changes,null,true,true);
                $journal=[];
                foreach ($changes as [$id,$day,$before]) {
                    $report=$saved[$id][$day];
                    $journal[]=[$report['id'],$report['version'],$before];
                }
                rememberProduction($summary,$journal);
            }
            $batch=substr($token,0,16);
            audit('Spreadsheet import',$summary,compact('batch','field','kind','log','policy','units','types','rows','inserts','updates','skipped'));
        }
        $db->commit();
        return $result;
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        if ($e instanceof PDOException && in_array((int)($e->errorInfo[1]??0),[1062,1205,1213],true))
            fail('Another write conflicted with the batch. Preview again. No rows were imported.',409);
        throw $e;
    }
}

/**
 * All identifiers come from fixed column lists below. Only update keys that
 * were found and locked during the version check. New keys use plain INSERT.
 */
function bulkInsertSql(string $table,array $columns,int $size,array $update,bool $alias,bool $portable=false): string {
    $marks='('.implode(',',array_fill(0,count($columns),'?')).')';
    $sql="INSERT INTO $table (".implode(',',$columns).') VALUES '.implode(',',array_fill(0,$size,$marks));
    if ($update) {
        $assignments=[];
        if ($portable) {
            foreach ($update as $column) $assignments[]="$column=excluded.$column";
            $key=match ($table) {
                'sf_production'=>'well_id,day', 'sf_log_samples'=>'well_id,log_name,depth', 'sf_well_logs'=>'well_id,log_name',
            };
            return $sql." ON CONFLICT($key) DO UPDATE SET ".implode(',',$assignments).",version=$table.version+1";
        }
        foreach ($update as $column) $assignments[]=$column.'='.($alias?"incoming.$column":"VALUES($column)");
        $sql.=($alias?' AS incoming':'').' ON DUPLICATE KEY UPDATE '.implode(',',$assignments).",version=$table.version+1";
    }
    return $sql;
}

function bulkInsert(string $table,array $columns,array $rows,array $update=[],bool $alias=false): void {
    if ($rows) query(bulkInsertSql($table,$columns,count($rows),$update,$alias,isPortable()),array_merge(...$rows));
}

function bulkWrite(array $changes,array $wells,?string $log,array $headers,array $newUnits,array $newTypes,string $token): void {
    global $user;
    if (!$changes) return;
    require_once __DIR__.'/setup.php';
    $alias=!isPortable() && databaseVersion()['rowAlias'];
    foreach (array_chunk($newUnits,50,true) as $group) {
        $create=$update=[];
        foreach ($group as $id=>$units) {
            $before=$headers[$id]['types']??[];
            $after=$newTypes[$id];
            if (($headers[$id]['units']??null)===$units && $before==$after) continue;
            if ($before!=$after) {
                audit('Mapped log curves',$wells[$id]['name'].' · '.$log,
                    ['batch'=>substr($token,0,16),'well_id'=>$id,'log_name'=>$log,'before'=>$before,'after'=>$after]);
            }
            $values=[$id,$log,logHeaderJSON($units,$after)];
            if (isset($headers[$id])) $update[]=$values;
            else $create[]=$values;
        }
        $columns=['well_id','log_name','curve_units'];
        bulkInsert('sf_well_logs',$columns,$create);
        bulkInsert('sf_well_logs',$columns,$update,['curve_units'],$alias);
    }
    $table=$log===null?'sf_production':'sf_log_samples';
    $keyColumns=$log===null?['well_id','day']:['well_id','log_name','depth'];
    $dataColumns=$log===null?['oil','gas','water','hours','whp','notes','updated_by']:['readings','updated_by'];
    $columns=[...$keyColumns,...$dataColumns];
    $batch=substr($token,0,16);
    foreach (array_chunk($changes,isPortable()?90:100) as $group) {
        $create=$update=$audits=[];
        foreach ($group as [$id,$index,$before,$data]) {
            $identity=$log===null?['well_id'=>$id,'day'=>$index]:['well_id'=>$id,'log_name'=>$log,'depth'=>$index];
            $after=$identity+$data+['updated_by'=>$user['id']];
            if ($before) $update[]=array_values($after);
            else $create[]=array_values($after);
            $action=($before?'Updated ':'Imported ').($log===null?'production':'log sample');
            $summary=$wells[$id]['name'].' · '.($log===null?$index:"$log · $index ft");
            if ($log!==null) {
                $after['readings']=json_decode($after['readings'],true,32,JSON_THROW_ON_ERROR);
                if ($before) $before['readings']=json_decode($before['readings'],true,32,JSON_THROW_ON_ERROR);
            }
            $audits[]=[$user['id'],$action,$summary,json_encode(compact('batch','before','after'),JSON_THROW_ON_ERROR)];
        }
        bulkInsert($table,$columns,$create);
        bulkInsert($table,$columns,$update,$dataColumns,$alias);
        bulkInsert('sf_audit',['user_id','action','summary','changes'],$audits);
    }
}

function logWell(array $d): int {
    $field=bulkInteger($d['field']??null,'field ID');
    $id=bulkInteger($d['well_id']??null,'well ID');
    if (!one('SELECT id FROM sf_wells WHERE id=? AND field_id=?',[$id,$field]))
        throw new InvalidArgumentException('Select a well in this field.');
    return $id;
}

/**
 * Replace just the explicit display mappings for a single log set. Called in
 * the API's authenticated writer transaction. The expected header revision
 * prevents an older dialog from discarding a concurrent import or remapping.
 */
function mapLogTypes(array $d): void {
    global $user;
    if (!in_array($user['role']??null,['admin','engineer'],true)) fail('Read-only account.',403);
    $id=logWell($d);
    $log=bulkText($d['log_name']??null,'log name',90);
    $version=bulkInteger($d['version']??null,'log version');
    $header=bulkLogHeaders([$id],$log,true)[$id]??null;
    if (!$header || $header['version']!==$version)
        throw new InvalidArgumentException('The log changed. Reopen it before mapping curves.');
    $types=logTypes($d['types']??null,$header['units']);
    if ($types==$header['types']) return;
    query('UPDATE sf_well_logs SET curve_units=?,version=version+1 WHERE well_id=? AND log_name=?',
        [logHeaderJSON($header['units'],$types),$id,$log]);
    audit('Mapped log curves',"#$id · $log",
        ['well_id'=>$id,'log_name'=>$log,'before'=>$header['types'],'after'=>$types]);
}

function wellLogs(array $d): array {
    $id=logWell($d);
    $logs=allRows('SELECT l.log_name,l.curve_units,l.version,s.min_depth,s.max_depth,s.n
        FROM sf_well_logs l JOIN (
            SELECT log_name,MIN(depth) min_depth,MAX(depth) max_depth,COUNT(*) n
            FROM sf_log_samples WHERE well_id=? GROUP BY log_name
        ) s ON l.log_name=s.log_name WHERE l.well_id=? ORDER BY l.log_name',[$id,$id]);
    return ['logs'=>array_map(static fn($l)=>[
        'log_name'=>$l['log_name'],'count'=>(int)$l['n'],
        'min_depth'=>(float)$l['min_depth'],'max_depth'=>(float)$l['max_depth'],
        'version'=>(int)$l['version']
    ]+logHeader($l['curve_units']),$logs)];
}

function logSamples(array $d): array {
    $id=logWell($d);
    $log=bulkText($d['log_name']??null,'log name',90);
    $offset=bulkInteger($d['offset']??0,'offset',0);
    $limit=bulkInteger($d['limit']??100,'limit',1,5000);
    $args=[$id,$log];
    $header=one('SELECT curve_units FROM sf_well_logs WHERE well_id=? AND log_name=?',$args);
    if (!$header) throw new InvalidArgumentException('Select a log for this well.');
    $units=logHeader($header['curve_units'])['units'];
    $where=' FROM sf_log_samples WHERE well_id=? AND log_name=?';
    $min=num($d['from_depth']??0,'Top depth',0,1e6);
    $max=num($d['to_depth']??1e6,'Base depth',$min,1e6);
    $where.=' AND depth BETWEEN ? AND ?';
    $args[]=round($min,3);
    $args[]=round($max,3);
    $count=(int)one('SELECT COUNT(*) AS n'.$where,$args)['n'];
    $rows=[];
    $records=query("SELECT depth,readings $where ORDER BY depth LIMIT $limit OFFSET $offset",$args);
    while ($r=$records->fetch()) {
        $rows[]=['depth'=>(float)$r['depth'],'values'=>json_decode($r['readings'],true,32,JSON_THROW_ON_ERROR)];
    }
    return compact('rows','units','count','offset','limit');
}
