<?php
declare(strict_types=1);

require_once __DIR__.'/Portable.php';
const LOCAL_CONFIG = __DIR__.'/../config/local.php';
const KEY_PATH = __DIR__.'/../config/install.key';
const PAPER_FILE = __DIR__.'/../data/papers.csv';
date_default_timezone_set('UTC');
ini_set('display_errors', '0');

function httpsOn(): bool {
    return getenv('APP_HTTPS') === '1' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
}

function secureHeaders(): void {
    header("Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:");
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('Cache-Control: no-store, private');
    header('X-Frame-Options: DENY');
}
function reply(array $data, int $status=200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $error, int $status=422): never { reply(['error'=>$error], $status); }
function requestData(): array {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_OILPIXELS'] ?? $_SERVER['HTTP_X_STRATAFIELD'] ?? '') !== '1'
        || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) fail('JSON request required.',405);
    $body=file_get_contents('php://input',false,null,0,16000001);
    if (strlen($body)>16000000) fail('Split the file into smaller batches.',413);
    $data=json_decode($body,true,32);
    if (!is_array($data)) fail('Invalid JSON.',400);
    return $data;
}
function config(): ?array {
    // Older environment-only deployments may rely on the implicit database name.
    // New deployments explicitly supply DB_NAME=oilpixels.
    if (getenv('DB_HOST')) return [
        'host'=>getenv('DB_HOST'),'port'=>getenv('DB_PORT')?:3306,'database'=>getenv('DB_NAME')?:'stratafield',
        'user'=>getenv('DB_USER'),'password'=>getenv('DB_PASSWORD')
    ];
    if (is_file(LOCAL_CONFIG)) return require LOCAL_CONFIG;
    return null;
}
function database(array $c): PDO {
    if (($c['driver']??'')==='sqlite') {
        if (!is_file(portableFile())) throw new RuntimeException('Restore the portable database file.');
        return portableConnection();
    }
    if (!preg_match('/^[a-zA-Z0-9.:\-_]{1,250}$/D',$c['host']??'')
        || !preg_match('/^[a-zA-Z0-9_]{1,64}$/D',$c['database']??'')
        || !ctype_digit((string)($c['port']??'')) || $c['port']<1 || $c['port']>65535
        || empty($c['user']) || empty($c['password'])) throw new InvalidArgumentException('Check the database settings. Use a dedicated database and password.');
    $pdo=new PDO("mysql:host={$c['host']};port={$c['port']};dbname={$c['database']};charset=utf8mb4",$c['user'],$c['password'],[
        PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES=>false, PDO::ATTR_TIMEOUT=>5, PDO::MYSQL_ATTR_MULTI_STATEMENTS=>false
    ]);
    $pdo->exec("SET time_zone='+00:00'");
    return $pdo;
}
function query(string $sql,array $params=[]): PDOStatement {
    global $db;
    $q=$db->prepare(isPortable()?portableSQL($sql):$sql);
    $q->execute($params);
    return $q;
}
function one(string $sql,array $params=[]): ?array { return query($sql,$params)->fetch() ?: null; }
function allRows(string $sql,array $params=[]): array {return query($sql,$params)->fetchAll();}
function installed(): bool {
    try { return one("SELECT id FROM sf_users LIMIT 1")!==null; }
    catch (PDOException $e) { if ($e->getCode()==='42S02' || (isPortable() && str_contains($e->getMessage(),'no such table'))) return false; throw $e; }
}
function clean(mixed $value, string $label, int $len=90, bool $optional=false): string {
    $s=is_scalar($value) ? trim((string)$value) : '';
    if ((!$optional && $s==='') || mb_strlen($s)>$len || preg_match('/[\x00-\x08\x0B-\x1F]/u',$s)) {
        throw new InvalidArgumentException("Check $label (maximum $len characters).");
    }
    return $s;
}
function num(mixed $v,string $label,float $min,float $max): float {
    if (!is_numeric($v) || !is_finite((float)$v) || $v<$min || $v>$max) throw new InvalidArgumentException("$label must be between $min and $max.");
    return (float)$v;
}
function choice(mixed $s,array $options,string $label): string {
    if (!in_array($s,$options,true)) throw new InvalidArgumentException("Select a valid $label.");
    return $s;
}
function ymd(mixed $s): string {
    if (!is_string($s) || !preg_match('/^(19|20)\d\d-\d\d-\d\d$/D',$s) || !checkdate((int)substr($s,5,2),(int)substr($s,8,2),(int)substr($s,0,4)))
        throw new InvalidArgumentException('Use a real date in YYYY-MM-DD format, 1900–2099.');
    return $s;
}
function account(array $d,string $role): int {
    global $db;
    $name=clean($d['name']??null,'name');
    $email=strtolower(clean($d['email']??null,'email',190));
    if (!filter_var($email,FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Enter a valid email address.');
    $pass=$d['password']??'';
    if (!is_string($pass) || strlen($pass)<12 || strlen($pass)>72 || str_contains($pass,"\0")) throw new InvalidArgumentException('Password must be 12–72 bytes.');
    query('INSERT INTO sf_users(name,email,password_hash,role) VALUES(?,?,?,?)',[$name,$email,password_hash($pass,PASSWORD_DEFAULT),$role]);
    return (int)$db->lastInsertId();
}
function audit(string $action,string $summary,?array $changes=null): void {
    global $user;
    query('INSERT INTO sf_audit(user_id,action,summary,changes) VALUES(?,?,?,?)',[$user['id'],$action,mb_substr($summary,0,240),$changes===null?null:json_encode($changes,JSON_THROW_ON_ERROR)]);
}
// Keep existing sessions valid during a rolling rename. Retire old cookies on login or logout.
function sessionCookie(): string {
    $sid=$_COOKIE['oilpixels_sid']??$_COOKIE['strata_sid']??'';
    return is_string($sid)?$sid:'';
}
function cookieSession(string $key): void {
    if (isset($_COOKIE['strata_sid'])) {
        setcookie('strata_sid','',['expires'=>1,'path'=>rtrim(dirname($_SERVER['SCRIPT_NAME']),'/').'/',
            'httponly'=>true,'secure'=>httpsOn(),'samesite'=>'Strict']);
    }
    setcookie('oilpixels_sid',$key,[
        'expires'=>$key===''?1:0,'path'=>rtrim(dirname($_SERVER['SCRIPT_NAME']),'/').'/',
        'httponly'=>true,'secure'=>httpsOn(),'samesite'=>'Strict'
    ]);
}
function protect(callable $callback): void {
    global $db;
    try { $callback(); }
    catch (Throwable $e) {
        if (isset($db) && $db->inTransaction()) $db->rollBack();
        if ($e instanceof InvalidArgumentException || $e instanceof DomainException) fail($e->getMessage());
        if ($e instanceof PDOException && in_array($e->errorInfo[1]??0,[1062,19],true)) fail('This record already exists. Edit the existing entry or use another name or date.',409);
        error_log('Oil Pixels '.get_class($e).' '.$e->getCode().' at '.basename($e->getFile()).':'.$e->getLine());
        fail('Request failed. Check the database, configuration and server logs.',500);
    }
}
