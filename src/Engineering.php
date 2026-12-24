<?php
declare(strict_types=1);

/**
 * Field-unit inputs, absolute pressures. Equations, variants and boundaries in
 * docs/engineering.md. This library has no database, UI or network dependencies.
 */
final class Engineering
{
    private const PSI = 6894.757293168;      // Pa
    private const FT = 0.3048;               // m
    private const BBL = 0.158987294928;     // m³
    private const G = 9.80665;               // m/s²
    private const WATER = 999.016;           // reference density, kg/m³
    private const AIR = 1.223;               // 60 °F, 14.7 psia, kg/m³

    public static function schema(): array
    {
        $fields = [
            // label, unit, default, min, max, group
            'api' => ['Stock-tank oil gravity', '°API', 35, 16.5, 58, 'Fluid'],
            'gas_sg' => ['Gas gravity', 'air = 1', 0.72, 0.59, 0.95, 'Fluid'],
            'rsb' => ['Solution GOR at bubble point', 'scf/STB', 450, 20, 1425, 'Fluid'],
            'temp_f' => ['Fluid temperature at depth', '°F', 180, 100, 258, 'Fluid'],
            'pressure' => ['Evaluation pressure', 'psia', 3200, 14.7, 8000, 'Fluid'],
            'gor' => ['Produced GOR', 'scf/STB', 450, 20, 8000, 'Fluid'],
            'water_cut' => ['Water cut', '%', 30, 0, 100, 'Fluid'],
            'water_sg' => ['Water gravity', 'water = 1', 1.03, 0.95, 1.3, 'Fluid'],
            'tension' => ['Gas–liquid tension', 'dyn/cm', 30, 1, 80, 'Fluid'],
            'pr' => ['Reservoir pressure', 'psia', 3400, 100, 8000, 'Inflow'],
            'pi' => ['Liquid productivity index', 'STB/d/psi', 1.2, 0.01, 100, 'Inflow'],
            'rate' => ['Target liquid rate', 'STB/d', 1550, 1, 50000, 'Operating point'],
            'whp' => ['Flowing wellhead pressure', 'psia', 250, 14.7, 7500, 'Tubing'],
            'surface_f' => ['Wellhead temperature', '°F', 110, 70, 258, 'Tubing'],
            'tvd' => ['True vertical depth', 'ft', 7500, 0, 25000, 'Tubing'],
            'md' => ['Measured depth', 'ft', 7800, 1, 50000, 'Tubing'],
            'tubing_id' => ['Tubing inside diameter', 'in', 2.441, 1, 10, 'Tubing'],
            'roughness' => ['Absolute roughness', 'in', 0.0018, 0, 0.05, 'Tubing'],
            'length' => ['Horizontal length', 'ft', 10000, 1, 250000, 'Flowline'],
            'pipe_id' => ['Pipe inside diameter', 'in', 3.068, 1, 36, 'Flowline'],
            'outlet' => ['Outlet pressure', 'psia', 150, 14.7, 7500, 'Flowline'],
            'pump_md' => ['Pump setting depth', 'ft MD', 7500, 1, 50000, 'ESP'],
            'stage_head' => ['Head per stage at duty', 'ft', 20, 0.1, 250, 'ESP'],
            'efficiency' => ['Pump efficiency', '%', 60, 1, 100, 'ESP'],
            'injection' => ['Maximum lift gas rate', 'Mscf/d', 1500, 1, 25000, 'Gas lift'],
            'injection_md' => ['Injection depth', 'ft MD', 6500, 1, 50000, 'Gas lift'],
            'area' => ['Oil-zone area', 'acres', 640, 0.01, 10000000, 'Rock and fluids'],
            'net_pay' => ['Average net pay', 'ft', 45, 0.01, 10000, 'Rock and fluids'],
            'porosity' => ['Effective porosity', '%', 20, 0.01, 75, 'Rock and fluids'],
            'swi' => ['Initial water saturation', '%', 25, 0, 100, 'Rock and fluids'],
            'sgi' => ['Initial free gas saturation', '%', 0, 0, 100, 'Rock and fluids'],
            'boi' => ['Initial oil FVF', 'rb/STB', 1.24, 0.5, 5, 'Rock and fluids'],
            'rf' => ['Assumed recovery factor', '%', 35, 0, 100, 'Recovery'],
            'np' => ['Oil produced to date', 'STB', 2150000, 0, 1e13, 'Recovery'],
            'qi' => ['Initial oil rate', 'STB/d', 1100, 0.01, 1000000, 'Forecast'],
            'di' => ['Initial nominal decline', '%/yr', 35, 0, 500, 'Forecast'],
            'b' => ['Arps exponent', 'b', 0.6, 0, 1, 'Forecast'],
            'months' => ['Forecast horizon', 'months', 60, 1, 600, 'Forecast'],
            'limit' => ['Economic rate limit', 'STB/d', 100, 0, 1000000, 'Forecast']
        ];
        $fluid = ['api', 'gas_sg', 'rsb', 'temp_f'];
        $stream = [...$fluid, 'gor', 'water_cut', 'water_sg', 'tension'];
        $tubing = ['whp', 'surface_f', 'tvd', 'md', 'tubing_id', 'roughness'];
        $modes = [
            'pvt' => ['Black-oil PVT', 'Estimate fluid properties across a pressure range.',
                ['pressure', ...$fluid]],
            'nodal' => ['Nodal analysis', 'Find where reservoir inflow and tubing outflow balance.',
                ['pr', 'pi', ...$tubing, ...$stream]],
            'vlp' => ['Vertical lift', 'Trace flowing pressure and liquid holdup from the wellhead.',
                ['rate', ...$tubing, ...$stream]],
            'horizontal' => ['Horizontal flow', 'Calculate the inlet pressure needed to reach a specified outlet pressure.',
                ['rate', 'outlet', 'length', 'pipe_id', 'roughness', ...$stream]],
            'lift' => ['Artificial lift', 'Screen ESP duty and gas injection at a target liquid rate.',
                ['rate', 'pr', 'pi', 'pump_md', 'stage_head', 'efficiency', 'injection', 'injection_md', ...$tubing, ...$stream]],
            'volumetrics' => ['Oil in place', 'Estimate original oil in place and test recovery assumptions.',
                ['area', 'net_pay', 'porosity', 'swi', 'sgi', 'boi', 'rf', 'np']],
            'decline' => ['Decline forecast', 'Forecast oil rate and cumulative production to the first limit.',
                ['qi', 'di', 'b', 'months', 'limit']]
        ];
        $schema = [];
        foreach ($modes as $name => [$label, $description, $keys]) {
            $mode = compact('label', 'description');
            foreach ($keys as $key) {
                [$label, $unit, $default, $min, $max, $group] = $fields[$key];
                if ($name === 'horizontal' && $key === 'roughness') {
                    $group = 'Flowline';
                }
                if ($key === 'temp_f' && in_array($name, ['horizontal', 'pvt'], true)) {
                    $label = 'Fluid temperature';
                }
                $mode['fields'][] = compact('key', 'label', 'unit', 'default', 'min', 'max', 'group');
            }
            $schema[$name] = $mode;
        }
        return $schema;
    }

