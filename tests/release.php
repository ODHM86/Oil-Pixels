<?php
declare(strict_types=1);
require_once __DIR__.'/../src/Updates.php';
require_once __DIR__.'/../src/version.php';
if (PHP_SAPI!=='cli' || $argc<2 || $argc>3) exit("Usage: php tests/release.php path-to-signed-upgrade.zip [expected-source-versions]\n");
function rejectPackage(string $file,string $from): void {
    try { validateRelease($file,$from); }
    catch (InvalidArgumentException) { return; }
    throw new RuntimeException('Expected rejection.');
}
$base='public/documentation/'.STRATA_VERSION.'/';
if (!releasePath($base.'Engineering-Reference.docx',STRATA_VERSION) ||
    !releasePath($base.'Product-Overview.pdf',STRATA_VERSION) ||
    releasePath($base.'Product-Overview.pdf','1.1.0') ||
    releasePath($base.'unexpected.pdf',STRATA_VERSION) ||
    releasePath($base.'../Engineering-Reference.pdf',STRATA_VERSION) ||
    releasePath($base.'Workflow-Tutorials.php',STRATA_VERSION))
    throw new RuntimeException('Unexpected documentation package path.');
$supported=['1.1.0','1.2.0','1.2.1'];
$expected=isset($argv[2])?explode(',',$argv[2]):$supported;
if (array_diff($expected,$supported)) throw new InvalidArgumentException('Unsupported source version.');
foreach ($expected as $source) $ok=validateRelease($argv[1],$source);
foreach (array_diff($supported,$expected) as $source) rejectPackage($argv[1],$source);
if ($ok['target']!==STRATA_VERSION || !$ok['count']) throw new RuntimeException('Unexpected version.');
foreach ($ok['payload'] as $name=>$body) {
    if (file_get_contents(__DIR__.'/../'.$name)!==$body) throw new RuntimeException('Unmatched contents: '.$name);
}
rejectPackage($argv[1],STRATA_VERSION);
rejectPackage($argv[1],'1.0.0');
rejectPackage($argv[1],'1.0.1');
foreach (['manifest.sig','manifest.json','public/index.php','config/local.php'] as $name) {
    $copy=tempnam(sys_get_temp_dir(),'strata-test-');
    try {
        copy($argv[1],$copy);
        $zip=new ZipArchive();
        $zip->open($copy);
        $zip->addFromString($name,'unexpected data');
        $zip->close();
        rejectPackage($copy,$expected[0]);
    } finally { unlink($copy); }
}
echo "Verified release contents, version checks, signature checks and rejection of modified or extra files.\n";
