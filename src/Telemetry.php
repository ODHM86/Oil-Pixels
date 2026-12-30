<?php
declare(strict_types=1);

// The gateway has no credentials for a controller and cannot select a destination field.
function telemetryField(): ?int {
    $id=getenv('TELEMETRY_FIELD_ID');
    $key=getenv('TELEMETRY_TOKEN');
    if (!is_string($id) || !preg_match('/^[1-9]\d{0,9}$/D',$id) || (int)$id>4294967295
        || !is_string($key) || strlen($key)<32 || strlen($key)>512) return null;
    return (int)$id;
}

function telemetryId(mixed $id): int {
    if (!is_int($id) || $id<1 || $id>4294967295) throw new InvalidArgumentException('Use a positive numeric ID.');
    return $id;
}

function telemetrySample(array $d,int $now): array {
    $mode=choice($d['mode']??null,['production','drilling'],'mode');
    $quality=choice($d['quality']??null,['good','uncertain','bad'],'quality');
    $well=telemetryId($d['well_id']??null);
    $stamp=$d['sampled_at']??null;
    $pattern='Y-m-d\TH:i:s\Z';
    if (!is_string($stamp) || strlen($stamp)!==20
        || !($dt=DateTimeImmutable::createFromFormat('!'.$pattern,$stamp,new DateTimeZone('UTC')))
        || $dt->format($pattern)!==$stamp) {
        throw new InvalidArgumentException('Use a UTC timestamp in YYYY-MM-DDTHH:MM:SSZ format.');
    }
    $age=$now-$dt->getTimestamp();
    if ($age < -5 || $age > 600) throw new InvalidArgumentException('Check source time and clock synchronization.');
    if (array_diff(array_keys($d),['mode','well_id','quality','sampled_at','readings']))
        throw new InvalidArgumentException('Unexpected gateway property.');
    // Bounds constrain the wire format. They are not operating limits or alarm setpoints.
    $channels=$mode==='production'
        ? ['oil_stbd'=>[0,1e9],'water_bbld'=>[0,1e9],'gas_mscfd'=>[0,1e9],'whp_psia'=>[0,50000]]
        : ['md_ft'=>[0,1000000],'wob_klbf'=>[0,1000],'rpm'=>[0,5000],
           'torque_lbft'=>[0,1e7],'rop_ft_h'=>[0,10000],'bit_in'=>[.1,100]];
    // Optional channels extend older gateway payloads without requiring
    // fabricated sensor values. The alert viewer ignores absent measurements.
    $optional=$mode==='production'?['choke_pct'=>[0,100]]:[
        'pit_bbl'=>[0,1e7],'standpipe_psia'=>[0,1e5],'h2s_ppm'=>[0,1e6],
        'flow_in_gpm'=>[0,1e6],'flow_out_gpm'=>[0,1e6]
    ];
    $readings=$d['readings']??null;
    if (is_array($readings)) $channels+=array_intersect_key($optional,$readings);
    if (!is_array($readings) || array_diff_key($readings,$channels))
        throw new InvalidArgumentException('Unexpected or missing channel. Use the documented field units.');
    $values=[];
    foreach ($channels as $key=>[$min,$max]) {
        if ($quality!=='good' && !isset($readings[$key])) continue;
        $v=$readings[$key]??null;
        if (!is_float($v) && !is_int($v)) throw new InvalidArgumentException("Missing or nonnumeric channel $key.");
        $values[$key]=num($v,$key,$min,$max);
    }
    return [$well,$mode,$dt->format('Y-m-d H:i:s'),$quality,json_encode((object)$values,JSON_THROW_ON_ERROR)];
}

function storeTelemetry(array $sample,int $field): void {
    global $db;
    $db->beginTransaction();
    $well=one('SELECT id FROM sf_wells WHERE id=? AND field_id=? LOCK IN SHARE MODE',[$sample[0],$field]);
    if (!$well) throw new InvalidArgumentException('Unknown gateway well.');
    query('INSERT INTO sf_telemetry(well_id,stream,sampled_at,quality,readings) VALUES (?,?,?,?,?)',$sample);
    // Bounded cleanup on new observations. Dormant deployments can run a scheduled retention job.
    query(isPortable()?'DELETE FROM sf_telemetry WHERE rowid IN (SELECT rowid FROM sf_telemetry WHERE well_id=? AND stream=? AND sampled_at < UTC_TIMESTAMP() - INTERVAL 7 DAY ORDER BY sampled_at LIMIT 100)':'DELETE FROM sf_telemetry WHERE well_id=? AND stream=? AND sampled_at < UTC_TIMESTAMP() - INTERVAL 7 DAY ORDER BY sampled_at LIMIT 100',[$sample[0],$sample[1]]);
    $db->commit();
}

function telemetryHistory(array $d): array {
    $field=telemetryId($d['field']??null);
    $well=telemetryId($d['well_id']??null);
    $mode=choice($d['mode']??null,['production','drilling'],'mode');
    if (!one('SELECT id FROM sf_wells WHERE id=? AND field_id=?',[$well,$field]))
        throw new InvalidArgumentException('Choose a well in this field.');
    $rows=allRows("SELECT sampled_at,received_at,quality,readings FROM sf_telemetry
        WHERE well_id=? AND stream=? AND sampled_at >= UTC_TIMESTAMP() - INTERVAL 7 DAY ORDER BY sampled_at DESC LIMIT 120",[$well,$mode]);
    $points=[];
    foreach (array_reverse($rows) as $r) {
        $points[]=[
            't'=>strtotime($r['sampled_at'].' UTC'),
            'received'=>strtotime($r['received_at'].' UTC'),
            'quality'=>$r['quality'],
            'values'=>$r['quality']==='good'?json_decode($r['readings'],true,8,JSON_THROW_ON_ERROR):null
        ];
    }
    return ['enabled'=>telemetryField()===$field,'now'=>time(),'rows'=>$points];
}