    /**
     * Validate and normalize a calculator request using the field-unit schema.
     * Missing keys use the published defaults. Unknown keys are errors because
     * silently substituting a default can change the modeled operating point.
     * Both compute and saveCase call this method so snapshots can be reproduced.
     */
    public static function run(string $mode, array $inputs = []): array
    {
        $schema = self::schema()[$mode] ?? throw new InvalidArgumentException('Unknown engineering calculation.');
        $u = [];
        foreach ($schema['fields'] as $field) {
            $k = $field['key'];
            $v = array_key_exists($k, $inputs) ? $inputs[$k] : $field['default'];
            if (!is_numeric($v) || !is_finite((float)$v) || $v < $field['min'] || $v > $field['max']) {
                throw new InvalidArgumentException("{$field['label']} must be between {$field['min']} and {$field['max']} {$field['unit']}.");
            }
            $u[$k] = (float)$v;
        }
        if (array_diff_key($inputs, $u)) {
            throw new InvalidArgumentException('An input does not belong to this calculation.');
        }
        if (isset($u['gor']) && $u['gor'] < $u['rsb']) {
            throw new InvalidArgumentException('Produced GOR must cover the solution GOR. Check both values in scf/STB.');
        }
        foreach (['tvd', 'pump_md', 'injection_md'] as $key) {
            if (isset($u[$key]) && $u[$key] > $u['md']) {
                throw new InvalidArgumentException('Measured depth must cover TVD and all lift equipment depths.');
            }
        }
        $result = match ($mode) {
            'pvt' => self::pvt($u),
            'nodal' => self::nodal($u),
            'vlp', 'horizontal' => self::profile($u),
            'lift' => self::lift($u),
            'volumetrics' => self::volumetrics($u),
            'decline' => self::decline($u),
        };
        return ['mode' => $mode, 'inputs' => $u] + $result;
    }

    private static function metric(string $label, ?float $value, string $unit): array
    {
        return compact('label', 'value', 'unit');
    }

    private static function chart(string $title, string $xLabel, string $yLabel, array $curves): array
    {
        $series = [];
        foreach ($curves as $label => $points) {
            if ($points) {
                $series[] = compact('label', 'points');
            }
        }
        return compact('title', 'xLabel', 'yLabel', 'series');
    }

