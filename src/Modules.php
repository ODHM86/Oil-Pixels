<?php
declare(strict_types=1);
require_once __DIR__.'/PtaAddon.php';

/**
 * A module is a bounded series of arithmetic expressions in field units.
 * Nothing in the manifest becomes PHP, SQL, a filename or a network request.
 * Inputs and previous results are the only values visible to an expression.
 */
final class ModuleExpression {
    private array $tokens=[];
    private int $at=0;
    private const FUNCTIONS=['abs'=>1,'sqrt'=>1,'ln'=>1,'log10'=>1,'exp'=>1,'min'=>2,'max'=>2];
    private function __construct(private array $values) {}

    public static function validKey(string $key): bool {
        return preg_match('/^[a-z][a-z0-9_]{0,31}$/D',$key)===1 &&
            !isset(self::FUNCTIONS[$key]) && !in_array($key,['constructor','prototype'],true);
    }

    public static function run(string $script,array $values): float {
        $parser=new self($values);
        if (strlen($script)>400) throw new InvalidArgumentException('Limit each formula to 400 bytes.');
        $offset=0;
        while ($offset<strlen($script)) {
            if (!preg_match('/\G(?:\s+|[a-z][a-z0-9_]*|(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|[-+*\/^(),])/D',
                $script,$m,0,$offset)) throw new InvalidArgumentException('Unexpected symbol in formula.');
            if (trim($m[0])!=='') $parser->tokens[]=$m[0];
            $offset+=strlen($m[0]);
        }
        if (count($parser->tokens)>100) throw new InvalidArgumentException('Split the formula into shorter expressions.');
        $answer=$parser->expression(0);
        if ($parser->at!==count($parser->tokens)) throw new InvalidArgumentException('Check the formula operators.');
        return $answer;
    }

    private function take(string $token): void {
        if (($this->tokens[$this->at++]??'')!==$token) throw new InvalidArgumentException("Expected $token in formula.");
    }

    private function finite(float $n): float {
        if (!is_finite($n)) throw new InvalidArgumentException('Result out of range. Check the formula and its inputs.');
        return $n;
    }

    // Precedence climbing. Powers associate from the right and bind before unary minus.
    private function expression(int $minimum): float {
        $token=$this->tokens[$this->at++]??'';
        if (is_numeric($token)) {
            $n=(float)$token;
        } elseif ($token==='-' || $token==='+') {
            $n=($token==='-'?-1:1)*$this->expression(3);
        } elseif ($token==='(') {
            $n=$this->expression(0);
            $this->take(')');
        } elseif (isset(self::FUNCTIONS[$token])) {
            $this->take('(');
            $x=$this->expression(0);
            if (self::FUNCTIONS[$token]===2) {
                $this->take(',');
                $y=$this->expression(0);
            }
            $this->take(')');
            $n=match($token) {
                'abs'=>abs($x),'sqrt'=>sqrt($x),'ln'=>log($x),'log10'=>log10($x),
                'exp'=>exp($x),'min'=>min($x,$y),'max'=>max($x,$y)
            };
        } elseif (isset($this->values[$token])) {
            $n=$this->values[$token];
        } else {
            throw new InvalidArgumentException('Use declared variables, numbers or supported functions.');
        }
        $this->finite($n);
        while (true) {
            $op=$this->tokens[$this->at]??'';
            $rank=match($op){'+','-'=>1,'*','/'=>2,'^'=>4,default=>-1};
            if ($rank<$minimum) break;
            ++$this->at;
            $rhs=$this->expression($rank+($op==='^'?0:1));
            if (($op==='/' && $rhs==0) || ($op==='^' && $n==0 && $rhs<0))
                throw new InvalidArgumentException('Division by zero. Check the input values.');
            $n=$this->finite(match($op){'+'=>$n+$rhs,'-'=>$n-$rhs,'*'=>$n*$rhs,'/'=>$n/$rhs,'^'=>$n**$rhs});
        }
        return (float)$n;
    }
}

