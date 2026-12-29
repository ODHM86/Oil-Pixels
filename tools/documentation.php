<?php
declare(strict_types=1);
// Maintainer utility. Only tracked manuals for the application version are distributable.
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../src/version.php';

/** Check the edition labels and container formats before signing or exporting.
 * Never follow a link to a document outside the release checkout.
 */
function releaseManuals(): array {
    $root=dirname(__DIR__);
    $dir='public/documentation/'.OILPIXELS_VERSION;
    $paths=[];
    foreach (['Product-Overview'=>'pptx','Workflow-Tutorials'=>'pptx','Engineering-Reference'=>'docx'] as $name=>$ext) {
        foreach (['pdf',$ext] as $type) {
            $relative="$dir/$name.$type";
            $path="$root/$relative";
            if (!is_file($path) || realpath($path)!==$path || filesize($path)<1024)
                throw new RuntimeException("Missing or invalid release manual: $relative");
            if ($type==='pdf') {
                if (file_get_contents($path,false,null,0,5)!=='%PDF-') throw new RuntimeException("Invalid PDF: $relative");
            } else {
                $doc=new ZipArchive();
                if ($doc->open($path,ZipArchive::RDONLY)!==true) throw new RuntimeException("Invalid Office file: $relative");
                $xml=$doc->getFromName($type==='pptx'?'ppt/slides/slide1.xml':'word/header1.xml');
                $doc->close();
                if (!$xml || !str_contains(strip_tags($xml),OILPIXELS_VERSION))
                    throw new RuntimeException("Check the release label in $relative");
            }
            $paths[]=$relative;
        }
    }
    return $paths;
}

if (realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__) {
    if ($argc>2) throw new InvalidArgumentException('Usage: php tools/documentation.php [new-documentation.zip]');
    $paths=releaseManuals();
    if ($argc===2) {
        $zip=new ZipArchive();
        if ($zip->open($argv[1],ZipArchive::CREATE|ZipArchive::EXCL)!==true)
            throw new RuntimeException('Choose a new ZIP file in an existing directory.');
        foreach ($paths as $path) {
            if (!$zip->addFile(dirname(__DIR__).'/'.$path,$path)) throw new RuntimeException("Cannot add $path");
        }
        if (!$zip->close()) throw new RuntimeException('Cannot save documentation ZIP.');
    }
    echo 'Verified '.count($paths).' manuals for Oil Pixels '.OILPIXELS_VERSION.PHP_EOL;
}
