<?php
declare(strict_types=1);
/** Append-only completion routing on the existing transactional project ledger.
 * The existing well ID identifies a wellbore. Route revisions are effective at
 * midnight on the given report date. A disconnected revision ends a route.
 * Call after login and CSRF verification, before opening other transactions.
 */
function assetLinks(array $d): array {
    global $db,$user;
    $field=bulkInteger($d['field']??null,'field');
    if (!one('SELECT id FROM sf_fields WHERE id=?',[$field])) fail('Select a field.');
    if (($d['op']??null)==='list') {
        $records=allRows("SELECT id,data,updated_at,updated_by FROM sf_projects WHERE kind='asset_link' AND field_id=? ORDER BY id DESC",[$field]);
        return ['rows'=>array_map(function($r){
            $r['data']=json_decode($r['data'],true,16,JSON_THROW_ON_ERROR);
            return $r;
        },$records)];
    }
    if (!empty($user['guest']) || $user['role']==='viewer') fail('Read-only account.',403);
    if (($d['op']??null)!=='append') fail('Select a valid operation.');
    $well=bulkInteger($d['well_id']??null,'well');
    $date=clean($d['effective']??'','date',10);
    if (!preg_match('/^(19|20)\d\d-\d\d-\d\d$/D',$date) ||
        !checkdate((int)substr($date,5,2),(int)substr($date,-2),(int)substr($date,0,4))) fail('Invalid date.');
    $data=['field_id'=>$field,'well_id'=>$well,'effective'=>$date,'schema_version'=>'2.0.0'];
    foreach (['pad','completion','node','flowline'] as $k)
        $data[$k]=clean($d[$k]??'',$k,80);
    $data['status']=choice($d['status']??null,['connected','disconnected'],'status');
    // One revision per field, well, completion and day. The unique project
    // key prevents two concurrent writers from replacing the same revision.
    $key=hash('sha256',json_encode([$field,$well,$data['completion']],JSON_THROW_ON_ERROR));
    $data['completion_id']=$key;
    $name=$key.'-'.$date;
    $db->beginTransaction();
    if (!one('SELECT id FROM sf_wells WHERE id=? AND field_id=? FOR UPDATE',[$well,$field])) {
        $db->rollBack();fail('Select a well in the current field.');
    }
    if (one("SELECT id FROM sf_projects WHERE field_id=? AND kind='asset_link' AND name=?",[$field,$name])) {
        $db->rollBack();fail('A route for this completion and date already exists.',409);
    }
    query('INSERT INTO sf_projects(field_id,kind,name,data,updated_by) VALUES(?,?,?,?,?)',
        [$field,'asset_link',$name,json_encode($data,JSON_THROW_ON_ERROR),$user['id']]);
    $id=(int)$db->lastInsertId();
    audit('Completion routing',$name,['id'=>$id,'after'=>$data]);
    $db->commit();
    return ['id'=>$id];
}
