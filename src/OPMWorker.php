<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') exit(1);
require_once __DIR__.'/OPM.php';

/** Read bounded unformatted OPM summary records (big-endian Fortran blocks). */
final class OpmSummary {
    public const UNITS=['TIME'=>'DAYS','FPR'=>'BARSA','FOPR'=>'SM3/DAY','FOPT'=>'SM3','FWPR'=>'SM3/DAY','FWPT'=>'SM3','FWIR'=>'SM3/DAY','FWIT'=>'SM3'];
    private static function block(string $data,int &$pos): string {
        if ($pos+8>strlen($data)) throw new RuntimeException('Incomplete OPM summary block.');
        $n=unpack('N',$data,$pos)[1];
        if (!$n || $n>1000000 || $pos+8+$n>strlen($data) || unpack('N',$data,$pos+4+$n)[1]!==$n)
            throw new RuntimeException('Invalid OPM summary block.');
        $pos+=8+$n;
        return substr($data,$pos-4-$n,$n);
    }
    private static function records(string $file): Generator {
        if (!is_file($file) || is_link($file) || filesize($file)>16000000)
            throw new RuntimeException('OPM summary missing or too large.');
        $data=file_get_contents($file);
        $pos=0;
        while ($pos<strlen($data)) {
            $head=self::block($data,$pos);
            if (strlen($head)!==16) throw new RuntimeException('Invalid OPM summary header.');
            $key=rtrim(substr($head,0,8));
            $type=substr($head,12);
            $width=match ($type) {
                'INTE','REAL','LOGI'=>4, 'CHAR','DOUB'=>8,
                default=>preg_match('/^C\d{3}$/D',$type)?(int)substr($type,1):0
            };
            $size=$width*unpack('N',$head,8)[1];
            if ($width<1 || $size>1000000) throw new RuntimeException('Unexpected OPM data type.');
            $payload='';
            while (strlen($payload)<$size) $payload.=self::block($data,$pos);
            if (strlen($payload)!==$size) throw new RuntimeException('Unexpected OPM vector length.');
            if ($key==='KEYWORDS'||$key==='UNITS') {
                yield $key=>array_map('trim',str_split($payload,$width));
            } elseif ($key==='PARAMS') {
                if ($type!=='REAL') throw new RuntimeException('Unexpected OPM summary precision.');
                yield $key=>array_values(unpack('G*',$payload));
            }
        }
    }
    /** Reject stale/truncated runs and unit mismatches. Return native METRIC values. */
    public static function read(string $base,float $days): array {
        $spec=iterator_to_array(self::records($base.'.SMSPEC'));
        $indices=[];
        foreach (self::UNITS as $name=>$unit) {
            $i=array_search($name,$spec['KEYWORDS']??[],true);
            if ($i===false || ($spec['UNITS'][$i]??null)!==$unit)
                throw new RuntimeException('Missing or incompatible OPM vector '.$name);
            $indices[$name]=$i;
        }
        $rows=[];
        $last=-1;
        foreach (self::records($base.'.UNSMRY') as $values) {
            $row=[];
            foreach ($indices as $name=>$i) {
                if (!isset($values[$i]) || !is_finite($values[$i])) throw new RuntimeException('Invalid OPM value.');
                $row[$name]=$values[$i];
            }
            if ($row['TIME']<0 || $row['TIME']<$last || count($rows)>=10000)
                throw new RuntimeException('Invalid OPM time axis.');
            $last=$row['TIME'];
            $rows[]=$row;
        }
        if (!$rows || abs($last-$days)>1e-5*max(1,$days)) throw new RuntimeException('Incomplete OPM run.');
        return $rows;
    }
}

