<?php
declare(strict_types=1);
require_once __DIR__.'/Assets.php';
require_once __DIR__.'/Platform.php';

/**
 * VERSION() identifies the database, not the PHP client library. MariaDB
 * can additionally report a 5.5.5 compatibility prefix during the handshake.
 */
function parseDatabaseVersion(string $reported, string $hint=''): array {
    $raw=trim($reported);
    $prefix=(bool)preg_match('/^5\.5\.5-(?=\d+\.\d+\.\d+)/', $raw);
    $maria=$prefix || stripos($raw.' '.$hint, 'MariaDB')!==false;
    if ($prefix) $raw=substr($raw,6);
    if (!preg_match('/^(\d+\.\d+\.\d+)(?:-\d+)?/', $raw, $match)) {
        throw new InvalidArgumentException('Could not identify the database version. Run SELECT VERSION() on the database server and check the result.');
    }
    $version=$match[1];
    $engine=$maria?'MariaDB':(stripos($hint,'Percona')!==false?'Percona Server for MySQL':'MySQL');
    $minimum=$maria?'10.2.7':'5.7.8';
    if (version_compare($version,$minimum,'<')) {
        throw new InvalidArgumentException("Detected $engine $version. The audit log needs JSON support. Use MySQL 5.7.8+ or MariaDB 10.2.7+, or start the bundled MySQL 8.4 service.");
    }
    return [
        'label'=>$engine.' '.$match[0],
        'rowAlias'=>!$maria && version_compare($version,'8.0.19','>='),
        'enforcesChecks'=>$maria || version_compare($version,'8.0.16','>=')
    ];
}

function databaseVersion(): array {
    global $db;
    if (isPortable()) return ['label'=>'SQLite '.$db->getAttribute(PDO::ATTR_SERVER_VERSION),'rowAlias'=>false,'enforcesChecks'=>true];
    $info=one('SELECT VERSION() AS reported, @@version_comment AS flavor');
    return parseDatabaseVersion((string)$info['reported'], $info['flavor'].' '.$db->getAttribute(PDO::ATTR_SERVER_VERSION));
}

function paperUpdateClause(bool $rowAlias): string {
    // MariaDB and older MySQL accept VALUES(column). Modern MySQL deprecates it.
    $updates=[];
    foreach (['title','year','authors','publication','topic'] as $column) {
        $updates[]=$column.'='.($rowAlias?"incoming.$column":"VALUES($column)");
    }
    return ($rowAlias?' AS incoming':'').' ON DUPLICATE KEY UPDATE '.implode(',',$updates);
}

