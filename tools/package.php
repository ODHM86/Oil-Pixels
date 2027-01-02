<?php
declare(strict_types=1);
// Release maintainer CLI only. Sign reviewed files already tracked in Git.
if (PHP_SAPI!=='cli') exit(1);
require_once __DIR__.'/../src/version.php';
require_once __DIR__.'/../src/Updates.php';
require_once __DIR__.'/documentation.php';
if ($argc!==4 || !class_exists('ZipArchive') || !function_exists('sodium_crypto_sign_detached'))
    exit("Usage with PHP zip and sodium: php tools/package.php <from-version[,from-version]> <private-key-file> <new.zip>\n");
[, $from, $keyfile, $out]=$argv;
$sources=explode(',',$from);
if (count(array_unique($sources))!==count($sources) || array_diff($sources,['1.1.0','1.2.0','1.2.1','1.3.0','1.4.0','1.5.0','1.6.0','1.7.0']))
    throw new InvalidArgumentException('Use 1.1.0, 1.2.0, 1.2.1, 1.3.0, 1.4.0, 1.5.0 1.6.0 or 1.7.0, optionally separated by a comma.');
// The product identifier changed in 1.4. Keep verifiers from different generations separate.
if (array_intersect(['1.4.0','1.5.0','1.6.0','1.7.0'],$sources) && count($sources)>1)
    throw new InvalidArgumentException('Build an upgrade for each Oil Pixels source version separately.');
foreach ($sources as $source) {
    if (!version_compare($source,OILPIXELS_VERSION,'<')) throw new InvalidArgumentException('Choose an earlier release.');
}
$manuals=releaseManuals();
if (!is_file($keyfile) || (fileperms($keyfile)&0077)!==0)
    throw new InvalidArgumentException('Use a private signing file readable only by its owner.');
$key=base64_decode(trim(file_get_contents($keyfile)),true);
if (!$key || strlen($key)!==SODIUM_CRYPTO_SIGN_SECRETKEYBYTES ||
    !hash_equals(RELEASE_PUBLIC_KEY,base64_encode(sodium_crypto_sign_publickey_from_secretkey($key))))
    throw new InvalidArgumentException('Unexpected signing key.');
$out=realpath(dirname($out)).DIRECTORY_SEPARATOR.basename($out);
if (file_exists($out)) throw new InvalidArgumentException('Choose a new output file.');
chdir(dirname(__DIR__));
exec('git ls-files -- src public',$paths,$rc);
if ($rc!==0 || !$paths) throw new RuntimeException('Run in the release Git checkout.');
if (array_diff($manuals,$paths) || !in_array('public/documentation.php',$paths,true))
    throw new RuntimeException('Stage all six current manuals and the documentation page in Git.');
// Old verifiers only accept runtime code. Distribute the manuals in the matching
// documentation ZIP for a package that supports 1.1.0 or 1.2.0 as its source.
$embedManuals=!array_intersect($sources,['1.1.0','1.2.0']);
$zip=new ZipArchive();
if ($zip->open($out,ZipArchive::CREATE|ZipArchive::EXCL)!==true) throw new RuntimeException('Cannot create ZIP.');
$files=[];
foreach ($paths as $path) {
    if (str_starts_with($path,'public/documentation/') && (!$embedManuals || !in_array($path,$manuals,true))) continue;
    if (!releasePath($path,OILPIXELS_VERSION) || !is_file(releaseTarget($path))) throw new RuntimeException("Review release path $path.");
    $content=file_get_contents($path);
    if ($content===false || !$zip->addFromString($path,$content)) throw new RuntimeException('File unavailable.');
    $files[$path]=hash('sha256',$content);
}
// Older installed verifiers reject any change to the internal product key.
$product=array_intersect($sources,['1.1.0','1.2.0','1.2.1','1.3.0'])?'StrataField':'Oil Pixels';
$manifest=json_encode(['product'=>$product,'displayName'=>'Oil Pixels','from'=>$sources,'version'=>OILPIXELS_VERSION,'files'=>$files],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
$zip->addFromString('manifest.json',$manifest);
$zip->addFromString('manifest.sig',sodium_crypto_sign_detached($manifest,$key));
sodium_memzero($key);
$zip->close();
foreach ($sources as $source) $check=validateRelease($out,$source);
printf("Verified %d runtime files · %s to %s\n",$check['count'],$from,$check['target']);