    private static function decline(array $u): array
    {
        if ($u['months'] !== floor($u['months'])) {
            throw new InvalidArgumentException('Enter a whole number of forecast months.');
        }
        $q = $u['qi'];
        $limit = $u['limit'];
        if ($limit >= $q) {
            throw new InvalidArgumentException('Economic limit must be less than the initial oil rate.');
        }
        $b = $u['b'];
        $d = $u['di'] / 100;
        $end = $u['months'];
        $warnings = [];
        if ($limit > 0 && $d > 0) {
            $logRatio = log($q / $limit);
            $atLimit = 12 * ($b < 1e-10 ? $logRatio : expm1($b * $logRatio) / $b) / $d;
            if ($atLimit < $end) {
                $end = $atLimit;
                $warnings[] = 'Forecast stops where the economic rate limit is reached. The last period may be a partial month.';
            }
        }
        $rows = $rates = $oil = [];
        $last = 0;
        for ($i = 0; $i <= ceil($end); $i++) {
            $m = min($end, $i);
            $years = $m / 12;
            $x = $b < 1e-10 ? $years * $d : log1p($years * $b * $d) / $b;
            $rate = $q * exp(-$x);
            $cumulative = $q * 365.25 * match (true) {
                $d === 0.0 => $years,
                $b === 1.0 => $x / $d,
                default => -expm1(($b - 1) * $x) / ((1 - $b) * $d)
            };
            $rates[] = [$m, $rate];
            $oil[] = [$m, $cumulative];
            $rows[] = ['Month' => $m, 'Oil (STB/d)' => $rate, 'Period oil (STB)' => $cumulative - $last, 'Cumulative (STB)' => $cumulative];
            $last = $cumulative;
        }
        $metrics = [
            self::metric('Forecast oil', $last, 'STB'),
            self::metric('Final oil rate', $rate, 'STB/d'),
            self::metric('Producing time', $end, 'months'),
            self::metric('Initial oil rate', $q, 'STB/d')
        ];
        $charts = [
            self::chart('Oil rate', 'Month', 'Oil (STB/d)', ['Oil' => $rates]),
            self::chart('Cumulative oil', 'Month', 'Oil (STB)', ['Oil' => $oil])
        ];
        $method = 'Arps decline with nominal annual decline and 365.25 days per year. This is a forward scenario under stable operating conditions, with no history fitting or downtime.';
        return compact('metrics', 'charts', 'warnings', 'method', 'rows');
    }

    private static function bubble(array $u, float $t): float
    {
        $factor = 10 ** (0.00091 * $t - 0.0125 * $u['api']);
        return 18.2 * (($u['rsb'] / $u['gas_sg']) ** 0.83 * $factor - 1.4);
    }

    /** Solve reduced density by bracketing the DAK equation of state. */
    private static function zFactor(float $pr, float $tr): float
    {
        $c1 = 0.3265 - 1.07 / $tr - 0.5339 / $tr ** 3 + 0.01569 / $tr ** 4 - 0.05165 / $tr ** 5;
        $a = -0.7361 / $tr + 0.1844 / $tr ** 2;
        $c2 = 0.5475 + $a;
        $c3 = -0.1056 * $a;
        $c4 = 0.6134 / $tr ** 3;
        $target = 0.27 * $pr / $tr;
        $lo = 0;
        $hi = 4;
        for ($i = 0; $i < 38; $i++) {
            $r = ($lo + $hi) / 2;
            $r2 = $r * $r;
            $z = 1 + $c1 * $r + $c2 * $r2 + $c3 * $r2 * $r2 * $r
                 + $c4 * $r2 * (1 + 0.721 * $r2) * exp(-0.721 * $r2);
            if ($z * $r > $target) {
                $hi = $r;
            } else {
                $lo = $r;
            }
        }
        if (abs($z * $r - $target) > 1e-8 || $z <= 0) {
            throw new InvalidArgumentException('Gas compressibility did not converge. Check fluid properties.');
        }
        return $z;
    }

    /** Oil and gas properties. Densities in kg/m³, viscosities in cP. Bg in m³ per standard m³. */
    private static function fluid(array $u, float $p, float $t): array
    {
        if ($p < 14.7 || $p > 8000) {
            throw new EngineeringRangeError('Pressure along the flow path leaves the supported range of 14.7–8,000 psia. Check rate, diameter and pressures.');
        }
        $gg = $u['gas_sg'];
        $api = $u['api'];
        $sg = 141.5 / (131.5 + $api);
        $pb = self::bubble($u, $t);
        if ($pb < 14.7) {
            throw new InvalidArgumentException('Bubble point is below standard pressure. Check solution GOR and oil gravity.');
        }
        $rs = $p >= $pb ? $u['rsb'] : $u['rsb'] * (($p + 25.48) / ($pb + 25.48)) ** (1 / 0.83);
        $bo = 0.972 + 0.000147 * ($rs * sqrt($gg / $sg) + 1.25 * $t) ** 1.175;
        $dead = 10 ** (10 ** (3.0324 - 0.02023 * $api) / ($t ** 1.163)) - 1;
        $muOil = 10.715 * ($rs + 100) ** -0.515 * $dead ** (5.44 * ($rs + 150) ** -0.338);
        if ($p > $pb) {
            // Integrate co(P) = C/P with fixed composition above the bubble point.
            $c = (5 * $rs + 17.2 * $t - 1180 * $gg + 12.61 * $api - 1433) / 1e5;
            if ($c <= 0) {
                throw new InvalidArgumentException('Vasquez–Beggs gives nonpositive compressibility for these inputs. Use measured PVT data.');
            }
            $bo *= ($pb / $p) ** $c;
            $m = 2.6 * $p ** 1.187 * exp(-11.513 - 8.98e-5 * $p);
            $muOil *= ($p / $pb) ** $m;
        }

        $rankine = $t + 459.67;
        $tr = $rankine / (168 + 325 * $gg - 12.5 * $gg ** 2);
        $pr = $p / (677 + 15 * $gg - 37.5 * $gg ** 2);
        $z = self::zFactor($pr, $tr);
        $bg = $z * $rankine / 519.67 * 14.7 / $p;
        $rhoGas = self::AIR * $gg / $bg;
        $rhoOil = (self::WATER * $sg + self::AIR * $gg * $rs * self::FT ** 3 / self::BBL) / $bo;
        $mw = 28.97 * $gg;
        $k = (9.379 + 0.01607 * $mw) * $rankine ** 1.5 / (209.2 + 19.26 * $mw + $rankine);
        $x = 3.448 + 986.4 / $rankine + 0.01009 * $mw;
        $muGas = 1e-4 * $k * exp($x * ($rhoGas / 1000) ** (2.447 - 0.2224 * $x));
        return compact('pb', 'rs', 'bo', 'bg', 'z', 'muOil', 'muGas', 'rhoOil', 'rhoGas');
    }

