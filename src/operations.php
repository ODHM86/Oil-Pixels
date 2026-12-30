<?php
declare(strict_types=1);
require_once __DIR__.'/History.php';

function saveWell(array $d): void {
    global $db;
    $name=clean($d['name']??null,'well name');
    $values=[
        'name'=>$name,
        'status'=>choice($d['status']??null,['Producing','Shut in','Workover','Idle'],'status'),
        'lift'=>choice($d['lift']??null,['Natural flow','ESP','Gas lift','Rod pump','PCP','Other'],'lift type')
    ];
    foreach(['tvd'=>[1,60000],'md'=>[1,90000],'tubing_id'=>[.1,36],'api'=>[1,100],'gas_sg'=>[.1,4],
        'temp_f'=>[1,600],'pr'=>[1,50000],'pi'=>[.0001,100000],'rsb'=>[0,100000]] as $k=>[$min,$max]) {
        $values[$k]=num($d[$k]??null,$k,$min,$max);
    }
    if ($values['md']<$values['tvd']) throw new InvalidArgumentException('MD must be at least TVD.');
    $before=null;
    if (!empty($d['id'])) {
        $before=assetSnapshot('well',(int)$d['id']);
        if (!$before || $before['version']!==(int)($d['version']??0)) fail('The well changed. Reload before editing.',409);
        $set=implode('=?,',array_keys($values)).'=?';
        query("UPDATE sf_wells SET $set, version=version+1 WHERE id=?",[...array_values($values),$d['id']]);
    } else {
        if (!one('SELECT id FROM sf_fields WHERE id=?',[$d['field_id']??0])) throw new InvalidArgumentException('Select a field first.');
        query('INSERT INTO sf_wells(field_id,name,status,lift,tvd,md,tubing_id,api,gas_sg,temp_f,pr,pi,rsb) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',[$d['field_id'],...array_values($values)]);
    }
    $wellId=$before['id']??(int)$db->lastInsertId();
    if (!$before || array_key_exists('reservoir',$d)) {
        if ($before) $before['reservoir']=one('SELECT r.name FROM sf_well_reservoirs a JOIN sf_reservoirs r ON r.id=a.reservoir_id WHERE a.well_id=?',[$wellId])['name']??null;
        $values['reservoir']=assetName($d['reservoir']??'');
        assignReservoir($before['field_id']??(int)$d['field_id'],$wellId,$values['reservoir']);
    }
    rememberAsset('well',$wellId,$name,$before);
    audit($before?'Updated well':'Added well',$name,['before'=>$before,'after'=>$values]);
}
/**
 * Save one daily report in the authenticated writer transaction. Resolve
 * optional gas after taking the revision lock, including in the legacy importer.
 * The audit and undo snapshot must preserve null alongside numeric volumes.
 */
function writeProduction(array $d,?array &$legacyUndo=null): void {
    global $user,$db;
    $w=one('SELECT w.id,w.name,f.name AS field FROM sf_wells w JOIN sf_fields f ON f.id=w.field_id WHERE w.id=?',[$d['well_id']??0]);
    if (!$w) throw new InvalidArgumentException('Select a well in this field.');
    $day=ymd($d['day']??null);
    $before=null;
    if (!empty($d['id'])) {
        $before=one('SELECT * FROM sf_production WHERE id=? FOR UPDATE',[$d['id']]);
        if (!$before || $before['version']!==(int)($d['version']??0)) fail('Another user changed this record. Reload and review it.',409);
    }
    $oil=round(num($d['oil']??null,'oil',0,1e9),3);
    $gas=productionGas($d,$oil,$before);
    $water=round(num($d['water']??null,'water',0,1e9),3);
    $hours=round(num($d['hours']??null,'hours',0,24),3);
    if (!$hours && ($oil>0 || $gas>0 || $water>0)) throw new InvalidArgumentException('Nonzero volumes require positive producing hours.');
    $values=compact('oil','gas','water','hours');
    $values['whp']=($d['whp']??'')===''?null:round(num($d['whp'],'Wellhead pressure',.001,50000),3);
    $values['notes']=clean($d['notes']??'','notes',500,true);
    if ($before) {
        query('UPDATE sf_production SET well_id=?, day=?,oil=?,gas=?,water=?,hours=?,whp=?,notes=?,updated_by=?,version=version+1 WHERE id=?',
          [$w['id'],$day,...array_values($values),$user['id'],$d['id']]);
    } else {
        query('INSERT INTO sf_production(well_id,day,oil,gas,water,hours,whp,notes,updated_by) VALUES(?,?,?,?,?,?,?,?,?)',
          [$w['id'],$day,...array_values($values),$user['id']]);
    }
    $undoRow=[$before['id']??(int)$db->lastInsertId(),1+($before['version']??0),$before];
    if ($legacyUndo!==null) $legacyUndo[]=$undoRow;
    else rememberProduction("Production · {$w['field']} / {$w['name']} · $day",[$undoRow]);
    audit($before?'Corrected production':'Recorded production',"{$w['field']} / {$w['name']} · $day",['before'=>$before,'after'=>['day'=>$day,'well_id'=>$w['id']]+$values]);
}
/**
 * Assemble a field overview as of an inclusive accounting date.
 * Each well can have a different most recent report. Daily totals must use the
 * actual date of every report, never carry forward a well's last observation.
 * SUM ignores nulls, so require complete gas coverage for each reported group.
 */
