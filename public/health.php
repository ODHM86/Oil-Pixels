<?php
require __DIR__.'/../src/base.php';
secureHeaders();
if(isset($_GET['ready'])) {
    try { $db=database(config()??[]); if(!installed()) throw new RuntimeException(); }
    catch(Throwable $e) {reply(['ready'=>false],503);}
}
reply(['ok'=>true]);
