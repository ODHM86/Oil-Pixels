<?php
declare(strict_types=1);

/**
 * Assemble a stand-alone two-phase METRIC OPM Flow deck from numbers only.
 * No file content, well names, paths, expressions or keywords come from users.
 * Grid vectors use metres, fractions and mD with I changing fastest, then J, K.
 * Keep the same validation in web export and in the isolated worker.
 */
final class OpmDeck {
    private static function value(mixed $v,float $lo,float $hi,bool $integer=false): float {
        if ((!is_int($v) && !is_float($v)) || !is_finite($v) || $v<$lo || $v>$hi || ($integer && floor($v)!=(float)$v))
            throw new InvalidArgumentException('Check OPM grid dimensions, physical values and schedule ranges.');
        return (float)$v;
    }
    private static function text(float $v): string {
        // Locale-independent decimal point, bounded mantissa and E exponent.
        return strtoupper(str_replace(',','.',sprintf('%.12g',$v)));
    }
    private static function vector(string $name,array $items): string {
        $values=array_map(self::text(...),$items);
        return $name."\n ".implode("\n ",array_map(fn($r)=>implode(' ',$r),array_chunk($values,6)))." /\n";
    }
    /** Local Cartesian corner pillars and cell ZCORN ordering for a geometry-only
     * GRDECL. Preserve the individual column thicknesses and vertical offsets. */
    public static function grid(array $m): string {
        self::build($m); // Apply exactly the same dimensions, units and input checks.
        ['nx'=>$nx,'ny'=>$ny,'nz'=>$nz,'dx'=>$dx,'dy'=>$dy,'tops'=>$tops]=$m;
        $bottom=max($tops)+$nz*max($m['dz']);
        $coords=$corners=[];
        for ($j=0;$j<=$ny;$j++) for ($i=0;$i<=$nx;$i++)
            array_push($coords,$dx*$i,$dy*$j,0,$dx*$i,$dy*$j,$bottom);
        for ($k=0;$k<$nz;$k++) {
            foreach ([false,true] as $lower) {
                for ($j=0;$j<$ny;$j++) {
                    $edge=[];
                    for ($i=0;$i<$nx;$i++) {
                        $col=$j*$nx+$i;
                        if ($lower) $tops[$col]+=$m['dz'][$k*$nx*$ny+$col];
                        array_push($edge,$tops[$col],$tops[$col]);
                    }
                    array_push($corners,...$edge,...$edge);
                }
            }
        }
        $n=$nx*$ny*$nz;
        return "-- Local Cartesian grid in metres\nSPECGRID\n $nx $ny $nz 1 F /\n"
            .self::vector('COORD',$coords).self::vector('ZCORN',$corners)."ACTNUM\n $n*1 /\n";
    }
    /** Validate a bounded case. The returned string is the complete input to Flow. */
    public static function build(array $m): string {
        $required=['nx','ny','nz','dx','dy','tops','dz','phi','perm','sw','kvkh','initial','producer','injector','muo','muw','days','steps'];
        if (count($m)!==count($required) || array_diff($required,array_keys($m)))
            throw new InvalidArgumentException('Use only the OPM case fields.');
        $nx=(int)self::value($m['nx'],2,24,true);
        $ny=(int)self::value($m['ny'],2,24,true);
        $nz=(int)self::value($m['nz'],1,8,true);
        $n=$nx*$ny*$nz;
        if ($n>4096) throw new InvalidArgumentException('Use no more than 4,096 OPM cells.');
        $dx=self::text(self::value($m['dx'],1,10000));
        $dy=self::text(self::value($m['dy'],1,10000));
        foreach (['tops'=>[0,30000],'dz'=>[0.01,10000],'phi'=>[0.001,0.8],'perm'=>[0.001,100000],'sw'=>[0,1]] as $key=>[$min,$max]) {
            $values=$m[$key];
            if (!is_array($values) || !array_is_list($values) || count($values)!==($key==='tops'?$nx*$ny:$n))
                throw new InvalidArgumentException('The OPM grid has missing or extra cell values.');
            foreach ($values as $v) self::value($v,$min,$max);
        }
        $ratio=self::value($m['kvkh'],0,10);
        $start=self::text(self::value($m['initial'],1,2000));
        $prod=self::text(self::value($m['producer'],0.1,2000));
        $inj=self::text(self::value($m['injector'],1,2500));
        if ($prod>=$start || $inj<=$start)
            throw new InvalidArgumentException('Use producer BHP < initial pressure < injector BHP.');
        $oil=self::text(self::value($m['muo'],0.01,10000));
        $water=self::text(self::value($m['muw'],0.01,10000));
        $steps=(int)self::value($m['steps'],1,120,true);
        $dt=self::text(self::value($m['days'],1,36500)/$steps);

        $grid=self::vector('TOPS',$m['tops']).self::vector('DZ',$m['dz']).self::vector('PORO',$m['phi'])
             .self::vector('PERMX',$m['perm']).self::vector('PERMY',$m['perm'])
             .self::vector('PERMZ',array_map(fn($v)=>$v*$ratio,$m['perm']));
        $sat=self::vector('SWAT',$m['sw']);
        // Hypothetical dead oil, constant compressibilities and tabulated
        // relative permeabilities. See docs/opm.md for assumptions and units.
        return <<<DATA
RUNSPEC
TITLE
 Oil Pixels two-phase waterflood
DIMENS
 $nx $ny $nz /
METRIC
OIL
WATER
TABDIMS
 1 1 20 20 /
WELLDIMS
 2 $nz 2 2 /
START
 1 JAN 2025 /
UNIFOUT

GRID
DX
 $n*$dx /
DY
 $n*$dy /
$grid
PROPS
DENSITY
 850 1000 1 /
PVCDO
 $start 1.1 1.0E-4 $oil 0 /
PVTW
 $start 1.0 4.0E-5 $water 0 /
ROCK
 $start 4.0E-5 /
SWOF
 0.00 0.00 1.00 0
 0.20 0.00 1.00 0
 0.35 0.03 0.56 0
 0.50 0.12 0.25 0
 0.65 0.27 0.06 0
 0.80 0.48 0.00 0
 1.00 1.00 0.00 0 /

SOLUTION
PRESSURE
 $n*$start /
$sat
SUMMARY
FPR
FOPR
FOPT
FWPR
FWPT
FWIR
FWIT

SCHEDULE
WELSPECS
 'INJ' 'SITE' 1 1 1* 'WATER' /
 'PROD' 'SITE' $nx $ny 1* 'OIL' /
/
COMPDAT
 'INJ' 1 1 1 $nz 'OPEN' 2* 0.20 /
 'PROD' $nx $ny 1 $nz 'OPEN' 2* 0.20 /
/
WCONINJE
 'INJ' 'WATER' 'OPEN' 'BHP' 2* $inj /
/
WCONPROD
 'PROD' 'OPEN' 'BHP' 5* $prod /
/
TSTEP
 $steps*$dt /
END

DATA;
    }
}