    private static function fluidWarnings(array $u): array
    {
        $warnings = [];
        foreach ([$u['temp_f'], $u['surface_f'] ?? $u['temp_f']] as $t) {
            $pb = self::bubble($u, $t);
            if ($pb < 130 || $pb > 7000 || $t < 100) {
                $warnings[] = 'Some states fall outside Standing’s published temperature or bubble-point range. Treat them as extrapolations.';
                break;
            }
        }
        return $warnings;
    }

    private static function pvt(array $u): array
    {
        $t = $u['temp_f'];
        $p = $u['pressure'];
        $f = self::fluid($u, $p, $t);
        $warnings = self::fluidWarnings($u);
        $bgFactor = self::FT ** 3 / self::BBL;
        $metrics = [
            self::metric('Bubble point', $f['pb'], 'psia'),
            self::metric('Solution GOR', $f['rs'], 'scf/STB'),
            self::metric('Oil FVF', $f['bo'], 'rb/STB'),
            self::metric('Oil viscosity', $f['muOil'], 'cP'),
            self::metric('Gas Z-factor', $f['z'], '–'),
            self::metric('Gas FVF', $f['bg'] * 1000 * $bgFactor, 'rb/Mscf'),
            self::metric('Gas viscosity', $f['muGas'], 'cP'),
            self::metric('Oil density', $f['rhoOil'], 'kg/m³')
        ];
        $max = min(8000, max($p * 1.2, $f['pb'] * 1.5, 1000));
        $pressures = [$p];
        if ($f['pb'] <= $max) {
            $pressures[] = $f['pb'];
        }
        for ($i = 0; $i <= 40; $i++) {
            $pressures[] = 150 + $i * ($max - 150) / 40;
        }
        sort($pressures, SORT_NUMERIC);
        $rows = $oil = $solution = $gas = $visc = [];
        foreach (array_unique($pressures, SORT_NUMERIC) as $pressure) {
            $v = self::fluid($u, $pressure, $t);
            $oil[] = [$pressure, $v['bo']];
            $solution[] = [$pressure, $v['rs']];
            $gas[] = [$pressure, $v['z']];
            $visc[] = [$pressure, $v['muOil']];
            $rows[] = ['Pressure (psia)' => $pressure, 'Bo (rb/STB)' => $v['bo'], 'Rs (scf/STB)' => $v['rs'],
                'Oil (cP)' => $v['muOil'], 'Gas Z' => $v['z'], 'Bg (rb/Mscf)' => $v['bg'] * 1000 * $bgFactor,
                'Gas (cP)' => $v['muGas'], 'Oil (kg/m³)' => $v['rhoOil'], 'Gas (kg/m³)' => $v['rhoGas']];
        }
        if ($p < 150) {
            $warnings[] = 'The requested pressure is below the sweep range. Low-pressure gas and dissolved-gas results are extrapolations.';
        }
        $charts = [
            self::chart('Oil formation volume factor', 'Pressure (psia)', 'Bo (rb/STB)', ['Bo' => $oil]),
            self::chart('Solution gas–oil ratio', 'Pressure (psia)', 'Rs (scf/STB)', ['Rs' => $solution]),
            self::chart('Oil viscosity', 'Pressure (psia)', 'Viscosity (cP)', ['Oil' => $visc]),
            self::chart('Gas compressibility factor', 'Pressure (psia)', 'Z', ['Gas' => $gas])
        ];
        $method = 'Standing, Vasquez–Beggs, Beggs–Robinson, Dranchuk–Abou-Kassem and Lee et al. for conventional black oil and sweet hydrocarbon gas. Use laboratory measurements for calibration. Metrics use the evaluation pressure.';
        return compact('metrics', 'charts', 'warnings', 'method', 'rows');
    }

    // All quantities inside this section use SI until converted at the path boundary.
    private static function darcy(float $re, float $relative): float
    {
        if ($re <= 2000) {
            return 64 / $re;
        }
        $turbulent = max(4000, $re);
        $inv = 6.0;
        for ($i = 0; $i < 12; $i++) {
            $inv = -2 * log10($relative / 3.7 + 2.51 * $inv / $turbulent);
        }
        $f = 1 / $inv ** 2;
        return $re >= 4000 ? $f : 0.032 + ($f - 0.032) * (($re - 2000) / 2000);
    }