final class FieldModule {
    public const UNITS=['1','%','psia','psi','STB','rb','STB/d','Mscf/d','scf/STB','STB/d/psi','ft','in','psi/ft',
        '°F','cP','kg/m³','kW','acres','rb/STB','rb/Mscf','%/yr','ft/s','h','d','mD','°API'];
    public const SECTIONS=['*','overview','assets','wells','production','logs','importProduction','importLogs','assistant',
        'twin','network','geomodel','intelligence','pvt','nodal','vlp','horizontal','lift','decline','volumetrics',
        'cases','papers','administration','audit','users','enterprise','economics','pta','autoPTA','course','opm','lab','store','exchange'];
    private static function keys(mixed $obj,array $keys): void {
        if (!is_array($obj) || array_diff(array_keys($obj),$keys) || array_diff($keys,array_keys($obj)))
            throw new InvalidArgumentException('Required properties are '.implode(', ',$keys).'.');
    }
    public static function slug(mixed $slug): string {
        if (!is_string($slug) || !preg_match('/^[a-z][a-z0-9-]{2,63}$/D',$slug))
            throw new InvalidArgumentException('Use a lowercase package ID starting with a letter, 3–64 letters, digits or hyphens.');
        return $slug;
    }
    private static function text(mixed $text,string $label,int $size): string {
        if (!is_string($text)) throw new InvalidArgumentException("Expected text for $label.");
        return clean($text,$label,$size);
    }
    /** Validate exact JSON shape and units. Numeric package values must be finite JSON numbers. */
    public static function read(mixed $raw): array {
        if (!is_string($raw) || strlen($raw)>24576) throw new InvalidArgumentException('Select a JSON module of up to 24 KiB.');
        try { $m=json_decode($raw,true,10,JSON_THROW_ON_ERROR); }
        catch (JsonException $e) { throw new InvalidArgumentException('Invalid JSON. Check commas, quotes and brackets.'); }
        // Version 2 adds a typed contract around the same bounded calculator.
        // A declared engine is metadata, never a command or dynamic class.
        $keys=['format','id','version','name','author','description','sections','inputs','outputs'];
        if (is_array($m) && ($m['schema_version']??null)==='2.0.0') {
            array_push($keys,'schema_version','domains','unit_systems','determinism');
            self::keys($m['determinism']??null,['engine','tolerance']);
            $t=$m['determinism']['tolerance'];
            if ($m['determinism']['engine']!=='oilpixels.formula/1'||(!is_int($t)&&!is_float($t))||!is_finite($t)||$t<=0||$t>1)
                throw new InvalidArgumentException('Check the formula engine and tolerance.');
            if (($m['unit_systems']??null)!==['FIELD','METRIC']) throw new InvalidArgumentException('Declare FIELD and METRIC units.');
            $domains=$m['domains']??[];
            if (!is_array($domains)||!array_is_list($domains)||!$domains||count($domains)>12) throw new InvalidArgumentException('Declare 1–12 domains.');
            foreach ($domains as $domain) self::text($domain,'domain',64);
        }
        self::keys($m,$keys);
        // Original third-party files and saved formulas keep their original bytes and digests.
        if (!in_array($m['format'],['oilpixels.formula/1','stratafield.formula/1'],true)) throw new InvalidArgumentException('Use the oilpixels.formula/1 format.');
        self::slug($m['id']);
        if (!is_string($m['version']) || !preg_match('/^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/D',$m['version']))
            throw new InvalidArgumentException('Enter a three-part version such as 1.0.0.');
        foreach (['name'=>80,'author'=>80,'description'=>320] as $key=>$len) $m[$key]=self::text($m[$key],$key,$len);
        foreach (['sections'=>count(self::SECTIONS),'inputs'=>16,'outputs'=>12] as $key=>$limit) {
            if (!is_array($m[$key]) || !array_is_list($m[$key]) || !$m[$key] || count($m[$key])>$limit)
                throw new InvalidArgumentException("Use a list of 1–$limit $key.");
        }
        foreach ($m['sections'] as $section) choice($section,self::SECTIONS,'section');
        $keys=[];
        foreach (['inputs','outputs'] as $kind) {
            foreach ($m[$kind] as $i=>$spec) {
                self::keys($spec,$kind==='inputs'?['key','label','unit','default','min','max']:['key','label','unit','formula']);
                $key=$spec['key'];
                if (!is_string($key) || !ModuleExpression::validKey($key) || isset($keys[$key]))
                    throw new InvalidArgumentException('Use unique variable names starting with a lowercase letter.');
                $keys[$key]=true;
                choice($spec['unit'],self::UNITS,'unit');
                $m[$kind][$i]['label']=self::text($spec['label'],'variable label',64);
                if ($kind==='inputs') {
                    foreach (['min','max','default'] as $k) {
                        if (!is_float($spec[$k]) && !is_int($spec[$k])) throw new InvalidArgumentException("Use numeric $k for $key.");
                        num($spec[$k],$key,-1e15,1e15);
                    }
                    num($spec['default'],$key,$spec['min'],$spec['max']);
                } else {
                    self::text($spec['formula'],'formula',400);
                }
            }
        }
        return $m;
    }
    /** Default checks use the same interpreter as manual runs. Never infer a missing user input. */
    public static function calculate(array $m,?array $values=null): array {
        $known=[]; $results=[];
        foreach ($m['inputs'] as $input) {
            $key=$input['key'];
            $value=$values===null?$input['default']:($values[$key]??null);
            $known[$key]=num($value,$input['label'],$input['min'],$input['max']);
        }
        if ($values!==null && array_diff_key($values,$known)) throw new InvalidArgumentException('Remove undeclared inputs.');
        foreach ($m['outputs'] as $output) {
            try { $n=ModuleExpression::run($output['formula'],$known); }
            catch (InvalidArgumentException $e) { throw new InvalidArgumentException($output['label'].'. '.$e->getMessage()); }
            $known[$output['key']]=$n;
            $results[]=['label'=>$output['label'],'unit'=>$output['unit'],'value'=>$n];
        }
        return $results;
    }
    public static function summary(array $m): array {
        // Non-installers can run installed calculators without receiving vendor source.
        unset($m['outputs']);
        return $m;
    }
}