/**
 * Private local queue, deliberately separate from site backups and SQL schema.
 * The web process never starts executables. Only the CLI worker initializes it.
 * Use one private local filesystem shared by the application and one worker.
 */
final class OpmQueue {
    public static function directory(): ?string {
        $configured=getenv('OILPIXELS_OPM_DIR');
        if (!$configured || !in_array('sqlite',PDO::getAvailableDrivers(),true)) return null;
        $dir=realpath($configured);
        $public=realpath(__DIR__.'/../public');
        if (!$dir || !is_dir($dir) || !is_writable($dir) || (fileperms($dir)&0077)!==0 ||
            ($public && str_starts_with($dir.'/',$public.'/')) || is_link($dir.'/jobs.sqlite')) return null;
        return $dir;
    }
    public static function connect(bool $create=false): ?PDO {
        $dir=self::directory();
        if (!$dir || (!$create && !is_file($dir.'/jobs.sqlite'))) return null;
        $q=new PDO('sqlite:'.$dir.'/jobs.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_TIMEOUT=>3]);
        if ($create && PHP_SAPI==='cli') {
            $q->exec("CREATE TABLE IF NOT EXISTS jobs(
                id TEXT PRIMARY KEY, owner INTEGER NOT NULL, field INTEGER NOT NULL, submitted INTEGER NOT NULL,
                state TEXT NOT NULL, model TEXT, digest TEXT NOT NULL, result TEXT);
                CREATE TABLE IF NOT EXISTS worker(id INTEGER PRIMARY KEY, pulse INTEGER NOT NULL);");
        }
        return $q;
    }
    public static function online(?PDO $q): bool {
        return $q && (int)$q->query('SELECT pulse FROM worker WHERE id=1')->fetchColumn()>=time()-120;
    }
    /** Atomically reserve a worker slot, up to one unfinished job per owner. */
    public static function submit(PDO $q,int $uid,int $field,array $model): array {
        $digest=hash('sha256',OpmDeck::build($model));
        $id=bin2hex(random_bytes(16));
        $s=$q->prepare("INSERT INTO jobs(id,owner,field,submitted,state,model,digest)
            SELECT ?,?,?,?,'queued',?,? WHERE NOT EXISTS
            (SELECT 1 FROM jobs WHERE owner=? AND state IN ('queued','running'))
            AND (SELECT COUNT(*) FROM jobs WHERE state IN ('queued','running')) < 8
            AND (SELECT COUNT(*) FROM jobs) < 128");
        $s->execute([$id,$uid,$field,time(),json_encode($model,JSON_THROW_ON_ERROR),$digest,$uid]);
        if (!$s->rowCount()) throw new InvalidArgumentException('The OPM queue is busy. Check your latest run and try again later.');
        return ['id'=>$id,'state'=>'queued','digest'=>$digest];
    }
    /** Never accept a result by ID alone. Require the submitting account and field. */
    public static function read(PDO $q,int $uid,int $field,?string $id): ?array {
        $sql='SELECT id,state,digest,submitted,result FROM jobs WHERE owner=? AND field=? AND submitted>?';
        $params=[$uid,$field,time()-3600];
        if ($id!==null) {
            $sql.=' AND id=?';
            $params[]=$id;
        }
        $s=$q->prepare($sql.' ORDER BY submitted DESC,rowid DESC LIMIT 1');
        $s->execute($params);
        $row=$s->fetch(PDO::FETCH_ASSOC);
        if (!$row) return null;
        if ($row['result']) $row['result']=json_decode($row['result'],true,16,JSON_THROW_ON_ERROR);
        return $row;
    }
}
/**
 * Authenticated, CSRF-checked API. Any signed-in user may generate an isolated
 * download. Only engineers and the original installer can run or read jobs.
 */
function opmRequest(array $d): array {
    global $user;
    $task=choice($d['task']??null,['info','deck','grid','run','status'],'OPM operation');
    $model=is_array($d['model']??null)?$d['model']:[];
    if ($task==='grid') return ['deck'=>OpmDeck::grid($model)];
    if ($task==='deck') {
        $deck=OpmDeck::build($model);
        return ['deck'=>$deck,'digest'=>hash('sha256',$deck)];
    }
    $writer=empty($user['guest']) && ($user['role']==='engineer' ||
        ($user['role']==='admin' && (int)$user['id']===installerId()));
    if (!$writer) {
        if ($task==='info') return ['writer'=>false,'online'=>false,'job'=>null];
        fail('Only engineers and the installer can run OPM Flow.',403);
    }
    $uid=(int)$user['id'];
    $field=(int)($d['field']??0);
    if ($field<1 || !one('SELECT id FROM sf_fields WHERE id=?',[$field]))
        throw new InvalidArgumentException('Select a field first.');
    $q=OpmQueue::connect();
    $online=OpmQueue::online($q);
    if ($task==='info') return ['writer'=>true,'online'=>$online,'job'=>$q?OpmQueue::read($q,$uid,$field,null):null];
    if (!$q || ($task==='run' && !$online)) throw new InvalidArgumentException('The OPM worker is offline. You can still export the deck.');
    if ($task==='status') {
        $id=$d['id']??'';
        $job=is_string($id)?OpmQueue::read($q,$uid,$field,$id):null;
        if (!$job) fail('OPM run unavailable or expired.',404);
        return ['job'=>$job,'online'=>$online];
    }
    $job=OpmQueue::submit($q,$uid,$field,$model);
    audit('Queued OPM Flow','Field '.$field.' · '.$job['digest']);
    return ['job'=>$job,'online'=>true];
}