    /** Updated Beggs–Brill map, horizontal and uphill inclinations from horizontal. */
    private static function holdup(float $lambda, float $fr, float $nlv, float $angle): float
    {
        $l1 = 316 * $lambda ** 0.302;
        $l2 = 0.0009252 * $lambda ** -2.468;
        $l3 = 0.1 * $lambda ** -1.4516;
        $l4 = 0.5 * $lambda ** -6.738;
        $s = sin(1.8 * $angle);
        $adjust = static function (float $h, float $factor) use ($lambda, $s): float {
            $c = (1 - $lambda) * max(0, log($factor));
            return min(1, max($lambda, $h) * (1 + $c * ($s - $s ** 3 / 3)));
        };
        if (($lambda < 0.4 && $fr > $l1) || ($lambda >= 0.4 && $fr > $l4)) {
            return $adjust(1.065 * $lambda ** 0.5824 * $fr ** -0.0609, 1);
        }
        if ($lambda < 0.01 || $fr <= $l3) {
            $seg = $adjust(0.98 * $lambda ** 0.4846 * $fr ** -0.0868,
                0.011 * $lambda ** -3.768 * $fr ** -1.614 * $nlv ** 3.539);
            if ($lambda < 0.01 || $fr <= $l2) {
                return $seg;
            }
        }
        $inter = $adjust(0.845 * $lambda ** 0.5351 * $fr ** -0.0173,
            2.96 * $lambda ** 0.305 * $fr ** 0.0978 * $nlv ** -0.4473);
        if ($fr >= $l3) {
            return $inter;
        }
        $w = ($l3 - $fr) / ($l3 - $l2);
        return $w * $seg + (1 - $w) * $inter;
    }

    /** Return pressure gradient [Pa/m], holdup, velocity, acceleration fraction and Re. */
    private static function gradient(
        float $p, float $d, float $relative, float $angle, float $tension,
        float $vsl, float $vsg, float $rhoL, float $rhoG, float $muL, float $muG
    ): array {
        $v = $vsl + $vsg;
        $lambda = $vsl / $v;
        $rho = $rhoL * $lambda + $rhoG * (1 - $lambda);
        $mu = $muL * $lambda + $muG * (1 - $lambda);
        $re = $rho * $v * $d / $mu;
        $f = self::darcy($re, $relative);
        $holdup = 1;
        if ($vsg > 0) {
            $fr = $v ** 2 / (self::G * $d);
            $nlv = $vsl * ($rhoL / (self::G * $tension)) ** 0.25;
            $holdup = self::holdup($lambda, $fr, $nlv, $angle);
            $y = $lambda / $holdup ** 2;
            $l = log($y);
            $s = ($y > 1 && $y < 1.2) ? log(2.2 * $y - 1.2)
                 : $l / (-0.0523 + 3.182 * $l - 0.8725 * $l ** 2 + 0.01853 * $l ** 4);
            if (!is_finite($s) || abs($s) > 7) {
                throw new EngineeringRangeError('Two-phase friction is outside the model range. Check gas rate and diameter.');
            }
            $f *= exp($s);
        }
        $rhoSlip = $rhoL * $holdup + $rhoG * (1 - $holdup);
        $ek = $rhoSlip * $v * $vsg / $p;
        if ($ek >= 0.5) {
            throw new EngineeringRangeError('The acceleration term is too large for this screening model. Check the pressure, diameter and gas rate.');
        }
        $gravity = $rhoSlip * self::G * sin($angle);
        $friction = $rho * $f * $v ** 2 / (2 * $d);
        $dp = ($gravity + $friction) / (1 - $ek);
        return compact('dp', 'holdup', 'v', 'ek', 're');
    }

    /** Evaluate local conditions at a distance from the wellhead or pipeline outlet. */
    private static function state(array $u, float $p, float $at, float $rate, float $injection): array
    {
        $vertical = isset($u['md']);
        $temp = $vertical ? $u['surface_f'] + ($u['temp_f'] - $u['surface_f']) * $at / $u['md'] : $u['temp_f'];
        $angle = $vertical ? asin($u['tvd'] / $u['md']) : 0;
        $id = $u['tubing_id'] ?? $u['pipe_id'];
        $d = $id * self::FT / 12;
        $area = M_PI * $d ** 2 / 4;
        $f = self::fluid($u, $p, $temp);
        $qw = $rate * $u['water_cut'] / 100;
        $qo = $rate - $qw;
        $qLiquid = $qo * $f['bo'] + $qw;
        $water = $qw / $qLiquid;
        $vsl = $qLiquid * self::BBL / (86400 * $area);
        $freeGas = $qo * ($u['gor'] - $f['rs']) + $injection * 1000;
        $vsg = $freeGas * self::FT ** 3 * $f['bg'] / (86400 * $area);
        $gvf = $vsg / ($vsl + $vsg);
        $rhoL = $f['rhoOil'] * (1 - $water) + self::WATER * $u['water_sg'] * $water;
        // Assumed brine viscosity 0.6 cP and Bw=1, no emulsion or gas dissolved in water.
        $muL = ($f['muOil'] * (1 - $water) + 0.6 * $water) / 1000;
        $s = self::gradient($p * self::PSI, $d, $u['roughness'] / $id, $angle, $u['tension'] / 1000,
            $vsl, $vsg, $rhoL, $f['rhoGas'], $muL, $f['muGas'] / 1000);
        $s['dp'] *= self::FT / self::PSI;
        return $s + compact('p', 'at', 'temp', 'gvf', 'rhoL', 'qLiquid');
    }