function dashboard(array $d): array {
    $fields=allRows("SELECT f.id,f.name,f.demo,b.name basin,r.name region,c.name country,a.version
        FROM sf_fields f JOIN sf_field_basins a ON a.field_id=f.id JOIN sf_basins b ON b.id=a.basin_id
        JOIN sf_regions r ON r.id=b.region_id JOIN sf_countries c ON c.id=r.country_id ORDER BY f.demo,f.name");
    $field=(int)($d['field']??0)?:($fields[0]['id']??0);
    // A deleted field should never strand the workspace on an invalid selection.
    if (!in_array($field,array_column($fields,'id'),true)) $field=$fields[0]['id']??0;
    $last=one("SELECT MAX(p.day) AS day FROM sf_production p JOIN sf_wells w ON w.id=p.well_id WHERE w.field_id=?",[$field])['day'];
    $end=ymd(($d['end']??'')?:($last?:date('Y-m-d')));
    $days=bulkInteger($d['days']??30,'days',1,73049);
    $start=date('Y-m-d',strtotime("$end -".($days-1)." days"));
    if ($start<'1900-01-01') {
        $start='1900-01-01';
        $days=1+(int)((strtotime($end)-strtotime($start))/86400);
    }
    $reservoirs=allRows("SELECT id,name FROM sf_reservoirs WHERE field_id=? ORDER BY name",[$field]);
    $wells=allRows("SELECT w.*,r.name reservoir,r.id reservoir_id,p.day,p.oil,p.gas,p.water,p.hours,p.whp FROM sf_wells w
        LEFT JOIN sf_well_reservoirs a ON a.well_id=w.id LEFT JOIN sf_reservoirs r ON r.id=a.reservoir_id AND r.field_id=w.field_id
        LEFT JOIN sf_production p
        ON p.well_id=w.id AND p.day=(SELECT MAX(z.day) FROM sf_production z WHERE z.well_id=w.id AND z.day<=?)
        WHERE w.field_id=? ORDER BY w.name",[$end,$field]);
    $series=allRows("SELECT p.day,SUM(p.oil) oil,CASE WHEN COUNT(p.gas)=COUNT(*) THEN SUM(p.gas) END gas,SUM(p.water) water,COUNT(*) reports
        FROM sf_production p JOIN sf_wells w ON w.id=p.well_id WHERE w.field_id=? AND p.day BETWEEN ? AND ? GROUP BY p.day ORDER BY p.day",[$field,$start,$end]);
    $cases=allRows("SELECT c.id,c.name,c.mode,c.well_id,c.created_at,u.name AS author,w.name well,f.name field FROM sf_cases c
        JOIN sf_users u ON u.id=c.created_by LEFT JOIN sf_wells w ON w.id=c.well_id LEFT JOIN sf_fields f ON f.id=w.field_id ORDER BY c.id DESC");
    $undo=latestUndo();
    $unassigned=emptyBranches();
    return compact('undo','unassigned','reservoirs','fields','field','wells','series','cases','start','end','days','last');
}
function production(array $d): array {
    $args=[(int)$d['field'],ymd($d['start']??null),ymd($d['end']??null)];
    $where=" FROM sf_production p JOIN sf_wells w ON w.id=p.well_id WHERE w.field_id=? AND p.day BETWEEN ? AND ?";
    if(!empty($d['well'])) { $where.=' AND p.well_id=?'; $args[]=(int)$d['well']; }
    if (!empty($d['reservoir'])) {
        $where.=' AND EXISTS (SELECT 1 FROM sf_well_reservoirs a WHERE a.well_id=w.id AND a.reservoir_id=?)';
        $args[]=(int)$d['reservoir'];
    }
    $total=one("SELECT COUNT(*) AS n, SUM(p.oil) oil, CASE WHEN COUNT(p.gas)=COUNT(*) THEN SUM(p.gas) END gas, SUM(p.water) water $where",$args);
    $offset=max(0,(int)($d['offset']??0));
    $limit=!empty($d['export'])?1000:50;
    $rows=allRows("SELECT p.*, w.name well $where ORDER BY day DESC, w.name LIMIT $limit OFFSET $offset",$args);
    $series=!empty($d['export'])?[]:allRows("SELECT p.day,SUM(p.oil) oil,CASE WHEN COUNT(p.gas)=COUNT(*) THEN SUM(p.gas) END gas,SUM(p.water) water,AVG(p.whp) whp,COUNT(p.whp) whp_n
        $where GROUP BY p.day ORDER BY p.day",$args);
    return compact('rows','total','series');
}
function papers(array $d): array {
    global $user;
    $text=clean($d['q']??'','search',140,true);
    $args=[$user['id']];
    $where=" FROM sf_papers p LEFT JOIN sf_bookmarks b ON p.doi=b.doi AND b.user_id=? WHERE 1=1";
    if (!empty($d['topic'])) { $where.=' AND topic=?'; $args[]=$d['topic']; }
    if (!empty($d['saved'])) $where.=' AND b.doi IS NOT NULL';
    if ($text!=='') {
        $where.=" AND (p.title LIKE ? OR p.authors LIKE ? OR p.doi LIKE ? OR p.publication LIKE ?)";
        $args=array_merge($args,array_fill(0,4,'%'.addcslashes($text,'\\%_').'%'));
    }
    $count=one("SELECT COUNT(*) n $where",$args)['n'];
    $offset=max(0,(int)($d['offset']??0));
    $rows=allRows("SELECT p.*,b.doi IS NOT NULL AS saved $where ORDER BY p.year DESC,p.doi LIMIT 25 OFFSET $offset",$args);
    $topics=allRows('SELECT topic,COUNT(*) AS n FROM sf_papers GROUP BY topic ORDER BY topic');
    return compact('rows','topics','count');
}
