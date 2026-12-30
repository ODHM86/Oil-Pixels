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
 'nodal'=>['whp'=>range(100,600,50),'pr'=>range(3000,3800,200),'water_cut'=>[10,30,50,70],'pi'=>[0.6,0.9,1.2,1.5,1.8]],
 'decline'=>['qi'=>range(500,1700,200),'di'=>range(15,55,5),'b'=>[0,0.3,0.6,1]],
 'pvt'=>['api'=>range(25,45,5),'temp_f'=>range(140,220,20),'pressure'=>range(800,4000,400)]
];
$res=['version'=>OILPIXELS_VERSION,'models'=>[]];
foreach ($models as $mode=>$grid) {
    $fields=Engineering::schema()[$mode]['fields'];
    $cases=[];
    // The fourth nodal control changes inflow and may remove the operating point.
    // Evaluate all dimensions from the same engine as the private workspace.
    $combinations=[[]];
    foreach ($grid as $key=>$values) {
        $expanded=[];
        foreach ($combinations as $input) foreach ($values as $value) $expanded[]=$input+[$key=>$value];
        $combinations=$expanded;
    }
    foreach ($combinations as $input) {
        $r=Engineering::run($mode,$input);
        $chart=$r['charts'][0];
        $cases[implode('/',$input)]=[
            array_map(static fn($m)=>$m['value']===null?null:round($m['value'],6),array_slice($r['metrics'],0,3)),
            array_map(static fn($s)=>array_map(static fn($p)=>[round($p[0],5),is_null($p[1])?null:round($p[1],6)],$s['points']),$chart['series']),
            $r['warnings']
        ];
    }
    $res['models'][$mode]=['grid'=>$grid,'fields'=>$fields,'cases'=>$cases,'method'=>$r['method'],
        'metrics'=>array_slice($r['metrics'],0,3)];
}
// Keep public statistics separate from synthetic well models. Store the original
// reporting basis so the browser can weight annual rates by actual calendar days.
$series=[];
foreach (['eia'=>'eia-oil.csv','texas'=>'texas-oil.csv'] as $source=>$name) {
    $fp=fopen(__DIR__.'/../public/samples/'.$name,'r');
    fgetcsv($fp,0,',','"','');
    while (($row=fgetcsv($fp,0,',','"',''))!==false) {
        [$month,$rate]=$row;
        if (!preg_match('/^202[0-5]-(0[1-9]|1[0-2])$/D',$month)) continue;
        if (!is_numeric($rate) || (float)$rate<0 || isset($series[$month][$source]))
            throw new RuntimeException('Invalid public oil series.');
        $series[$month][$source]=(float)$rate;
    }
    fclose($fp);
}
ksort($series);
if (count($series)!==72) throw new RuntimeException('Expected 72 months in 2020–2025.');
foreach ($series as $month=>$values) {
    if (count($values)!==2) throw new RuntimeException('Incomplete public oil data for '.$month);
    $days=(int)(new DateTimeImmutable($month.'-01',new DateTimeZone('UTC')))->format('t');
    $res['production'][]=[$month,$days,$values['eia'],$values['texas']];
}
file_put_contents($argv[1],'const examples = '.json_encode($res,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR).";\n");