    /**
     * Midpoint integration. Decreasing distance follows the flow, e.g. to the ESP intake.
     * Split at the injection point so no segment straddles a step in gas rate.
     */
    private static function traverse(
        array $u, float $rate, float $from, float $to, float $p, float $injection = 0, bool $trace = false
    ): array {
        $n = max(24, min(360, (int)ceil(abs($to - $from) / 75)));
        $dx = ($to - $from) / $n;
        $path = [];
        for ($i = 0; $i < $n && $from !== $to; $i++) {
            $at = $from + $dx * $i;
            $s = self::state($u, $p, $at, $rate, $injection);
            if ($trace) {
                $path[] = $s;
            }
            $mid = self::state($u, $p + $s['dp'] * $dx / 2, $at + $dx / 2, $rate, $injection);
            $p += $mid['dp'] * $dx;
        }
        $end = self::state($u, $p, $to, $rate, $injection);
        if ($trace) {
            $path[] = $end;
        }
        return $end + compact('path');
    }

    private static function profile(array $u): array
    {
        $well = isset($u['md']);
        $length = $u['md'] ?? $u['length'];
        $out = $u['whp'] ?? $u['outlet'];
        $r = self::traverse($u, $u['rate'], 0, $length, $out, 0, true);
        $warnings = self::fluidWarnings($u);
        $pressures = $holdup = $rows = [];
        $axis = $well ? 'Measured depth (ft)' : 'Distance from inlet (ft)';
        $path = $well ? $r['path'] : array_reverse($r['path']);
        foreach ($path as $s) {
            $x = $well ? $s['at'] : $length - $s['at'];
            $pressures[] = [$x, $s['p']];
            $holdup[] = [$x, $s['holdup'] * 100];
            $rows[] = [$axis => $x, 'Pressure (psia)' => $s['p'], 'Temperature (°F)' => $s['temp'],
                'Velocity (ft/s)' => $s['v'] / self::FT, 'Liquid holdup (%)' => $s['holdup'] * 100,
                'Gradient (psi/ft)' => $s['dp'], 'Reynolds number' => $s['re']];
        }
        if (max(array_column($path, 'ek')) > 0.1) {
            $warnings[] = 'Acceleration is significant. Use a calibrated mechanistic model to check the profile.';
        }
        $metrics = [
            self::metric($well ? 'Flowing bottomhole' : 'Required inlet', $r['p'], 'psia'),
            self::metric('Pressure drop', $r['p'] - $out, 'psi'),
            self::metric('Mean gradient', ($r['p'] - $out) / $length, 'psi/ft'),
            self::metric('Peak velocity', max(array_column($path, 'v')) / self::FT, 'ft/s')
        ];
        $charts = [
            self::chart('Flowing pressure', $axis, 'Pressure (psia)', ['Pressure' => $pressures]),
            self::chart('Liquid holdup', $axis, 'Holdup (%)', ['Liquid' => $holdup])
        ];
        $sweep = [];
        for ($i = 1; $i <= 24; $i++) {
            $q = $u['rate'] * $i / 12;
            if ($q > 50000) {
                break;
            }
            try {
                $sweep[] = [$q, self::traverse($u, $q, 0, $length, $out)['p']];
            } catch (EngineeringRangeError $e) {
                $warnings[] = 'Rate sensitivity stops at the model boundary. ' . $e->getMessage();
                break;
            }
        }
        if (count($sweep) > 1) {
            $curve = self::chart($well ? 'Vertical lift performance' : 'Flowline performance',
                'Liquid rate (STB/d)', 'Pressure (psia)', [$well ? 'Bottomhole' : 'Inlet' => $sweep]);
            array_unshift($charts, $curve);
        }
        $method = 'Beggs–Brill with Colebrook friction. Steady flow, constant diameter, '
            . ($well ? 'uniform inclination and linear temperature profile.' : 'level flowline and uniform temperature.')
            . ' Calibrate pressure losses against a measured traverse before use.';
        return compact('metrics', 'charts', 'warnings', 'method', 'rows');
    }

    /** Inverse composite IPR. PI and rates are on a fixed-water-cut, total-liquid basis. */
    private static function inflow(array $u, float $q): float
    {
        $pStar = $u['water_cut'] === 100.0 ? 0 : min($u['pr'], self::bubble($u, $u['temp_f']));
        $qStar = $u['pi'] * ($u['pr'] - $pStar);
        if ($q <= $qStar || $pStar == 0) {
            return $u['pr'] - $q / $u['pi'];
        }
        $fraction = ($q - $qStar) / ($u['pi'] * $pStar / 1.8);
        if ($fraction > 1 + 1e-10) {
            throw new InvalidArgumentException('Target liquid rate exceeds the theoretical inflow capacity. Reduce the target or verify the inflow test.');
        }
        return max(0, $pStar * (sqrt(0.04 + 3.2 * (1 - $fraction)) - 0.2) / 1.6);
    }

