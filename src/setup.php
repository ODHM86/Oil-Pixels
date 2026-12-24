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
    $onDuplicate=paperUpdateClause(databaseVersion()['rowAlias']);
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
        if (++$count%200===0) $flush();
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
function setup(array $data): array {
    global $db,$user;
    $token=setupKey();
    if (strlen($token)<16 || !hash_equals($token,(string)($data['token']??''))) fail('Check the setup token. A token of at least 16 characters is required.',403);
    $local=!getenv('DB_HOST');
    $c=config()??array_intersect_key($data,array_flip(['host','port','database','user','password']));
    if ($local && is_file(LOCAL_CONFIG)) fail('Local setup is locked.',409);
    try { $db=database($c); }
    catch (PDOException $e) {fail('Could not connect to MySQL or MariaDB. Check the server, database, username and password.');}
    $server=databaseVersion();
    if (installed()) fail('Installation already complete.',409);
    if (($data['step']??'')==='test') return ['ok'=>true,'server'=>$server['label'],'enforcesChecks'=>$server['enforcesChecks']];
    if (($data['step']??'')!=='install') fail('Unknown setup action.');
    if (!one("SELECT GET_LOCK(CONCAT('sf_',MD5(DATABASE())),3) AS locked")['locked'] || installed()) fail('Setup is locked.',409);
    foreach (explode(';',file_get_contents(__DIR__.'/schema.sql')) as $sql) if (trim($sql)!=='') $db->exec($sql);
    createAssetTables();
    createPlatformTables();
    $db->beginTransaction();
    $uid=account($data['admin']??[],'admin');
    $user=['id'=>$uid];
    if (!empty($data['sample'])) sampleField($uid);
    populateAssets();
    registerPlatform($uid);
    $n=importPapers(PAPER_FILE);
    audit('Installation','Workspace initialized with '.number_format($n).' citations.');
    if ($local) {
        $old=umask(0077);
        $tmp=dirname(LOCAL_CONFIG).'/'.bin2hex(random_bytes(10)).'.tmp';
        if (!file_put_contents($tmp,"<?php\nreturn ".var_export($c,true).";\n") || !rename($tmp,LOCAL_CONFIG))
            throw new InvalidArgumentException('Allow PHP to write to config/ for setup.');
        umask($old);
    }
    try { $db->commit(); }
    catch(Throwable $e) { if($local) @unlink(LOCAL_CONFIG); throw $e; }
    if ($local && is_file(KEY_PATH)) @unlink(KEY_PATH);
    return ['ok'=>true,'count'=>$n];
}
