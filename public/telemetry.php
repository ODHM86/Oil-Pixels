<?php
declare(strict_types=1);
require __DIR__.'/../src/base.php';
require __DIR__.'/../src/Telemetry.php';

secureHeaders();
protect(function() {
    global $db;
    if (($field=telemetryField())===null) fail('Telemetry disabled.',404);
    if ($_SERVER['REQUEST_METHOD']!=='POST' || !empty($_SERVER['PATH_INFO'])) fail('POST required.',405);
    if (!httpsOn() && !in_array($_SERVER['REMOTE_ADDR']??'',['127.0.0.1','::1'],true))
        fail('HTTPS required.',403);
    // This route accepts a gateway credential only. Browser sessions never grant ingress.
    if (isset($_SERVER['HTTP_ORIGIN']) || !hash_equals((string)getenv('TELEMETRY_TOKEN'),$_SERVER['HTTP_X_OILPIXELS_TELEMETRY']??$_SERVER['HTTP_X_STRATAFIELD_TELEMETRY']??''))
        fail('Invalid gateway credentials.',401);
    if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json')
        fail('Expected application/json.',415);
    $body=file_get_contents('php://input',false,null,0,4097);
    if ($body===false || strlen($body)>4096) fail('Use one sample, maximum 4096 bytes.',413);
    $data=json_decode($body,true,8);
    if (!is_array($data)) fail('Invalid JSON.',400);
    $sample=telemetrySample($data,time());
    $db=database(config()??[]);
    storeTelemetry($sample,$field);
    reply(['ok'=>true],201);
});