/** Optional external sales links are supplied by the deployment owner, never by an imported module.
 * The server never fetches a URL. Purchase, license management and download remain with the publisher.
 */
function moduleOffers(): array {
    $entries=json_decode(getenv('OILPIXELS_MODULE_CATALOG')?:getenv('STRATA_MODULE_CATALOG')?:'[]',true,6);
    if (!is_array($entries)) return [];
    $offers=[];
    foreach (array_slice($entries,0,50) as $entry) {
        if (!is_array($entry)) continue;
        $url=$entry['url']??'';
        $sha=$entry['sha256']??'';
        if (!is_string($url) || !filter_var($url,FILTER_VALIDATE_URL) || parse_url($url,PHP_URL_SCHEME)!=='https'
            || parse_url($url,PHP_URL_USER)!==null || !is_string($sha) || !preg_match('/^[a-f0-9]{64}$/D',$sha)
            || !is_string($entry['name']??null) || !trim($entry['name'])) continue;
        $offers[]=['name'=>mb_substr($entry['name'],0,80),'url'=>$url,'sha256'=>$sha];
    }
    return $offers;
}

/** All requests arrive after login and CSRF checks in api.php. Catalog packages can run
 * without installation. A private source or any state change needs the original installer.
 */
function moduleRequest(array $d): array {
    global $db,$user;
    $op=choice($d['op']??'',['list','run','source','preview','install','remove'],'module operation');
    $examples=['production-check','well-drawdown','pore-volume'];
    $guest=!empty($user['guest']);
    if ($op==='list') {
        $list=[];
        foreach (allRows('SELECT manifest FROM sf_modules WHERE slug<>? ORDER BY slug',[PtaAddon::SLOT]) as $row)
            $list[]=FieldModule::summary(FieldModule::read($row['manifest']));
        $samples=[];
        foreach ($examples as $name) {
            $raw=file_get_contents(__DIR__.'/../public/samples/'.$name.'.opmodule.json');
            if ($raw===false) throw new RuntimeException('Missing example module.');
            $samples[]=FieldModule::summary(FieldModule::read($raw));
        }
        $admin=!$guest && ($user['role']??'')==='admin' && (int)$user['id']===installerId();
        return ['installed'=>$list,'samples'=>$samples,'offers'=>$admin?moduleOffers():[],
            'units'=>FieldModule::UNITS,'sections'=>FieldModule::SECTIONS];
    }
    if ($op==='run') {
        $id=FieldModule::slug($d['id']??null);
        if (!empty($d['sample'])) {
            choice($id,$examples,'example');
            $raw=file_get_contents(__DIR__.'/../public/samples/'.$id.'.opmodule.json');
        } else {
            $raw=one('SELECT manifest FROM sf_modules WHERE slug=?',[$id])['manifest']??null;
        }
        if (!$raw) fail('This module is no longer available. Reopen Modules.',404);
        $m=FieldModule::read($raw);
        if (($d['version']??null)!==$m['version']) fail('Module changed. Reopen Modules.',409);
        if (!is_array($d['values']??null)) fail('Provide input values.');
        return ['results'=>FieldModule::calculate($m,$d['values'])];
    }
    if ($guest) fail('Guests can only run examples.',403);
    requireInstaller();
    if ($op==='source' || $op==='remove') {
        $id=FieldModule::slug($d['id']??null);
        $row=one('SELECT version, manifest FROM sf_modules WHERE slug=?',[$id]);
        if (!$row) fail('Module not found. Reopen Modules.',404);
        $sha=hash('sha256',$row['manifest']);
        if ($op==='source') return ['source'=>$row['manifest'],'digest'=>$sha];
        if (($d['version']??'')!==$row['version'] || !is_string($d['digest']??null) || !hash_equals($sha,$d['digest']))
            fail('The module has changed. Review it again.',409);
        $db->beginTransaction();
        $q=query('DELETE FROM sf_modules WHERE slug=? AND version=? AND manifest=?',[$id,$row['version'],$row['manifest']]);
        if ($q->rowCount()!==1) { $db->rollBack(); fail('Module changed. Reopen Modules.',409); }
        audit('Module removed',$id.' '.$row['version'],['sha256'=>$sha]);
        $db->commit();
        return ['ok'=>true];
    }

    $raw=$d['source']??null;
    $m=FieldModule::read($raw);
    $digest=hash('sha256',$raw);
    $expected=$d['expected']??'';
    if ($expected!=='' && (!is_string($expected) || !hash_equals($digest,strtolower(trim($expected)))))
        fail('Publisher checksum mismatch. Use the original file or check with the publisher.',422);
    $results=FieldModule::calculate($m);
    $row=one('SELECT version,manifest FROM sf_modules WHERE slug=?',[$m['id']]);
    $previous=$row ? hash('sha256',$row['manifest']) : '';
    $newer=!$row || version_compare($m['version'],$row['version'],'>');
    if ($op==='preview') return ['module'=>$m,'results'=>$results,'digest'=>$digest,'previous'=>$previous,
        'current'=>$row['version']??null,'newer'=>$newer];
    if (($d['confirm']??null)!==true || !is_string($d['digest']??null) ||
        !hash_equals($digest,$d['digest']) || ($d['previous']??null)!==$previous)
        fail('Check the package and confirm this exact revision before saving.',409);
    if (!$newer) fail('Updates require a higher module version.',409);
    $db->beginTransaction();
    $args=[$m['version'],$raw,$user['id'],gmdate('Y-m-d H:i:s'),$m['id']];
    if ($row) {
        // A concurrent edit makes this update fail instead of silently overwriting a newer version.
        $q=query('UPDATE sf_modules SET version=?,manifest=?,modified_by=?,modified_at=? WHERE slug=? AND version=? AND manifest=?',
            [...$args,$row['version'],$row['manifest']]);
        if ($q->rowCount()!==1) { $db->rollBack(); fail('Module changed. Reopen Modules.',409); }
    } else {
        if ((int)one('SELECT COUNT(*) AS n FROM sf_modules WHERE slug<>?',[PtaAddon::SLOT])['n']>=100) { $db->rollBack(); fail('Remove an unused module before adding another.'); }
        query('INSERT INTO sf_modules(version,manifest,modified_by,modified_at,slug) VALUES(?,?,?,?,?)',$args);
    }
    audit($row?'Module updated':'Module installed',$m['id'].' '.$m['version'],['sha256'=>$digest,'from'=>$row['version']??null]);
    $db->commit();
    return ['ok'=>true];
}