function importPapers(string $path): int {
    if (!is_readable($path)) throw new InvalidArgumentException('Bibliography missing. Restore data/papers.csv.');
    $onDuplicate=isPortable()?' ON CONFLICT(doi) DO UPDATE SET title=excluded.title,year=excluded.year,authors=excluded.authors,publication=excluded.publication,topic=excluded.topic':paperUpdateClause(databaseVersion()['rowAlias']);
    $file=fopen($path,'rb');
    $header=fgetcsv($file,0,',','"','');
    if ($header!==['doi','title','year','authors','publication','topic','url']) throw new InvalidArgumentException('Unexpected bibliography header.');
    $values=[]; $count=0;
    $flush=function() use (&$values,$onDuplicate) {
        if (!$values) return;
        $markers=implode(',',array_fill(0,(int)(count($values)/6),'(?,?,?,?,?,?)'));
        query("INSERT INTO sf_papers(doi,title,year,authors,publication,topic) VALUES $markers".$onDuplicate,$values);
        $values=[];
    };
    while (($r=fgetcsv($file,0,',','"',''))!==false) {
        if(count($r)!==7 || !str_starts_with($r[0],'10.') || !$r[1]) throw new InvalidArgumentException('Check citation record '.($count+1).'.');
        array_push($values,$r[0],$r[1],$r[2]?:null,$r[3],$r[4],$r[5]);
        if (++$count%150===0) $flush();
    }
    $flush();
    fclose($file);
    return $count;
}
function sampleField(int $uid): void {
    global $db;
    query("INSERT INTO sf_fields(name,basin,demo) VALUES ('Cedar Ridge','Permian Basin',1)");
    $field=$db->lastInsertId();
    $start=new DateTimeImmutable('today -90 days');
    for ($i=0;$i<12;$i++) {
        $status=$i<9?'Producing':($i<11?'Shut in':'Workover');
        $lift=['ESP','Gas lift','Natural flow','Rod pump'][$i%4];
        query("INSERT INTO sf_wells(field_id,name,status,lift,tvd,md,tubing_id,api,gas_sg,temp_f,pr,pi,rsb) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
          [$field,'CR-'.(101+$i).'H',$status,$lift,7000+75*$i,8050+110*$i,2.441,34+$i*.25,.75,175,3550+$i*55,1.65+$i*.11,550]);
        $well=$db->lastInsertId();
        for ($d=0;$d<90;$d++) {
            $live=$i<9 || $d<[9=>66,10=>45,11=>55][$i];
            $hours=$live?(($i*3+$d)%29===0?18:24):0;
            $liquid=(2170-94*$i)*(1-.001*$d+.048*sin($d*.55)+.025*sin($d*2.1)+.08*sin($d/4.3)+.045*cos($d*1.4+$i)+.003*max(0,$d-60))*$hours/24;
            $wc=.12+.028*($i%5)+.0009*$d+.023*cos($d/2.1);
            $oil=round($liquid*(1-$wc));
            $gas=round($oil*(.85+.05*$i+.12*sin($d/3.1)+.04*cos($d*1.3)));
            query('INSERT INTO sf_production(well_id,day,oil,gas,water,hours,whp,updated_by) VALUES(?,?,?,?,?,?,?,?)',
                [$well,$start->modify("+$d days")->format('Y-m-d'),$oil,$gas,round($liquid*$wc),$hours,$live?round(230+11*$i+20*cos($d)):null,$uid]);
        }
    }
}
function setupKey(): string {
    if (getenv('INSTALL_TOKEN')) return (string)getenv('INSTALL_TOKEN');
    if (getenv('DB_HOST') || is_file(LOCAL_CONFIG)) return '';
    if (!is_file(KEY_PATH) && is_writable(dirname(KEY_PATH))) {
        $old=umask(0077);
        $fp=@fopen(KEY_PATH,'x');
        if ($fp) {fwrite($fp,bin2hex(random_bytes(24))."\n"); fclose($fp);}
        umask($old);
    }
    return is_readable(KEY_PATH)?trim(file_get_contents(KEY_PATH)):'';
}
// Create once. A stale wizard must never replace another request's connection.
function saveLocalConnection(array $c): void {
    $content="<?php\nreturn ".var_export($c,true).";\n";
    $old=umask(0077);
    try {
        $fp=@fopen(LOCAL_CONFIG,'xb');
        if (!$fp) {
            if (file_exists(LOCAL_CONFIG)) fail('A connection is already configured. Open the site and sign in.',409);
            throw new InvalidArgumentException('Allow PHP to write to the private config directory during setup.');
        }
        $complete=false;
        try {
            $complete=fwrite($fp,$content)===strlen($content) && fflush($fp);
        } finally {
            fclose($fp);
            if (!$complete) @unlink(LOCAL_CONFIG);
        }
        if (!$complete) throw new InvalidArgumentException('Could not save the connection. Check available space and permissions.');
        if (function_exists('opcache_invalidate')) @opcache_invalidate(LOCAL_CONFIG,true);
    } finally {
        umask($old);
    }
}

/**
 * Called by setup only after verifying the setup token and finding an existing
 * workspace with no local connection file. Reconnect saves database credentials
 * only. Normal sign-in and any required schema upgrade remain separate actions.
 */
