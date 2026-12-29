<?php
declare(strict_types=1);
require_once __DIR__.'/../src/Engineering.php';
require_once __DIR__.'/../src/version.php';
/**
 * Build public illustrations of the same field-unit examples used by Oil Pixels.
 * The static site runs entirely offline. It has no access to workspace data.
 * Only evaluated cases are exported. No interpolation is made across flow regimes.
 */
if (PHP_SAPI!=='cli'||$argc!==2) exit("Usage: php tools/showcase.php output.js\n");
$models=[
 'nodal'=>['whp'=>range(100,600,50),'pr'=>range(3000,3800,200),'water_cut'=>[10,30,50,70]],
 'decline'=>['qi'=>range(500,1700,200),'di'=>range(15,55,5),'b'=>[0,0.3,0.6,1]],
 'pvt'=>['api'=>range(25,45,5),'temp_f'=>range(140,220,20),'pressure'=>range(800,4000,400)]
];
$res=['version'=>OILPIXELS_VERSION,'models'=>[]];
foreach ($models as $mode=>$grid) {
    $fields=Engineering::schema()[$mode]['fields'];
    $cases=[];
    [$a,$b,$c]=array_values($grid);
    foreach ($a as $x) foreach ($b as $y) foreach ($c as $z) {
        $r=Engineering::run($mode,array_combine(array_keys($grid),[$x,$y,$z]));
        $chart=$r['charts'][0];
        $cases["$x/$y/$z"]=[
            array_map(static fn($m)=>$m['value']===null?null:round($m['value'],6),array_slice($r['metrics'],0,3)),
            array_map(static fn($s)=>array_map(static fn($p)=>[round($p[0],5),is_null($p[1])?null:round($p[1],6)],$s['points']),$chart['series']),
            $r['warnings']
        ];
    }
    $res['models'][$mode]=['grid'=>$grid,'fields'=>$fields,'cases'=>$cases,'method'=>$r['method'],
        'metrics'=>array_slice($r['metrics'],0,3)];
}
file_put_contents($argv[1],'const examples = '.json_encode($res,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR).";\n");
