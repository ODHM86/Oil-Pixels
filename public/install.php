<?php
require __DIR__.'/../src/base.php';
require __DIR__.'/../src/setup.php';
secureHeaders();
if ($_SERVER['REQUEST_METHOD']==='POST') protect(fn()=>reply(setup(requestData())));
$remote=(bool)getenv('DB_HOST');
$ok=PHP_VERSION_ID>=80200 && (extension_loaded('pdo_mysql') || (!getenv('DB_HOST') && in_array('sqlite',PDO::getAvailableDrivers(),true))) && extension_loaded('mbstring');
$locked=false;
try { if(config()) {$db=database(config()); $locked=installed();} }
catch(Throwable $e) { /* Offer a connection test on first run. */ }
if ($locked || (!$remote && is_file(LOCAL_CONFIG))) {header('Location: ./');exit;}
$hasKey=strlen(setupKey())>=16;
?>
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Set up Oil Pixels</title><link rel="icon" href="assets/mark.svg?v=1.6.0"><link rel="stylesheet" href="assets/main.css?v=1.6.0">
<script src="assets/setup.js?v=1.6.0" defer></script><script defer src="assets/es.js?v=1.6.0"></script>
<script defer src="assets/more-es.js?v=1.6.0"></script>
<script defer src="assets/language.js?v=1.6.0"></script>
</head><body class="auth">
<main class="authbox wizard">
<div class="brand"><img src="assets/oil-pixels-light.svg?v=1.6.0" width="206" height="34" alt="Oil Pixels"></div>
<div data-language-slot></div>
<div class="steps"><b>01 &nbsp; Database</b><b>02 &nbsp; Workspace</b><b>03 &nbsp; Ready</b></div>
<?php if (!$ok || !$hasKey): ?>
<h1>Prepare the server</h1>
<?php if (!$ok): ?><p>Check PHP 8.2+, pdo_mysql or pdo_sqlite, and mbstring.</p><?php endif; ?>
<?php if (!$hasKey): ?><p>Set INSTALL_TOKEN to a random value of at least 16 characters. For a traditional installation, allow the PHP process to write to the private config directory and reload.</p><?php endif; ?>
<?php else: ?>
<form id="db" method="post"><h1>Choose your database</h1>
<p><?=$remote?'Database credentials are supplied by the server. Use the installation token from your deployment secrets.':'Read your one-time setup token from the private config/install.key file. Enter the existing database to reconnect, or an empty database for a new workspace.'?></p>
<label>Setup token<input name="token" type="password" autocomplete="off" required minlength="16"></label>
<?php if (!$remote): ?>
<label>Storage<select name="driver"><?php if(extension_loaded('pdo_mysql')): ?><option value="mysql">MySQL / MariaDB</option><?php endif; ?><?php if(in_array('sqlite',PDO::getAvailableDrivers(),true)): ?><option value="sqlite">Portable · SQLite</option><?php endif; ?></select></label>
<p id="fileHint" hidden>Single server. Stop the app before moving config/oilpixels.sqlite and config/local.php together. Keep both outside the web root.</p>
<fieldset id="db-connection" style="border:0;padding:0;margin:0;min-width:0"><div class="pair"><label>Host<input name="host" value="127.0.0.1" required></label><label>Port<input name="port" type="number" value="3306" required></label></div>
<label>Database name<input name="database" value="oilpixels" required pattern="[A-Za-z0-9_]+"></label>
<div class="pair"><label>Database user<input name="user" required></label><label>Database password<input name="password" type="password" required autocomplete="off"></label></div></fieldset>
<?php endif; ?>
<button class="primary wide">Test connection &amp; continue →</button></form>
<form id="reconnect" method="post" hidden><h1>Reconnect your workspace</h1>
<p id="found" role="status"></p>
<p>Verify the original installation administrator to restore the connection. Your accounts, production records and database schema will stay in place.</p>
<label>Installer email<input name="email" type="email" required autocomplete="username" maxlength="190"></label>
<label>Installer password<input name="password" type="password" required autocomplete="current-password" maxlength="72"></label>
<div class="line"><button type="button" class="back">Back</button><button class="primary grow">Reconnect workspace →</button></div></form>
<form id="admin" method="post" hidden><h1>Create an administrator</h1>
<p id="server" role="status"></p>
<p>Use this account to add your field team and manage access.</p>
<label>Full name<input name="name" required maxlength="90" autocomplete="name"></label>
<label>Email<input name="email" type="email" required autocomplete="email"></label>
<label>Password · 12 to 72 bytes<input name="password" type="password" required autocomplete="new-password" minlength="12" maxlength="72"></label>
<label class="check"><input type="checkbox" name="sample" checked> Include Cedar Ridge, a synthetic field with 90 days of data</label>
<div class="line"><button class="back" type="button">Back</button><button class="primary grow">Install Oil Pixels →</button></div></form>
<section id="ready" hidden><h1>Workspace ready</h1><p></p><a class="primary button wide" href="./">Sign in →</a></section>
<p role="alert" id="error" hidden></p>
<noscript>Enable JavaScript to continue setup.</noscript>
<?php endif; ?>
</main></body></html>