    /**
     * Bracket roots of inflow pressure minus required lift pressure, in psi.
     * A flow-regime switch can change the sign without a physical intersection.
     * Check the final residual and leave the reported operating point null if
     * there is no accepted root within the sampled interval.
     */
    private static function nodal(array $u): array
    {
        $pb = self::bubble($u, $u['temp_f']);
        $pStar = $u['water_cut'] === 100.0 ? 0 : min($u['pr'], $pb);
        $aof = $u['pi'] * ($u['pr'] - $pStar + $pStar / 1.8);
        $warnings = self::fluidWarnings($u);
        $ipr = [[0, $u['pr']]];
        $vlp = $rows = $roots = [];
        $last = null;
        $outflow = static fn(float $q): float => self::traverse($u, $q, 0, $u['md'], $u['whp'])['p'];
        // Concentrate samples at low rates to include low-rate intersections on high PI wells.
        for ($i = 1; $i <= 64; $i++) {
            $q = $aof * ($i / 64) ** 2;
            $available = self::inflow($u, $q);
            try {
                $required = $outflow($q);
            } catch (EngineeringRangeError $e) {
                if (!$rows) {
                    throw $e;
                }
                $warnings[] = 'Curve stops at the last supported flow rate. ' . $e->getMessage();
                break;
            }
            $balance = $available - $required;
            $ipr[] = [$q, $available];
            $vlp[] = [$q, $required];
            $rows[] = ['Liquid (STB/d)' => $q, 'IPR (psia)' => $available, 'VLP (psia)' => $required,
                'Pressure margin (psi)' => $balance];

            if ($balance == 0) {
                $roots[] = [$q, $available];
            } elseif ($last !== null && $last * $balance < 0) {
                $lo = $previous;
                $hi = $q;
                for ($j = 0; $j < 28; $j++) {
                    $mid = ($lo + $hi) / 2;
                    $pin = self::inflow($u, $mid);
                    $diff = $pin - $outflow($mid);
                    if (abs($diff) < 0.001) {
                        break;
                    }
                    if ($diff * $last > 0) {
                        $lo = $mid;
                    } else {
                        $hi = $mid;
                    }
                }
                if (abs($diff) <= 0.05) {
                    $roots[] = [$mid, $pin];
                } else {
                    $warnings[] = 'A flow-regime change produced a pressure jump. That crossing is excluded.';
                }
            }
            $last = $balance;
            $previous = $q;
        }
        if (!$roots) {
            $warnings[] = 'No balanced positive rate was found over the calculated range. Check wellhead pressure, productivity, lift and equipment constraints.';
        } elseif (count($roots) > 1) {
            $warnings[] = 'Multiple intersections found. The highest rate is displayed. Check operating stability independently.';
        }
        [$rate, $pressure] = $roots ? end($roots) : [null, null];
        $metrics = [
            self::metric('Balanced liquid rate', $rate, 'STB/d'),
            self::metric('Flowing bottomhole', $pressure, 'psia'),
            self::metric('Balanced oil rate', $rate === null ? null : $rate * (1 - $u['water_cut'] / 100), 'STB/d'),
            self::metric('Theoretical open flow', $aof, 'STB/d')
        ];
        $curves = ['Inflow · IPR' => $ipr, 'Outflow · VLP' => $vlp];
        $charts = [self::chart('Bottomhole pressure balance', 'Liquid rate (STB/d)', 'Pressure (psia)', $curves)];
        $method = 'Composite linear and Vogel inflow using total liquid PI at constant water cut. Beggs–Brill tubing traverse with Colebrook friction. Intersections are steady-state estimates. Flow stability is untested.';
        return compact('metrics', 'charts', 'warnings', 'method', 'rows', 'roots');
    }

