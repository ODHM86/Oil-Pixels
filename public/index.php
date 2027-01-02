<?php
require __DIR__.'/../src/base.php';
secureHeaders();
if (!empty($_SERVER["PATH_INFO"])) {http_response_code(404);exit;}
try {
    if (!config()) {header('Location: install.php');exit;}
    $db=database(config());
    if (!installed()) {
        if (!getenv('DB_HOST')) {
            http_response_code(503);
            exit('No workspace found in the configured database. Check config/local.php against your original database settings or restore the file from backup.');
        }
        header('Location: install.php');exit;
    }
} catch(Throwable $e) {
    http_response_code(503);exit('Oil Pixels cannot connect to storage. Verify the database service and settings.');
}
?>
<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Oil Pixels</title>
<link rel="icon" href="assets/mark.svg?v=1.8.0"><link rel="stylesheet" href="assets/main.css?v=1.8.0">
<link rel="stylesheet" href="assets/workspace.css?v=1.8.0">
<link rel="stylesheet" href="assets/engineering.css?v=1.8.0">
<link rel="stylesheet" href="assets/importer.css?v=1.8.0">
<script defer src="assets/twin-es.js?v=1.8.0"></script>
<script defer src="assets/science-es.js?v=1.8.0"></script>
<script defer src="assets/logs-es.js?v=1.8.0"></script>
<script defer src="assets/opm-es.js?v=1.8.0"></script>
<script defer src="assets/es.js?v=1.8.0"></script>
<script defer src="assets/more-es.js?v=1.8.0"></script>
<script defer src="assets/language.js?v=1.8.0"></script>
<script defer src="assets/app.js?v=1.8.0"></script>
<script defer src="assets/sheets.js?v=1.8.0"></script>
<script defer src="assets/logs.js?v=1.8.0"></script>
<script defer src="assets/workspace.js?v=1.8.0"></script>
<script defer src="assets/engineering.js?v=1.8.0"></script>
<link rel="stylesheet" href="assets/modules.css?v=1.8.0">
<link rel="stylesheet" href="assets/assistant.css?v=1.8.0">
<script defer src="assets/modules.js?v=1.8.0"></script>
<script defer src="assets/assistant.js?v=1.8.0"></script>
<script defer src="assets/importer.js?v=1.8.0"></script>
<link rel="stylesheet" href="assets/platform.css?v=1.8.0">
<link rel="stylesheet" href="assets/twin.css?v=1.8.0">
<link rel="stylesheet" href="assets/network.css?v=1.8.0">
<link rel="stylesheet" href="assets/geomodel.css?v=1.8.0">
<script defer src="assets/ml.js?v=1.8.0"></script>
<script defer src="assets/platform.js?v=1.8.0"></script>
<script defer src="assets/pta-admin.js?v=1.8.0"></script>
<script defer src="assets/twin3d.js?v=1.8.0"></script>
<script defer src="assets/twin.js?v=1.8.0"></script>
<script defer src="assets/network.js?v=1.8.0"></script>
<script defer src="assets/geomodel.js?v=1.8.0"></script>
<link rel="stylesheet" href="assets/opm.css?v=1.8.0">
<link rel="stylesheet" href="assets/studies.css?v=1.8.0">
<script defer src="assets/opm.js?v=1.8.0"></script>
<script defer src="assets/course-base.js?v=1.8.0"></script>
<script defer src="assets/course-surface.js?v=1.8.0"></script>
<script defer src="assets/course-lift.js?v=1.8.0"></script>
<script defer src="assets/studies.js?v=1.8.0"></script>
<script defer src="assets/pta.js?v=1.8.0"></script>
<link rel="stylesheet" href="assets/auto-pta.css?v=1.8.0">
<script defer src="assets/pta-models.js?v=1.8.0"></script>
<script defer src="assets/pta-fit.js?v=1.8.0"></script>
<script defer src="assets/pta-charts.js?v=1.8.0"></script>
<script defer src="assets/field-library.js?v=1.8.0"></script>
<script defer src="assets/dashboard-builder.js?v=1.8.0"></script>
<script defer src="assets/pressure-library.js?v=1.8.0"></script>
<script defer src="assets/auto-pta.js?v=1.8.0"></script>
<script defer src="assets/pta-ui.js?v=1.8.0"></script>
<link rel="stylesheet" href="assets/enterprise.css?v=1.8.0">
<link rel="stylesheet" href="assets/economics.css?v=1.8.0">
<link rel="stylesheet" href="assets/hub.css?v=1.8.0">
<script defer src="assets/economics.js?v=1.8.0"></script>
<script defer src="assets/enterprise.js?v=1.8.0"></script>
<link rel="stylesheet" href="assets/queries.css?v=1.8.0">
<script defer src="assets/queries.js?v=1.8.0"></script>
<script defer src="assets/alerts.js?v=1.8.0"></script>
<script defer src="assets/hub.js?v=1.8.0"></script>
<script defer src="assets/exchange.js?v=1.8.0"></script>
<script defer src="assets/lab.js?v=1.8.0"></script>
</head><body data-guest="<?=in_array('sqlite',PDO::getAvailableDrivers(),true) && getenv('SF_GUEST')!=='0'?'1':'0'?>"><div id="root"></div><dialog id="panel"></dialog><div id="notice" role="status"></div>
<noscript>Enable JavaScript to use Oil Pixels or read the <a href="documentation.php">Documentation</a>.</noscript></body></html>
