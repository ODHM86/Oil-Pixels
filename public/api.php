<?php
declare(strict_types=1);
require __DIR__.'/../src/base.php';
require __DIR__.'/../src/operations.php';
require __DIR__.'/../src/Engineering.php';
require __DIR__.'/../src/Assets.php';
require __DIR__.'/../src/Bulk.php';
require_once __DIR__.'/../src/Platform.php';
require_once __DIR__.'/../src/Telemetry.php';
require_once __DIR__.'/../src/Modules.php';
require_once __DIR__.'/../src/OPM.php';
require_once __DIR__.'/../src/Links.php';
secureHeaders();
protect(function() {
    global $db,$user;
    $d=requestData();
    $action=$d['action']??'';
    $db=database(config()??[]);
    $sid=hash('sha256',sessionCookie());
    if ($action==='login') {
        $email=strtolower(clean($d['email']??'','email',190));
        $key=hash('sha256',$email.'|'.$_SERVER['REMOTE_ADDR']);
        query('DELETE FROM sf_attempts WHERE started_at < NOW() - INTERVAL 15 MINUTE');
        query('INSERT INTO sf_attempts(id,failures,started_at) VALUES(?,1,NOW()) ON DUPLICATE KEY UPDATE failures=failures+1',[$key]);
        if (one('SELECT failures FROM sf_attempts WHERE id=?',[$key])['failures']>10) fail('Too many attempts. Try again in 15 minutes.',429);
        $u=one("SELECT id,password_hash FROM sf_users WHERE email=? AND enabled=1",[$email]);
        if (!password_verify((string)($d['password']??''),$u['password_hash']??'$2y$12$wNcch1jThfYdHUWajkzBR.KiGDo6XnyZWW8TUXgn5axBauUOHusJ.') || !$u) fail('Invalid email or password.',401);
        query('DELETE FROM sf_attempts WHERE id=?',[$key]);
        query('DELETE FROM sf_sessions WHERE id=? OR expires_at<=NOW()',[$sid]);
        $secret=bin2hex(random_bytes(32));
        query('INSERT INTO sf_sessions(id,user_id,csrf,expires_at) VALUES(?,?,?,NOW()+INTERVAL 8 HOUR)',[hash('sha256',$secret),$u['id'],bin2hex(random_bytes(32))]);
        cookieSession($secret);
        reply(['ok'=>true]);
    }
    $cookie=sessionCookie();
    if ($action==='guestLogin') {
        if (!installed() || !in_array('sqlite',PDO::getAvailableDrivers(),true) || getenv('SF_GUEST')==='0') fail('Guest access unavailable.',403);
        cookieSession('guest-'.bin2hex(random_bytes(32)));
        reply(['ok'=>true]);
    }
    if (preg_match('/^guest-[a-f0-9]{64}$/D',$cookie)) {
        if (getenv('SF_GUEST')==='0' || !installed() || !in_array('sqlite',PDO::getAvailableDrivers(),true)) fail('Sign in to continue.',401);
        if (!in_array($action,['init','dashboard','production','compute','papers','telemetry','wellLogs','logSamples','projects','modules','ptaAddon','opm','assetLinks','logout'],true))
            fail('Guest demo is read-only.',403);
        $user=guestWorkspace($sid,$action==='papers');
    } else $user=one('SELECT u.id,u.email,u.name,u.role,s.csrf FROM sf_sessions s JOIN sf_users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>NOW() AND u.enabled=1',[$sid]);
    if (!$user) fail('Sign in to continue.',401);
    if ($action==='init') {
        $user['installer']=$user['role']==='admin' && (int)$user['id']===installerId();
        $ready=platformReady();
        // Older installations can reach the migration screen before sf_modules exists.
        $user['automatedPTA']=$ready && empty($user['guest']) && PtaAddon::status()['installed'];
        reply(['user'=>$user,'schema'=>Engineering::schema(),'upgrade'=>!$ready,'version'=>OILPIXELS_VERSION]);
    }
    if (!hash_equals($user['csrf'],$_SERVER['HTTP_X_CSRF']??'')) fail('Refresh this page to renew your session.',403);
    if ($action==='upgrade') {
        upgradePlatform();
        reply(['ok'=>true]);
    }
    if ($action!=='logout' && !platformReady()) fail('Sign in as the original installer to upgrade the database for Oil Pixels '.OILPIXELS_VERSION.'.',409);
    switch ($action) {
        case 'modules': reply(moduleRequest($d));
        case 'ptaAddon': reply(PtaAddon::request($d));
        case 'opm': reply(opmRequest($d));
        case 'assetLinks': reply(assetLinks($d));
        case 'telemetry': reply(!empty($user['guest'])?['enabled'=>false,'now'=>time(),'rows'=>[]]:telemetryHistory($d));
        case 'projects':
        case 'project': reply(readProjects($d));
        case 'administration':
            requireInstaller();
            reply(['version'=>OILPIXELS_VERSION,'migrations'=>allRows('SELECT version,applied_at FROM sf_migrations ORDER BY applied_at DESC,version DESC'),
                'ptaAddon'=>PtaAddon::status(),'gatewayField'=>telemetryField(),'signedPackages'=>class_exists('ZipArchive') && function_exists('sodium_crypto_sign_verify_detached')]);
        case 'wellLogs': reply(wellLogs($d));
        case 'logSamples': reply(logSamples($d));
        case 'logout': query('DELETE FROM sf_sessions WHERE id=?',[$sid]); cookieSession('');reply(['ok'=>true]);
        case 'dashboard': reply(dashboard($d));
        case 'production': reply(production($d));
        case 'papers': reply(papers($d));
        case 'bookmark':
            query(!empty($d['save'])?'INSERT IGNORE INTO sf_bookmarks(user_id,doi) VALUES(?,?)':'DELETE FROM sf_bookmarks WHERE user_id=? AND doi=?',[$user['id'],$d['doi']]);reply(['ok'=>true]);
        case 'compute': reply(Engineering::run($d['mode'],$d['inputs']??[]));
        case 'case':
            $case=one('SELECT * FROM sf_cases WHERE id=?',[$d['id']]);
            if (!$case) fail('Case unavailable.',404);
            $case['result']=json_decode($case['result'],true);
            reply($case);
        case 'users':
            requireInstaller();
            reply(['rows'=>allRows("SELECT id,name,email,role,enabled FROM sf_users ORDER BY name")]);
        case 'audit':
            requireInstaller();
            $offset=max(0,(int)($d['offset']??0));
            reply(['rows'=>allRows("SELECT a.*,u.name FROM sf_audit a JOIN sf_users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 50 OFFSET $offset"),'count'=>one("SELECT COUNT(*) n FROM sf_audit")['n']]);
        case 'password':
            $prev=one('SELECT password_hash FROM sf_users WHERE id=?',[$user['id']]);
            if (!password_verify($d['old']??'',$prev['password_hash'])) fail('Incorrect current password.');
            $new=$d['password']??'';
            if (strlen($new)<12 || strlen($new)>72 || str_contains($new,"\0")) fail('Use 12–72 bytes.');
            $db->beginTransaction();
            query("UPDATE sf_users SET password_hash=? WHERE id=?",[password_hash($new,PASSWORD_DEFAULT),$user['id']]);
            query("DELETE FROM sf_sessions WHERE user_id=? AND id<>?",[$user['id'],$sid]);
            audit('Password changed',$user['name']);
            $db->commit();
            reply(['ok'=>true]);
    }
    if ($user['role']==='viewer') fail('Read-only account.',403);
    if ($action==='saveProject') reply(saveProject($d));
    if ($action==='bulkPreview') reply(bulkPreview($d));
    if ($action==='bulkCommit') reply(bulkCommit($d));
    $db->beginTransaction();
    switch ($action) {
        case 'deleteAsset': deleteAsset($d);break;
        case 'mapLogTypes': mapLogTypes($d);break;
        case 'undo': undoLatest($d);break;
        case 'addUser':
        case 'toggleUser':
            requireInstaller();
            if ($action==='addUser') {
                account($d,choice($d['role'],['viewer','engineer'],'role'));
                audit('Account created',$d['email'].' · '.$d['role']);
            } else {
                $id=(int)$d['id'];
                if ($id===$user['id']) fail('You cannot disable your own account.');
                query('UPDATE sf_users SET enabled=? WHERE id=?',[(int)!empty($d['enabled']),$id]);
                query('DELETE FROM sf_sessions WHERE user_id=?',[$id]);
                audit('Account access','User '.$id.(!empty($d['enabled'])?' enabled':' disabled'));
            }
            break;
        case 'field': $id=saveField($d);break;
        case 'reservoir': addReservoir($d);break;
        case 'well': saveWell($d);break;
        case 'record': writeProduction($d);break;
        case 'import':
            if (empty($d['rows']) || count($d['rows'])>2000) fail('Use 1–2,000 data rows per batch.');
            $legacyUndo=[];
            foreach ($d['rows'] as $i=>$row) {
                unset($row['id']);
                try {writeProduction($row,$legacyUndo);}
                catch (InvalidArgumentException $e) {throw new InvalidArgumentException('Data row '.($i+1).'. '.$e->getMessage());}
                catch(PDOException $e) {
                    // SQLite reports all constraints as 19. Only normalize the unique well/day collision.
                    $duplicate=($e->errorInfo[1]??0)===1062 ||
                        (isPortable() && str_contains($e->getMessage(),'UNIQUE constraint failed: sf_production.well_id, sf_production.day'));
                    if ($duplicate) throw new InvalidArgumentException('Duplicate well and date at data row '.($i+1).'. No rows imported.');
                    throw $e;
                }
            }
            rememberProduction('Imported '.count($legacyUndo).' reports',$legacyUndo);
            break;
        case 'saveCase':
            $result=Engineering::run($d['mode'],$d['inputs']);
            $name=clean($d['name'],'case name',120);
            query("INSERT INTO sf_cases(name,mode,well_id,result,created_by) VALUES (?,?,?,?,?)",[$name,$d['mode'],($d['well_id']??null)?:null,json_encode($result,JSON_THROW_ON_ERROR),$user['id']]);
            audit('Saved case',$name.' · '.$d['mode']);
            break;
        default: fail('Unknown action.',404);
    }
    $db->commit();
    reply(['ok'=>true,'id'=>$id??null]);
});
