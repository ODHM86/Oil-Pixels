<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/Engineering.php';

// CLI checks without PHPUnit or configuration affecting assert().
$checks = 0;
$check = static function (bool $ok, string $name) use (&$checks): void {
    ++$checks;
    if (!$ok) {
        throw new RuntimeException("Failed engineering check — $name");
    }
};
$near = static function (float $actual, float $expected, float $tol, string $name) use ($check): void {
    $check(abs($actual - $expected) <= $tol, "$name ($actual vs $expected)");
};
$invalid = static function (string $mode, array $input) use ($check): void {
    try {
        Engineering::run($mode, $input);
    } catch (InvalidArgumentException $e) {
        $check($e->getMessage() !== '', "$mode validation message");
        return;
    }
    $check(false, "$mode accepted invalid input");
};
$metrics = static fn(array $r) => array_column($r['metrics'], 'value', 'label');
$run = [];
foreach (Engineering::schema() as $key => $schema) {
    $r = $run[$key] = Engineering::run($key);
    $check($r['mode'] === $key && count($r['inputs']) === count($schema['fields']), "$key schema");
    $check(!empty($r['metrics']) && !empty($r['charts']) && !empty($r['rows']), "$key outputs");
    $check((bool)json_encode($r, JSON_THROW_ON_ERROR), "$key JSON");
    $check(Engineering::run($key, $r['inputs']) === $r, "$key reproducibility");
    foreach ($r['charts'] as $chart) {
        foreach ($chart['series'] as $series) {
            $x = -INF;
            foreach ($series['points'] as [$a, $b]) {
                $check($a > $x && is_finite($b), "$key ordered finite $chart[title] points");
                $x = $a;
            }
        }
    }
}

// Published zFactor examples and the Fluids Beggs–Brill example in docs/engineering.md.
$z = new ReflectionMethod(Engineering::class, 'zFactor');
foreach ([[1.5, 1.1, 0.4463987], [1.5, 2.0, 0.9551087], [3.5, 1.7, 0.8619509]] as [$pr, $tr, $expected]) {
    $near($z->invoke(null, $pr, $tr), $expected, 1e-7, "DAK Ppr $pr Tpr $tr");
}
$gradient = new ReflectionMethod(Engineering::class, 'gradient');
$area = M_PI * 0.05 ** 2 / 4;
$bb = $gradient->invoke(null, 1e7, 0.05, 0, 0, 0.0487,
    0.54 / 915 / $area, 0.06 / 2.67 / $area, 915, 2.67, 180e-6, 14e-6);
$near($bb['dp'], 686.9724506803469, 1e-6, 'Beggs–Brill horizontal drop in Pa/m');

// Single-phase laminar pressure gradient by Hagen–Poiseuille and hydrostatic head.
$water = $gradient->invoke(null, 1e6, 0.02, 0, M_PI / 2, 0.03, 0.01, 0, 1000, 1.2, 0.001, 0.00001);
$near($water['dp'], 1000 * 9.80665 + 32 * 0.001 * 0.01 / 0.02 ** 2, 1e-7, 'Water head and laminar friction');

$pb = $metrics($run['pvt'])['Bubble point'];
$near($pb, 2001.9777, 0.0001, 'Standing bubble point');
$sat = $metrics(Engineering::run('pvt', ['pressure' => $pb]));
$below = $metrics(Engineering::run('pvt', ['pressure' => $pb * 0.7]));
$above = $metrics($run['pvt']);
$check($below['Solution GOR'] < 450 && $sat['Solution GOR'] === $above['Solution GOR'], 'Saturation cap');
$check($sat['Oil FVF'] > max($below['Oil FVF'], $above['Oil FVF']), 'Peak FVF');
$check($sat['Oil viscosity'] < min($below['Oil viscosity'], $above['Oil viscosity']), 'Viscosity minimum');

$well = $run['vlp'];
$line = $run['horizontal'];
$near($well['rows'][0]['Pressure (psia)'], $well['inputs']['whp'], 0, 'Wellhead boundary');
$near(end($line['rows'])['Pressure (psia)'], $line['inputs']['outlet'], 0, 'Outlet boundary');
foreach ([$well, $line] as $traverse) {
    $hold = array_column($traverse['rows'], 'Liquid holdup (%)');
    $check(max($hold) <= 100 && min($hold) > 0, 'Physical holdup');
    $near($traverse['charts'][0]['series'][0]['points'][11][1], $traverse['metrics'][0]['value'], 1e-6, 'Rate sweep at target');
}
$wide = $metrics(Engineering::run('horizontal', ['pipe_id' => 6]));
$check($wide['Pressure drop'] < $metrics($line)['Pressure drop'], 'Larger pipe reduces pressure loss');

