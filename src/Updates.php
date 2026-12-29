<?php
declare(strict_types=1);

// Also shipped in the one-time v1.1.0 bridge. Never trust a key from an upload.
const RELEASE_PUBLIC_KEY='L57LfVHpHW9dlra0E71LESVnWM+uf8epFiVVZpW2N7Y=';
function installerId(): ?int {
    try {
        $row=one('SELECT installer_id FROM sf_installation WHERE singleton=1');
        if ($row) return (int)$row['installer_id'];
    } catch (PDOException $e) { if ($e->getCode()!=='42S02') throw $e; }
    // A legacy install records the creating user in its immutable setup event.
    // Never substitute an arbitrary administrator or assume AUTO_INCREMENT starts at 1.
    $event=one("SELECT user_id FROM sf_audit WHERE action='Installation' ORDER BY id LIMIT 1");
    return $event?(int)$event['user_id']:null;
}
function requireInstaller(): void {
    global $user;
    if (($user['role']??'')!=='admin' || (int)$user['id']!==installerId())
        fail('Only the original installation administrator has access.',403);
}
// Only accept the six known public manuals for the signed target version.
// A package must never change manuals belonging to an earlier release.
function releasePath(string $name,?string $target=null): bool {
    if ($target!==null && preg_match('/^\d+\.\d+\.\d+$/D',$target)) {
        $base='public/documentation/'.$target.'/';
        if (str_starts_with($name,$base)) {
            return (bool)preg_match('/^(?:Engineering-Reference\.(?:docx|pdf)|(?:Product-Overview|Workflow-Tutorials)\.(?:pdf|pptx))$/D',substr($name,strlen($base)));
        }
    }
    return (bool)preg_match('~^(?:src/[A-Za-z0-9_-]+\.(?:php|sql)|public/[A-Za-z0-9_-]+\.php|public/(?:assets|samples)/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:js|css|svg|json|txt|csv))$~D',$name);
}
function validateRelease(string $zipPath,string $current): array {
    if (!class_exists('ZipArchive') || !function_exists('sodium_crypto_sign_verify_detached'))
        throw new InvalidArgumentException('Enable the PHP zip and sodium extensions to verify signed packages.');
    $z=new ZipArchive();
    if ($z->open($zipPath,ZipArchive::RDONLY)!==true) throw new InvalidArgumentException('Choose an Oil Pixels upgrade ZIP.');
    try {
        if ($z->numFiles<3 || $z->numFiles>502) throw new InvalidArgumentException('Invalid package size.');
        $raw=$z->getFromName('manifest.json',131073);
        $sig=$z->getFromName('manifest.sig',65);
        if (!$raw || strlen($raw)>131072 || !$sig || strlen($sig)!==64 ||
            !sodium_crypto_sign_verify_detached($sig,$raw,base64_decode(RELEASE_PUBLIC_KEY,true)))
            throw new InvalidArgumentException('Release signature missing or invalid. Use the signed upgrade ZIP.');
        $m=json_decode($raw,true,12);
        // Previous clients require their exact legacy identifier on a signed upgrade.
        $legacy=in_array($current,['1.1.0','1.2.0','1.2.1','1.3.0'],true) && ($m['product']??null)==='StrataField';
        if ((!$legacy && ($m['product']??null)!=='Oil Pixels') || !preg_match('/^\d+\.\d+\.\d+$/D',$m['version']??'')
            || !is_array($m['files']??null) || !isset($m['files']['src/version.php']) || !isset($m['files']['public/index.php'])
            || !in_array($current,$m['from']??[],true) || !version_compare($m['version'],$current,'>'))
            throw new InvalidArgumentException("Package does not upgrade version $current. Check the current and target versions.");
        $files=[]; $seen=[]; $bytes=0;
        for ($i=0;$i<$z->numFiles;$i++) {
            $stat=$z->statIndex($i);
            $name=$stat['name'];
            if (isset($seen[$name])) throw new InvalidArgumentException('Duplicate path in release.');
            $seen[$name]=true;
            if ($name==='manifest.json' || $name==='manifest.sig') continue;
            if (!releasePath($name,$m['version']) || !isset($m['files'][$name]) || $stat['size']>6000000 || ($bytes+=$stat['size'])>24000000)
                throw new InvalidArgumentException('Unexpected file or oversized release.');
            $content=$z->getFromIndex($i,$stat['size']+1);
            if ($content===false || !hash_equals($m['files'][$name],hash('sha256',$content)))
                throw new InvalidArgumentException("Checksum mismatch for $name.");
            $files[$name]=$content;
        }
        if (count($files)!==count($m['files'])) throw new InvalidArgumentException('Missing release files.');
        return ['target'=>$m['version'],'current'=>$current,'count'=>count($files),'bytes'=>$bytes,
            'digest'=>hash('sha256',$raw),'payload'=>$files];
    } finally { $z->close(); }
}
function releaseTarget(string $name): string {
    $p=dirname(__DIR__);
    foreach (explode('/',$name) as $part) {
        $p.='/'.$part;
        if (is_link($p)) throw new InvalidArgumentException('Updates cannot replace linked paths.');
    }
    return $p;
}
function writeReleaseFile(string $dest,string $content): void {
    $dir=dirname($dest);
    if (!is_dir($dir) && !mkdir($dir,0755,true)) throw new RuntimeException('Directory unavailable.');
    $temp=$dir.'/.sf-'.bin2hex(random_bytes(12)).'.php';
    try {
        if (file_put_contents($temp,$content,LOCK_EX)!==strlen($content) || !chmod($temp,0644) || !rename($temp,$dest))
            throw new RuntimeException('Write failed.');
        if (function_exists('opcache_invalidate')) @opcache_invalidate($dest,true);
    } finally { if (file_exists($temp)) @unlink($temp); }
}
function releaseChanges(array $files): array {
    $changes=[]; $writable=true;
    foreach ($files as $name=>$content) {
        $dest=releaseTarget($name);
        if (is_file($dest) && hash_file('sha256',$dest)===hash('sha256',$content)) continue;
        $parent=dirname($dest);
        while (!is_dir($parent)) $parent=dirname($parent);
        if (!is_writable($parent) || (file_exists($dest) && !is_readable($dest))) $writable=false;
        $changes[$name]=$content;
    }
    // Write the release version only after every application file is in place.
    if (isset($changes['src/version.php'])) {
        $v=$changes['src/version.php']; unset($changes['src/version.php']); $changes['src/version.php']=$v;
    }
    return [$changes,$writable];
}
function installRelease(array $changes,array $summary): void {
    if (!lockWorkspace())
        throw new InvalidArgumentException('Another upgrade is in progress.');
    $root=dirname(__DIR__);
    $previous=is_file($root.'/src/version.php')?file_get_contents($root.'/src/version.php'):null;
    if ($previous!==null && !str_contains($previous,"'".$summary['current']."'"))
        throw new InvalidArgumentException('Installed code changed. Reload the page.');
    $undo=[];
    try {
        foreach ($changes as $name=>$content) {
            $dest=releaseTarget($name);
            $old=is_file($dest)?file_get_contents($dest):null;
            if ($old===false) throw new RuntimeException('Backup unavailable.');
            writeReleaseFile($dest,$content);
            $undo[$dest]=$old;
        }
        audit('Release installed',$summary['current'].' → '.$summary['target'].' · '.$summary['digest']);
    } catch(Throwable $e) {
        $partial=false;
        foreach (array_reverse($undo,true) as $dest=>$old) {
            try {
                if ($old===null) {if (!unlink($dest)) $partial=true;}
                else writeReleaseFile($dest,$old);
            } catch(Throwable $ignored) { $partial=true; }
        }
        throw new InvalidArgumentException($partial?'Rollback incomplete. Keep traffic stopped and restore the backup.':'Update stopped. Previous files restored. Check disk space and permissions.');
    }
}
