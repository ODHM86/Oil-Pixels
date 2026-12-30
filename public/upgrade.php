<?php
declare(strict_types=1);
require_once __DIR__.'/../src/base.php';
require_once __DIR__.'/../src/Updates.php';
if (is_file(__DIR__.'/../src/version.php')) require_once __DIR__.'/../src/version.php';
secureHeaders();
protect(function() {
    global $db,$user,$current;
    if (!empty($_SERVER['PATH_INFO'])) fail('Unavailable.',404);
    $db=database(config()??[]);
    $session=hash('sha256',sessionCookie());
    $user=one('SELECT u.id,u.role,u.password_hash,s.csrf FROM sf_sessions s JOIN sf_users u ON s.user_id=u.id WHERE s.id=? AND s.expires_at>NOW() AND u.enabled=1',[$session]);
    if (!$user) {
        if ($_SERVER['REQUEST_METHOD']==='GET') {header('Location: ./');exit;}
        fail('Sign in again to continue.',401);
    }
    requireInstaller();
    $current=defined('OILPIXELS_VERSION')?OILPIXELS_VERSION:'1.1.0';
    if (!defined('OILPIXELS_VERSION')) {
        try { $supported=one("SELECT version FROM sf_migrations WHERE version='1.1.0'"); }
        catch (PDOException $e) { $supported=null; }
        if (!$supported) fail('The one-time upgrade bridge requires a working version 1.1.0 installation.',409);
    }
    if ($_SERVER['REQUEST_METHOD']==='GET') return;
    if ($_SERVER['REQUEST_METHOD']!=='POST' || !hash_equals($user['csrf'],$_SERVER['HTTP_X_CSRF']??'')) fail('Refresh the administration page.',403);
    if (!httpsOn() && !in_array($_SERVER['REMOTE_ADDR']??'',['127.0.0.1','::1'],true)) fail('Use HTTPS to update the application.',403);
    $upload=$_FILES['package']??[];
    if (($upload['error']??1)!==UPLOAD_ERR_OK || !is_uploaded_file($upload['tmp_name']) || $upload['size']>16000000)
        fail('Upload a signed ZIP up to 16 MB. Check server upload limits.');
    $summary=validateRelease($upload['tmp_name'],$current);
    [$changes,$writable]=releaseChanges($summary['payload']);
    unset($summary['payload']);
    $summary+=['writable'=>$writable,'changed'=>count($changes)];
    if (($_POST['step']??'')==='inspect') reply($summary);
    if (($_POST['step']??'')!=='install' || !hash_equals($summary['digest'],(string)($_POST['digest']??'')) ||
        ($_POST['backup']??'')!=='yes') fail('Review the same package and confirm your backup.');
    if (!$writable) fail('Read-only installation. Deploy the corresponding application image or use a maintenance window with a writable application directory.');
    $attempt=hash('sha256','release|'.$user['id']);
    query('DELETE FROM sf_attempts WHERE id=? AND started_at<NOW()-INTERVAL 15 MINUTE',[$attempt]);
    query('INSERT INTO sf_attempts(id,failures,started_at) VALUES(?,1,NOW()) ON DUPLICATE KEY UPDATE failures=failures+1',[$attempt]);
    if (one('SELECT failures FROM sf_attempts WHERE id=?',[$attempt])['failures']>5) fail('Retry in 15 minutes.',429);
    if (!password_verify((string)($_POST['password']??''),$user['password_hash'])) fail('Check the installer account password.',403);
    query('DELETE FROM sf_attempts WHERE id=?',[$attempt]);
    installRelease($changes,$summary);
    reply(['installed'=>true,'target'=>$summary['target']]);
});
?>
<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="assets/mark.svg?v=1.5.0"><title>Package upgrade · Oil Pixels</title>
<link rel="stylesheet" href="assets/main.css?v=1.5.0"><script defer src="assets/upgrade.js?v=1.5.0"></script><script defer src="assets/es.js?v=1.5.0"></script>
<script defer src="assets/more-es.js?v=1.5.0"></script>
<script defer src="assets/language.js?v=1.5.0"></script>
</head>
<body class="auth"><main class="authbox wizard">
<div class="brand"><img src="assets/oil-pixels-light.svg?v=1.5.0" width="206" height="34" alt="Oil Pixels"></div>
<div data-language-slot></div><small>Administration &nbsp; / &nbsp; Installed version <?=htmlspecialchars($current)?></small>
<h1>Package upgrade</h1>
<form id="upgradeForm" data-csrf="<?=htmlspecialchars($user['csrf'])?>">
<p>Choose the signed upgrade ZIP. Oil Pixels checks the release signature, version and contents before making changes.</p>
<label>Upgrade package<input type="file" name="package" accept=".zip" required></label>
<p id="summary" hidden></p>
<section id="confirm" hidden>
<p>Keep traffic paused until you can open the workspace and finish any required database upgrade. Your configuration and field records stay in place. For immutable containers, deploy the matching image instead.</p>
<label class="check"><input type="checkbox" name="backup" value="yes">I have backed up the files and database and paused other instances.</label>
<label>Installer password<input name="password" type="password" autocomplete="current-password"></label>
</section>
<p role="alert" id="error" hidden></p>
<button class="primary wide" id="apply">Verify package</button>
</form>
<p id="complete" hidden></p>
<a class="button wide" id="back" href="./">Return to workspace</a>
</main></body></html>
