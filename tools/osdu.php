<?php
declare(strict_types=1);

// Outbound files only. Never expose installed database access as a web endpoint.
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../src/base.php';
require_once __DIR__.'/../src/version.php';

final class OsduDaily {
    public const SQL = 'SELECT f.id AS field_id, f.name AS field_name,
        w.id AS well_id, w.name AS well_name, p.id AS report_id, p.version AS report_version,
        p.day, p.oil, p.gas, p.water, p.hours, p.whp
        FROM sf_production p JOIN sf_wells w ON p.well_id=w.id
        JOIN sf_fields f ON f.id=w.field_id
        WHERE f.id=? AND p.day BETWEEN ? AND ? ORDER BY w.id,p.day';
    private const JSON = JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE;
    private const DATA = [
        'FieldID'=>'string','FieldName'=>'string','WellID'=>'string','WellName'=>'string',
        'SourceFieldID'=>'string','SourceWellID'=>'string','SourceReportID'=>'string',
        'SourceReportVersion'=>'integer','SourceApplication'=>'string','MappingVersion'=>'integer',
        'ReportDate'=>'string','OilVolume'=>'number','GasVolume'=>'number','WaterVolume'=>'number',
        'ProducingHours'=>'number','WellheadPressure'=>['number','null'],'Units'=>'object',
    ];
    private array $m, $names, $units;
    private string $type;
    public static function example(): array {
        return [
            'mappingVersion'=>2, 'partition'=>'example', 'kind'=>'example:wks:DailyProduction:2.0.0',
            'field'=>['id'=>1,'reference'=>'example:master-data--Field:F001'],
            'wells'=>[1=>'example:master-data--Well:W001',2=>'example:master-data--Well:W002'],
            'acl'=>['owners'=>['data.production.owners@example.invalid'],
                'viewers'=>['data.production.viewers@example.invalid']],
            'legal'=>['legaltags'=>['example-replace-before-use'],'otherRelevantDataCountries'=>['NO','US']],
            'units'=>'field', 'rename'=>['ReportDate'=>'ReportDate'],
        ];
    }
    private static function match(mixed $s,string $pattern,string $label): string {
        if (!is_string($s) || strlen($s)>512 || !preg_match($pattern,$s))
            throw new InvalidArgumentException("Check $label in the tenant mapping.");
        return $s;
    }
    /** Validate closed sets so misspelled ACL or legal keys cannot be dropped. */
    private static function fields(mixed $value,array $keys,string $label): void {
        if (!is_array($value) || array_diff(array_keys($value),$keys) || array_diff($keys,array_keys($value)))
            throw new InvalidArgumentException("Expected $label keys ".implode(', ',$keys).'.');
    }
    private static function entries(mixed $list,string $pattern,string $label,int $min=1): void {
        if (!is_array($list) || !array_is_list($list) || count($list)<$min)
            throw new InvalidArgumentException("Supply at least $min entries for $label.");
        foreach ($list as $v) self::match($v,$pattern,$label);
    }
    public function __construct(array $m) {
        $m+=['rename'=>[]];
        self::fields($m,array_keys(self::example()),'mapping');
        if (!in_array($m['mappingVersion'],[1,2],true)) throw new InvalidArgumentException('Expected mappingVersion 1 or 2.');
        $partition=self::match($m['partition'],'/^[a-z0-9][a-z0-9-]{0,62}$/D','partition');
        self::match($m['kind'],'/^[A-Za-z0-9._-]+:[A-Za-z0-9._-]+:[A-Za-z0-9._-]{1,160}:\d+\.\d+\.\d+$/D','versioned kind');
        $this->type=explode(':',$m['kind'])[2];
        self::fields($m['field'],['id','reference'],'field');
        if (!is_int($m['field']['id']) || $m['field']['id']<1)
            throw new InvalidArgumentException('Use a positive integer field id.');
        $ref='/^'.$partition.':[A-Za-z0-9._-]+:[a-zA-Z0-9_.%~-]+$/D';
        self::match($m['field']['reference'],$ref,'field reference');
        if (!is_array($m['wells']) || !$m['wells']) throw new InvalidArgumentException('Map local wells to tenant IDs.');
        foreach ($m['wells'] as $id=>$v) {
            if (!is_int($id) || $id<1) throw new InvalidArgumentException('Well mapping keys must be positive IDs.');
            self::match($v,$ref,'well reference');
        }
        if (count(array_unique($m['wells']))!==count($m['wells']))
            throw new InvalidArgumentException('Duplicate destination well ID.');
        self::fields($m['acl'],['owners','viewers'],'acl');
        foreach ($m['acl'] as $key=>$list) self::entries($list,'/^data\.[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/D',$key);
        self::fields($m['legal'],['legaltags','otherRelevantDataCountries'],'legal');
        self::entries($m['legal']['legaltags'],'/^[A-Za-z0-9_.-]+$/D','legaltags');
        self::entries($m['legal']['otherRelevantDataCountries'],'/^[A-Z]{2}$/D','otherRelevantDataCountries',2);
        if (!is_array($m['rename']) || array_diff_key($m['rename'],self::DATA))
            throw new InvalidArgumentException('Unknown tenant property in rename.');
        foreach ($m['rename'] as $v) self::match($v,'/^[a-zA-Z][a-zA-Z0-9_]{0,99}$/D','property name');
        $this->names=array_replace(array_combine(array_keys(self::DATA),array_keys(self::DATA)),$m['rename']);
        if (count(array_unique($this->names))!==count($this->names))
            throw new InvalidArgumentException('Mapped property names must be unique.');
        $metric=choice($m['units'],['field','metric'],'units')==='metric';
        $this->units=$this->rename([
            'OilVolume'=>$metric?'m³':'STB','GasVolume'=>$metric?'Sm³':'Mscf',
            'WaterVolume'=>$metric?'m³':'bbl','ProducingHours'=>'h','WellheadPressure'=>$metric?'bara':'psia',
        ]);
        $this->m=$m;
    }
    private function rename(array $data): array {
        $result=[];
        foreach ($data as $key=>$value) $result[$this->names[$key]]=$value;
        return $result;
    }
    /** JSON Schema for the data object, for the tenant schema team to adapt. */
    public function schema(): array {
        $fields=[];
        foreach (self::DATA as $name=>$type) $fields[$name]=['type'=>$type];
        $fields['ReportDate']['format']='date';
        $fields['MappingVersion']['const']=$this->m['mappingVersion'];
        // V1 tenants still require a number. V2 requires the key even for
        // unknown gas, so a blank cannot silently become a measured zero.
        if ($this->m['mappingVersion']===2) $fields['GasVolume']['type']=['number','null'];
        foreach (['OilVolume','GasVolume','WaterVolume','ProducingHours'] as $name) $fields[$name]['minimum']=0;
        $fields['ProducingHours']['maximum']=24;
        $fields['Units']['const']=$this->units;
        return ['$schema'=>'http://json-schema.org/draft-07/schema#','title'=>$this->m['kind'],
            'type'=>'object','additionalProperties'=>false,'required'=>array_values($this->names),
            'properties'=>$this->rename($fields)];
    }
    /** RFC 4122 UUIDv5 in the URL namespace. A corrected well/day retains
     * its ID even if the well name or local database row ID changes. */
    private function uuid(string $well,string $day): string {
        $namespace=hex2bin('6ba7b8119dad11d180b400c04fd430c8');
        // Permanent legacy namespace prevents duplicate well-day records after the name change.
        $hash=sha1($namespace."urn:stratafield:daily:$well:$day");
        $hash[12]='5';
        $hash[16]=dechex((hexdec($hash[16])&3)|8);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s',str_split(substr($hash,0,32),4));
    }
    public function record(array $r): array {
        $m=$this->m;
        $well=$m['wells'][$r['well_id']]??null;
        if ((int)$r['field_id']!==$m['field']['id'] || !$well)
            throw new InvalidArgumentException('Missing field or well mapping for local well ID '.(int)$r['well_id'].'.');
        $day=ymd($r['day']);
        if ($r['gas']===null && $m['mappingVersion']===1)
            throw new InvalidArgumentException("Unknown gas on $day for local well ID ".$r['well_id'].
                '. Agree on a nullable tenant kind and use mappingVersion 2.');
        $metric=$m['units']==='metric';
        $bbl=$metric?0.158987294928:1;
        $data=[
            'FieldID'=>$m['field']['reference'],'FieldName'=>$r['field_name'],
            'WellID'=>$well,'WellName'=>$r['well_name'],
            'SourceFieldID'=>(string)$r['field_id'],'SourceWellID'=>(string)$r['well_id'],
            'SourceReportID'=>(string)$r['report_id'],'SourceReportVersion'=>(int)$r['report_version'],
            'SourceApplication'=>'Oil Pixels '.OILPIXELS_VERSION,'MappingVersion'=>$m['mappingVersion'],'ReportDate'=>$day,
            'OilVolume'=>num($r['oil'],'oil',0,1e11)*$bbl,
            'GasVolume'=>$r['gas']===null?null:num($r['gas'],'gas',0,1e11)*($metric?28.316846592:1),
            'WaterVolume'=>num($r['water'],'water',0,1e11)*$bbl,
            'ProducingHours'=>num($r['hours'],'producing hours',0,24),
            'WellheadPressure'=>$r['whp']===null?null:num($r['whp'],'pressure',0,1e7)*($metric?0.06894757293168:1),
            'Units'=>$this->units,
        ];
        return ['id'=>$m['partition'].':'.$this->type.':'.$this->uuid($well,$day),
            'kind'=>$m['kind'],'acl'=>$m['acl'],'legal'=>$m['legal'],'data'=>$this->rename($data)];
    }
    /** One read-only selection. Portable SQLite and MySQL use the same SQL. */
    public function reports(PDO $db,string $from,string $through): Generator {
        if (ymd($through)<ymd($from)) throw new InvalidArgumentException('End date precedes start date.');
        $stmt=$db->prepare(self::SQL);
        $stmt->execute([$this->m['field']['id'],$from,$through]);
        while ($r=$stmt->fetch(PDO::FETCH_ASSOC)) yield $r;
    }
    /** No remote streams, overwrites or partially exported handoffs on error. */
    public function write(iterable $rows,string $path): int {
        $dir=realpath(dirname($path));
        $web=realpath(__DIR__.'/../public');
        if (!$dir || !$web || str_starts_with($dir.'/',$web.'/') || !stream_is_local($path) || str_contains($path,'://'))
            throw new InvalidArgumentException('Use a local output directory outside public/.');
        $dest=$dir.DIRECTORY_SEPARATOR.basename($path);
        $mask=umask(0077);
        try { $out=@fopen($dest,'xb'); } finally { umask($mask); }
        if (!$out) throw new RuntimeException('Create a new file in a writable directory.');
        $emit=static function(string $text) use ($out): void {
            if (fwrite($out,$text)!==strlen($text)) throw new RuntimeException('Incomplete write.');
        };
        $count=0;
        try {
            $emit("[\n");
            foreach ($rows as $r) {
                $emit(($count?",\n":'').json_encode($this->record($r),self::JSON));
                ++$count;
            }
            if (!$count) throw new RuntimeException('No reports in the mapped field and date interval.');
            $emit("\n]\n");
            if (!fflush($out)) throw new RuntimeException('Output flush failed.');
        } catch (Throwable $e) {
            fclose($out);
            unlink($dest);
            throw $e;
        }
        fclose($out);
        return $count;
    }
}