function reconnectWorkspace(array $c,array $credentials): array {
    if (!httpsOn() && !in_array($_SERVER['REMOTE_ADDR']??'',['127.0.0.1','::1'],true))
        fail('Use HTTPS to reconnect your workspace.',403);
    $id=installerId();
    if (!$id) fail('Cannot verify the original installer. Restore your original config/local.php from backup.',409);
    $attempt=hash('sha256','reconnect|'.$id);
    query('DELETE FROM sf_attempts WHERE id=? AND started_at < NOW() - INTERVAL 15 MINUTE',[$attempt]);
    query('INSERT INTO sf_attempts(id,failures,started_at) VALUES(?,1,NOW()) ON DUPLICATE KEY UPDATE failures=failures+1',[$attempt]);
    if (one('SELECT failures FROM sf_attempts WHERE id=?',[$attempt])['failures']>5) fail('Too many attempts. Try again in 15 minutes.',429);
    $creator=one("SELECT email,password_hash FROM sf_users WHERE id=? AND enabled=1 AND role='admin'",[$id]);
    $email=$credentials['email']??'';
    $pass=$credentials['password']??'';
    if (!$creator || !is_string($pass) || strlen($pass)>72 || str_contains($pass,"\0") ||
        !password_verify($pass,$creator['password_hash']) || !is_string($email) || strcasecmp(trim($email),$creator['email'])!==0)
        fail('Check the email and password of the original installation administrator.',403);
    query('DELETE FROM sf_attempts WHERE id=?',[$attempt]);
    saveLocalConnection($c);
    if (is_file(KEY_PATH)) @unlink(KEY_PATH);
    return ['ok'=>true,'reconnected'=>true];
}

function setup(array $data): array {
    global $db,$user;
    $local=!getenv('DB_HOST');
    if ($local && is_file(LOCAL_CONFIG)) reply(['configured'=>true,'error'=>'A connection is already configured. Open the site and sign in.'],409);
    $token=setupKey();
    if (strlen($token)<16 || !hash_equals($token,(string)($data['token']??''))) fail('Check the setup token. A token of at least 16 characters is required.',403);
    $c=$local?array_intersect_key($data,array_flip(['host','port','database','user','password'])):config();
    $portable=$local && ($data['driver']??'')==='sqlite';
    if ($portable) $c=['driver'=>'sqlite'];
    try {
        $db=$portable?portableConnection(!is_file(portableFile()) && ($data['step']??'')!=='install'):database($c);
    }
    catch (PDOException $e) {fail($portable?'Check private config directory permissions.':'Could not connect to MySQL or MariaDB. Check the server, database, username and password.');}
    $server=databaseVersion();
    $existing=installed();
    $step=$data['step']??'';
    if ($existing && !$local) reply(['configured'=>true,'error'=>'This workspace is already connected. Open the site and sign in.'],409);
    if ($step==='test') return ['ok'=>true,'server'=>$server['label'],'existing'=>$existing,'enforcesChecks'=>$server['enforcesChecks']];
    if ($step==='reconnect') {
        if (!$local || !$existing) fail('No existing workspace found. Check the connection again.',409);
        return reconnectWorkspace($c,$data['installer']??[]);
    }
    if ($existing) fail('This database already contains an Oil Pixels workspace. Test the connection again to reconnect it.',409);
    if ($step!=='install') fail('Unknown setup action.');
    if (!is_readable(PAPER_FILE)) fail('Restore data/papers.csv before installing a new workspace.');
    if (!lockWorkspace() || installed()) fail('Setup is locked.',409);
    if (isPortable()) installPortableSchema();
    else {
    foreach (explode(';',file_get_contents(__DIR__.'/schema.sql')) as $sql) if (trim($sql)!=='') $db->exec($sql);
    createAssetTables();
    createPlatformTables();
    }
    prepareProductionSchema();
    $uid=account($data['admin']??[],'admin');
    $user=['id'=>$uid];
    if (!empty($data['sample'])) sampleField($uid);
    populateAssets();
    registerPlatform($uid);
    $n=importPapers(PAPER_FILE);
    audit('Installation','Workspace initialized with '.number_format($n).' citations.');
    if ($local) saveLocalConnection($c);
    try { $db->commit(); }
    catch(Throwable $e) { if($local) @unlink(LOCAL_CONFIG); throw $e; }
    if ($local && is_file(KEY_PATH)) @unlink(KEY_PATH);
    return ['ok'=>true,'count'=>$n];
}