/** CLI-only single worker. OPM gets a private directory and no site credentials. */
final class OpmWorker {
    public static function run(string $flow,array $model,string $digest): array {
        $deck=OpmDeck::build($model);
        if (!hash_equals($digest,hash('sha256',$deck))) throw new RuntimeException('The OPM input changed.');
        $dir=sys_get_temp_dir().'/opm-'.bin2hex(random_bytes(16));
        if (!mkdir($dir,0700)) throw new RuntimeException('OPM working directory unavailable.');
        try {
            if (file_put_contents($dir.'/OILPIX.DATA',$deck)!==strlen($deck)) throw new RuntimeException('Cannot write OPM case.');
            // GNU timeout supervises the process group. No shell or user-defined arguments.
            $cmd=['/usr/bin/timeout','-k','5s','90s',$flow,'OILPIX.DATA'];
            $fds=[0=>['file','/dev/null','r'],1=>['file','/dev/null','w'],2=>['file','/dev/null','w']];
            $env=['PATH'=>'/usr/bin:/bin','HOME'=>$dir,'TMPDIR'=>$dir,'LC_ALL'=>'C',
                'OMP_NUM_THREADS'=>'1','OPENBLAS_NUM_THREADS'=>'1'];
            $proc=proc_open($cmd,$fds,$pipes,$dir,$env);
            if (!is_resource($proc)) throw new RuntimeException('Cannot launch OPM Flow.');
            $exit=proc_close($proc);
            if ($exit!==0) throw new RuntimeException('OPM Flow exit '.$exit);
            return OpmSummary::read($dir.'/OILPIX',(float)$model['days']);
        } finally {
            self::cleanup($dir);
        }
    }
    /** Remove only this invocation's randomly allocated scratch tree. Never follow links. */
    private static function cleanup(string $dir): void {
        foreach (new FilesystemIterator($dir) as $entry) {
            if (!$entry->isLink() && $entry->isDir()) self::cleanup($entry->getPathname());
            else unlink($entry->getPathname());
        }
        rmdir($dir);
    }
    /** One queued job per pass. The worker lock covers the whole process lifetime. */
    public static function cycle(PDO $q,string $flow): bool {
        $now=time();
        $q->exec("INSERT OR REPLACE INTO worker(id,pulse) VALUES(1,$now)");
        $q->prepare('DELETE FROM jobs WHERE submitted<?')->execute([$now-3600]);
        $job=$q->query("SELECT * FROM jobs WHERE state='queued' ORDER BY submitted,rowid LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        if (!$job) return false;
        $q->prepare("UPDATE jobs SET state='running',model=NULL WHERE id=?")->execute([$job['id']]);
        try {
            $model=json_decode($job['model'],true,12,JSON_THROW_ON_ERROR);
            $rows=self::run($flow,$model,$job['digest']);
            $json=json_encode($rows,JSON_THROW_ON_ERROR);
            $status='done';
        } catch (Throwable $e) {
            fwrite(STDERR,'OPM job '.$job['id'].' failed. '.$e->getMessage().PHP_EOL);
            $json=null;
            $status='failed';
        }
        $q->prepare('UPDATE jobs SET state=?,result=? WHERE id=?')->execute([$status,$json,$job['id']]);
        return true;
    }
    public static function serve(): void {
        umask(0077);
        $dir=OpmQueue::directory();
        $flow=realpath(getenv('OILPIXELS_FLOW')?:'/usr/bin/flow');
        if (!$dir || !$flow || !is_file($flow) || !is_executable($flow) || !is_executable('/usr/bin/timeout') || !function_exists('proc_open'))
            throw new RuntimeException('Set a private OILPIXELS_OPM_DIR and install Flow, GNU timeout, PDO SQLite and CLI proc_open.');
        $lock=fopen($dir.'/worker.lock','c');
        if (!$lock || !flock($lock,LOCK_EX|LOCK_NB)) throw new RuntimeException('OPM worker already active.');
        $q=OpmQueue::connect(true);
        $q->exec("UPDATE jobs SET state='failed' WHERE state='running'");
        while (true) {
            if (!self::cycle($q,$flow)) sleep(2);
        }
    }
}
if (realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__) OpmWorker::serve();