if (realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__) {
    try {
        if ($argc===2 && $argv[1]==='template') $result=OsduDaily::example();
        elseif (($argc===3 && $argv[1]==='schema') || ($argc===6 && $argv[1]==='export')) {
            $file=realpath($argv[2]);
            if (!$file || !is_file($file) || !is_readable($file) || filesize($file)>16000000)
                throw new InvalidArgumentException('Use a local JSON mapping file up to 16 MB.');
            $mapping=json_decode(file_get_contents($file),true,16,JSON_THROW_ON_ERROR);
            if (!is_array($mapping)) throw new InvalidArgumentException('Expected a JSON mapping object.');
            $export=new OsduDaily($mapping);
            if ($argv[1]==='schema') $result=$export->schema();
            else {
                $db=database(config()??[]);
                if (!installed()) throw new RuntimeException('Install the workspace first.');
                if (!isPortable()) $db->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY,false);
                $count=$export->write($export->reports($db,$argv[4],$argv[5]),$argv[3]);
                echo "$count daily records written locally.\n";
                exit(0);
            }
        } else throw new InvalidArgumentException('Usage: php tools/osdu.php template | schema mapping.json | export mapping.json new-records.json YYYY-MM-DD YYYY-MM-DD');
        echo json_encode($result,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR).PHP_EOL;
    } catch (Throwable $e) {
        fwrite(STDERR,($e instanceof PDOException?'Database unavailable. Check the installed configuration and schema.':$e->getMessage()).PHP_EOL);
        exit(1);
    }
}
