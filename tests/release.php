<?php
declare(strict_types=1);
require_once __DIR__.'/../src/Updates.php';
require_once __DIR__.'/../src/version.php';
if (PHP_SAPI!=='cli' || $argc!==2) exit("Usage: php tests/release.php path-to-signed-upgrade.zip\n");
function rejectPackage(string $file,string $from): void {
    try { validateRelease($file,$from); }
    catch (InvalidArgumentException) { return; }
    throw new RuntimeException('Expected rejection.');
}
$ok=validateRelease($argv[1],'1.1.0');
if ($ok['target']!==STRATA_VERSION || !$ok['count']) throw new RuntimeException('Unexpected version.');
foreach ($ok['payload'] as $name=>$body) {
    if (file_get_contents(__DIR__.'/../'.$name)!==$body) throw new RuntimeException('Unmatched contents: '.$name);
}
rejectPackage($argv[1],STRATA_VERSION);
rejectPackage($argv[1],'1.0.0');
foreach (['manifest.sig','manifest.json','public/index.php','config/local.php'] as $name) {
    $copy=tempnam(sys_get_temp_dir(),'strata-test-');
    try {
        copy($argv[1],$copy);
        $zip=new ZipArchive();
        $zip->open($copy);
        $zip->addFromString($name,'unexpected data');
        $zip->close();
        rejectPackage($copy,'1.1.0');
    } finally { unlink($copy); }
}
echo "Verified release contents, version checks, signature checks and rejection of modified or extra files.\n";