$n = $metrics($run['nodal']);
$balance = $metrics(Engineering::run('vlp', ['rate' => $n['Balanced liquid rate']]));
$near($balance['Flowing bottomhole'], $n['Flowing bottomhole'], 0.05, 'Intersection residual');
$near($n['Balanced liquid rate'], 1.2 * (3400 - $n['Flowing bottomhole']), 1e-5, 'Linear inflow segment');
$noFlow = Engineering::run('nodal', ['pr' => 1500]);
$check($noFlow['metrics'][0]['value'] === null && $noFlow['warnings'], 'No fabricated intersection');
$near($metrics($noFlow)['Theoretical open flow'], 1000, 1e-6, 'Saturated Vogel capacity');

$lift = $metrics($run['lift']);
$near($lift['ESP differential'], $lift['Required discharge'] - $lift['Pump intake'], 1e-8, 'ESP pressure balance');
$near($lift['Ideal ESP stages'], ceil($lift['Liquid head'] / 20), 0, 'ESP stages rounded up');
$near($run['lift']['rows'][0]['Required BHP (psia)'], $metrics($well)['Flowing bottomhole'], 2, 'Split vs unsplit traverse');
$positive = array_filter($run['lift']['rows'], static fn($r) => $r['Pressure margin (psi)'] >= 0);
$near($lift['First sufficient gas rate'], reset($positive)['Injection (Mscf/d)'], 0, 'Gas-lift threshold');
$shallow = Engineering::run('lift', ['pump_md' => 1, 'rate' => 2200]);
$check($shallow['metrics'][0]['value'] === null && $shallow['warnings'], 'Unavailable pump duty');

$base = ['qi' => 100, 'months' => 12, 'di' => 20, 'limit' => 0];
$exp = $metrics(Engineering::run('decline', $base + ['b' => 0]));
$near($exp['Final oil rate'], 100 * exp(-0.2), 1e-8, 'Exponential endpoint');
$near($exp['Forecast oil'], 36525 * (1 - exp(-0.2)) / 0.2, 1e-6, 'Exponential integral');
$harmonic = $metrics(Engineering::run('decline', $base + ['b' => 1]));
$near($harmonic['Forecast oil'], 36525 * log(1.2) / 0.2, 1e-6, 'Harmonic integral');
$flat = $metrics(Engineering::run('decline', ['di' => 0] + $base));
$near($flat['Forecast oil'], 36525, 1e-6, 'No decline');
$cut = Engineering::run('decline', ['limit' => 95] + $base);
$near($metrics($cut)['Final oil rate'], 95, 1e-8, 'Partial period limit');
$near(array_sum(array_column($cut['rows'], 'Period oil (STB)')), $metrics($cut)['Forecast oil'], 1e-6, 'Period sum');

$inventory = $metrics(Engineering::run('volumetrics', ['area' => 1, 'net_pay' => 1, 'porosity' => 20, 'swi' => 20,
    'sgi' => 5, 'boi' => 1.2, 'rf' => 40, 'np' => 30]));
$near($inventory['Original oil in place'], 7758.36734694 * 0.2 * 0.75 / 1.2, 1e-5, 'Acre-foot conversion');
$near($inventory['Remaining recoverable'], $inventory['Original oil in place'] * 0.4 - 30, 1e-6, 'Recovery balance');

$invalid('unknown', []);
$invalid('pvt', ['api' => NAN]);
$invalid('vlp', ['whp' => null]);
$invalid('nodal', ['md' => 5000]);
$invalid('horizontal', ['gor' => 200]);
$invalid('lift', ['pump_md' => 9000]);
$invalid('lift', ['rate' => 4000]);
$invalid('decline', ['months' => 1.5]);
$invalid('decline', ['limit' => 1100]);
$invalid('volumetrics', ['swi' => 90, 'sgi' => 11]);
$invalid('volumetrics', ['np' => 1e10]);
$invalid('pvt', ['unexpected' => 1]);
echo "Engineering checks passed ($checks).\n";