    private static function lift(array $u): array
    {
        $q = $u['rate'];
        $pwf = self::inflow($u, $q);
        if ($pwf < 14.7) {
            throw new InvalidArgumentException('The target implies a flowing pressure below standard pressure. Reduce the target.');
        }
        $warnings = self::fluidWarnings($u);
        $pressureRise = $head = $stages = $shaft = $gvf = $pIn = $pOut = null;
        try {
            $in = self::traverse($u, $q, $u['md'], $u['pump_md'], $pwf);
            $pIn = $in['p'];
            $pOut = self::traverse($u, $q, 0, $u['pump_md'], $u['whp'])['p'];
            $pressureRise = max(0, $pOut - $pIn);
            $gvf = $in['gvf'] * 100;
            $head = $pressureRise * self::PSI / ($in['rhoL'] * self::G * self::FT);
            $stages = ceil($head / $u['stage_head']);
            $shaft = $pressureRise * self::PSI * $in['qLiquid'] * self::BBL / 86400 / ($u['efficiency'] / 100) / 1000;
            if ($pressureRise == 0) {
                $warnings[] = 'The reservoir supplies the modeled pressure at this rate. Review natural flow before adding lift.';
            } elseif ($gvf > 0.01) {
                $warnings[] = 'Free gas at pump intake. Liquid-only stage and power estimates exclude gas interference, separation and compression.';
            }
        } catch (EngineeringRangeError $e) {
            $warnings[] = 'ESP duty unavailable at this setting depth. ' . $e->getMessage();
        }
        $rows = $required = $available = [];
        $best = $first = null;
        for ($i = 0; $i <= 30; $i++) {
            $gas = $u['injection'] * $i / 30;
            try {
                $valve = self::traverse($u, $q, 0, $u['injection_md'], $u['whp'], $gas)['p'];
                $bhp = self::traverse($u, $q, $u['injection_md'], $u['md'], $valve)['p'];
            } catch (EngineeringRangeError $e) {
                $warnings[] = 'Gas lift sweep ended at the model boundary. ' . $e->getMessage();
                break;
            }
            if ($best === null || $bhp < $best['bhp']) {
                $best = compact('gas', 'bhp', 'valve');
            }
            if ($first === null && $bhp <= $pwf) {
                $first = $gas;
            }
            $required[] = [$gas, $bhp];
            $available[] = [$gas, $pwf];
            $rows[] = ['Injection (Mscf/d)' => $gas, 'Tubing at valve (psia)' => $valve, 'Required BHP (psia)' => $bhp,
                'IPR at target (psia)' => $pwf, 'Pressure margin (psi)' => $pwf - $bhp];
        }
        if (!$rows) {
            throw new InvalidArgumentException('The baseline pressure profile is outside the calculation range. Verify rate, tubing size and wellhead pressure.');
        }
        if ($first === null) {
            $warnings[] = 'No tested gas injection rate closes the pressure deficit at the target rate.';
        }
        $metrics = [
            self::metric('ESP differential', $pressureRise, 'psi'),
            self::metric('Liquid head', $head, 'ft'),
            self::metric('Ideal ESP stages', $stages, 'stages'),
            self::metric('Liquid shaft power', $shaft, 'kW'),
            self::metric('Pump intake', $pIn, 'psia'),
            self::metric('Required discharge', $pOut, 'psia'),
            self::metric('Intake free gas', $gvf, '%'),
            self::metric('Available BHP', $pwf, 'psia'),
            self::metric('First sufficient gas rate', $first, 'Mscf/d'),
            self::metric('Gas at lowest BHP', $best['gas'], 'Mscf/d'),
            self::metric('Lowest required BHP', $best['bhp'], 'psia'),
            self::metric('Tubing at best gas rate and valve depth', $best['valve'], 'psia')
        ];
        $charts = [self::chart('Gas lift at target rate', 'Injection (Mscf/d)', 'Bottomhole pressure (psia)',
            ['Required' => $required, 'Available' => $available])];
        $method = 'Separate ESP and gas lift screens using composite Vogel inflow and Beggs–Brill flow. The gas sweep holds liquid rate fixed. Verify vendor curves, gas handling, power, annular pressure, unloading and valve limits before equipment selection.';
        return compact('metrics', 'charts', 'warnings', 'method', 'rows');
    }

    private static function volumetrics(array $u): array
    {
        $soi = 100 - $u['swi'] - $u['sgi'];
        if ($soi <= 0) {
            throw new InvalidArgumentException('Initial water and gas saturations must sum to less than 100% for an oil zone.');
        }
        $pv = $u['area'] * $u['net_pay'] * 43560 * self::FT ** 3 / self::BBL * $u['porosity'] / 100;
        $ooip = $pv * $soi / 100 / $u['boi'];
        $np = $u['np'];
        if ($np > $ooip) {
            throw new InvalidArgumentException('Cumulative oil exceeds original oil in place. Verify the reservoir boundary, units and produced volume.');
        }
        $warnings = [];
        $recoverable = $ooip * $u['rf'] / 100;
        if ($np > $recoverable) {
            $warnings[] = 'Production already exceeds the selected recovery scenario. Remaining recoverable oil is shown as zero. Review the recovery factor and reservoir boundary.';
        }
        $metrics = [
            self::metric('Original oil in place', $ooip, 'STB'),
            self::metric('Recoverable oil', $recoverable, 'STB'),
            self::metric('Remaining recoverable', max(0, $recoverable - $np), 'STB'),
            self::metric('Recovery to date', $np / $ooip * 100, '%'),
            self::metric('Pore volume', $pv, 'rb'),
            self::metric('Initial oil saturation', $soi, '%')
        ];
        $low = max(0, $u['rf'] - 15);
        $high = min(100, $u['rf'] + 15);
        $factors = [$u['rf']];
        for ($i = 0; $i <= 30; $i++) {
            $factors[] = $low + ($high - $low) * $i / 30;
        }
        sort($factors, SORT_NUMERIC);
        $rows = $total = $remaining = [];
        foreach (array_unique($factors, SORT_NUMERIC) as $rf) {
            $oil = $rf * $ooip / 100;
            $left = max(0, $oil - $np);
            $total[] = [$rf, $oil];
            $remaining[] = [$rf, $left];
            $rows[] = ['Recovery factor (%)' => $rf, 'Recoverable (STB)' => $oil, 'Produced (STB)' => $np, 'Remaining (STB)' => $left];
        }
        $charts = [self::chart('Sensitivity to recovery factor', 'Recovery factor (%)', 'Stock-tank oil (STB)',
            ['Recoverable' => $total, 'Remaining' => $remaining])];
        $method = 'Single-zone volumetrics with average net pay, effective porosity, initial saturations and initial oil FVF. Recovery factor is a scenario assumption. No reserves classification or economic assessment is implied.';
        return compact('metrics', 'charts', 'warnings', 'method', 'rows');
    }
}
final class EngineeringRangeError extends InvalidArgumentException {}
