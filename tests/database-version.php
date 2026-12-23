<?php
declare(strict_types=1);
require __DIR__.'/../src/setup.php';

// Check version parsing without connecting to an external database.
$cases = [
    ['5.7.8', '', 'MySQL 5.7.8', false, false],
    ['5.7.24-log', '', 'MySQL 5.7.24', false, false],
    ['5.7.44-48', '', 'MySQL 5.7.44-48', false, false],
    ['5.7.44-48', 'Percona Server (GPL), Release 48', 'Percona Server for MySQL 5.7.44-48', false, false],
    ['8.0.15', '', 'MySQL 8.0.15', false, false],
    ['8.0.16', '', 'MySQL 8.0.16', false, true],
    ['8.0.18', '', 'MySQL 8.0.18', false, true],
    ['8.0.19-log', '', 'MySQL 8.0.19', true, true],
    ['8.4.0', 'MySQL Community', 'MySQL 8.4.0', true, true],
    ['5.5.5-10.4.32-MariaDB', '', 'MariaDB 10.4.32', false, true],
    ['10.2.7-MariaDB', '', 'MariaDB 10.2.7', false, true],
    ['10.11.9', 'MariaDB Server', 'MariaDB 10.11.9', false, true],
    ['11.4.5-MariaDB', '', 'MariaDB 11.4.5', false, true],
];
foreach ($cases as [$version, $hint, $label, $alias, $enforcesChecks]) {
    $info = parseDatabaseVersion($version, $hint);
    if ($info !== ['label'=>$label, 'rowAlias'=>$alias, 'enforcesChecks'=>$enforcesChecks]) {
        throw new RuntimeException("Unexpected database profile for $version");
    }
    $sql = paperUpdateClause($info['rowAlias']);
    if (str_contains($sql, ' AS incoming') !== $alias ||
        str_contains($sql, 'title=VALUES(title)') === $alias ||
        !str_contains($sql, ' ON DUPLICATE KEY UPDATE ')) {
        throw new RuntimeException("Unexpected bibliography SQL for $version");
    }
}
$invalid = ['5.6.51', '5.7.7', '5.5.5-10.1.48-MariaDB', '10.2.6-MariaDB', 'unknown'];
foreach ($invalid as $version) {
    try {
        parseDatabaseVersion($version);
    } catch (InvalidArgumentException $error) {
        continue;
    }
    throw new RuntimeException("Incorrectly allowed $version");
}
echo (count($cases)+count($invalid))." database version tests passed.\n";
