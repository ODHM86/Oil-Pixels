<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') exit;
require __DIR__.'/../src/base.php';
require __DIR__.'/../src/setup.php';
try {
    $db=database(config()??[]);
    if (!installed()) throw new RuntimeException('Install the workspace first.');
    $db->beginTransaction();
    $n=importPapers($argv[1]??PAPER_FILE);
    $db->commit();
    echo "$n citation records processed.\n";
} catch(Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR,'Import failed. '.$e->getMessage()."\n"); exit(1);
}
