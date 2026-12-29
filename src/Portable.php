<?php
declare(strict_types=1);

// Only the installer may select an engine. Never accept a file path or DSN from a request.
// Honor an existing portable database in place, including during recovery.
function portableFile(): string {
    $current=__DIR__.'/../config/oilpixels.sqlite';
    $prior=__DIR__.'/../config/stratafield.sqlite';
    if (is_file($prior) && is_file($current))
        throw new RuntimeException('Two database files found. Resolve the workspace path before opening either file.');
    return is_file($prior)?$prior:$current;
}
function portableConnection(bool $memory=false): PDO {
    if (!in_array('sqlite',PDO::getAvailableDrivers(),true)) throw new InvalidArgumentException('Enable pdo_sqlite to use portable storage and the guest demo.');
    $old=umask(0077);
    try {
        $pdo=new PDO('sqlite:'.($memory?':memory:':portableFile()),null,null,[
            PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC
        ]);
        if (!$memory) chmod(portableFile(),0600);
        $pdo->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
        return $pdo;
    } finally {umask($old);}
}
function isPortable(): bool {
    global $db;
    return isset($db) && $db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite';
}
function installPortableSchema(): void {
    global $db;
    $db->exec(file_get_contents(__DIR__.'/portable.sql'));
}
/** Translate fixed internal statements only. User values remain bound parameters. */
function portableSQL(string $sql): string {
    $sql=preg_replace_callback('/(?:UTC_TIMESTAMP|NOW)\(\)\s*([+-])\s*INTERVAL\s+(\d+)\s+(MINUTE|HOUR|DAY)/i',
        static fn($m)=>"datetime('now','{$m[1]}{$m[2]} {$m[3]}')",$sql);
    $sql=preg_replace('/\s+(?:FOR UPDATE|LOCK IN SHARE MODE)\s*$/i','',$sql);
    return str_ireplace(['NOW()','UTC_TIMESTAMP()','INSERT IGNORE','ON DUPLICATE KEY UPDATE failures=failures+1'],
        ['CURRENT_TIMESTAMP','CURRENT_TIMESTAMP','INSERT OR IGNORE','ON CONFLICT(id) DO UPDATE SET failures=failures+1'],$sql);
}
// Hold the installer lock until request teardown, even across DDL commits.
function lockWorkspace(): bool {
    if (!isPortable()) return (bool)one("SELECT GET_LOCK(CONCAT('sf_',MD5(DATABASE())),3) AS locked")['locked'];
    static $lock=null;
    $lock??=fopen(portableFile().'.lock','c');
    return $lock && flock($lock,LOCK_EX | LOCK_NB);
}
/** Rebuild a small, synthetic database. The guest cookie can never select a real account. */
function guestWorkspace(string $sid,bool $papers=false): array {
    global $db;
    require_once __DIR__.'/setup.php';
    $db=portableConnection(true);
    installPortableSchema();
    $db->beginTransaction();
    query("INSERT INTO sf_users(name,email,password_hash,role) VALUES('Demo guest','guest@example.invalid','!','viewer')");
    sampleField(1);
    populateAssets();
    registerPlatform(1);
    // Demo visitors see a small subset of public citations and no tenant bookmarks.
    if ($papers && is_readable(PAPER_FILE)) {
        $fp=fopen(PAPER_FILE,'rb');
        fgetcsv($fp,0,',','"','');
        for ($i=0;$i<40 && ($row=fgetcsv($fp,0,',','"',''))!==false;$i++)
            query('INSERT OR IGNORE INTO sf_papers(doi,title,year,authors,publication,topic) VALUES(?,?,?,?,?,?)',array_slice($row,0,6));
        fclose($fp);
    }
    $db->commit();
    return ['name'=>'Demo guest','email'=>'guest@example.invalid','role'=>'viewer','guest'=>true,'id'=>1,'csrf'=>$sid];
}
