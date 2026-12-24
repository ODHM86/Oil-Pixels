<?php
declare(strict_types=1);
// Release maintainer CLI only. Sign reviewed files already tracked in Git.
if (PHP_SAPI!=='cli') exit(1);
require_once __DIR__.'/../src/version.php';
require_once __DIR__.'/../src/Updates.php';
if ($argc!==4 || !class_exists('ZipArchive') || !function_exists('sodium_crypto_sign_detached'))
    exit("Usage with PHP zip and sodium: php tools/package.php <from-version> <private-key-file> <new.zip>\n");
[, $from, $keyfile, $out]=$argv;
if (!preg_match('/^\d+\.\d+\.\d+$/D',$from) || !version_compare($from,STRATA_VERSION,'<'))
    throw new InvalidArgumentException('Choose a supported earlier version.');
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
$zip=new ZipArchive();
if ($zip->open($out,ZipArchive::CREATE|ZipArchive::EXCL)!==true) throw new RuntimeException('Cannot create ZIP.');
$files=[];
foreach ($paths as $path) {
    if (!releasePath($path) || !is_file(releaseTarget($path))) throw new RuntimeException("Review release path $path.");
    $content=file_get_contents($path);
    if ($content===false || !$zip->addFromString($path,$content)) throw new RuntimeException('File unavailable.');
    $files[$path]=hash('sha256',$content);
}
$manifest=json_encode(['product'=>'StrataField','from'=>[$from],'version'=>STRATA_VERSION,'files'=>$files],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
$zip->addFromString('manifest.json',$manifest);
$zip->addFromString('manifest.sig',sodium_crypto_sign_detached($manifest,$key));
sodium_memzero($key);
$zip->close();
$check=validateRelease($out,$from);
printf("Verified %d runtime files · %s to %s\n",$check['count'],$from,$check['target']);
