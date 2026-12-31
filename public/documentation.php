<?php
declare(strict_types=1);
require_once __DIR__.'/../src/base.php';
require_once __DIR__.'/../src/version.php';
secureHeaders();
if (!empty($_SERVER['PATH_INFO'])) {http_response_code(404); exit;}

// This public catalogue also works before sign-in. Serve only the release's named
// manuals, independent of the database, customer files and request parameters.
$manuals=[
    ['Product-Overview','Product overview',
     'Follow a field team from daily production reports to engineering decisions. Use the slides for a prototype demonstration.','pptx'],
    ['Workflow-Tutorials','Workflow tutorials',
     'Practice on Cedar Ridge. Import production and well logs, review plots, run a calculation and explore the modeling tools.','pptx'],
    ['Engineering-Reference','Engineering reference',
     'Check equations, units and model assumptions. Work through field examples and trace the methods to their sources.','docx'],
];
$formats=['pdf'=>'Open PDF','pptx'=>'PowerPoint','docx'=>'Word'];
$directory='documentation/'.rawurlencode(OILPIXELS_VERSION).'/';
$version=htmlspecialchars(OILPIXELS_VERSION,ENT_QUOTES,'UTF-8');
$available=[];
$missing=false;
foreach ($manuals as [$name, , , $editable]) {
    foreach (['pdf',$editable] as $format) {
        $path=$directory.$name.'.'.$format;
        $local=__DIR__.'/'.$path;
        if (is_file($local) && is_readable($local) && filesize($local)>0) {
            $available[$name][$format]=$path;
        } else {
            // A runtime-only upgrade may precede installation of the documentation ZIP.
            $missing=true;
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Documentation · Oil Pixels <?=$version?></title>
  <link rel="icon" href="assets/mark.svg?v=1.6.0">
  <link rel="stylesheet" href="assets/main.css?v=<?=$version?>">
<script defer src="assets/es.js?v=1.6.0"></script>
<script defer src="assets/more-es.js?v=1.6.0"></script>
<script defer src="assets/language.js?v=1.6.0"></script>
</head>
<body class="docs">
  <div class="docs-hero">
    <div class="docs-width">
      <div class="line between wrap">
        <div class="brand"><img src="assets/oil-pixels-dark.svg?v=1.6.0" width="206" height="34" alt="Oil Pixels"></div>
        <div data-language-slot></div><a href="./">Open workspace <span aria-hidden="true">→</span></a>
      </div>
      <div class="docs-release">Version <?=$version?></div>
      <h1>Documentation</h1>
      <p>Read a PDF online or download an editable copy.</p>
    </div>
  </div>
  <main class="docs-width">
    <?php if ($missing): ?>
    <div class="warning" role="status">
      <strong>Some documentation files are missing.</strong>
      Ask the site administrator to extract <code>Oil-Pixels-<?=$version?>-documentation.zip</code>
      into the application root containing <code>public/</code> and <code>src/</code>, then reload this page.
    </div>
    <?php endif; ?>
    <div class="docs-list">
      <?php foreach ($manuals as $index=>[$name,$title,$summary,$editable]): ?>
      <section class="docs-item" aria-labelledby="doc-<?=$index?>">
        <span class="docs-number" aria-hidden="true"><?=sprintf('%02d',$index+1)?></span>
        <div>
          <h2 id="doc-<?=$index?>"><?=$title?></h2>
          <p><?=$summary?></p>
        </div>
        <div class="docs-files">
          <?php if (empty($available[$name])): ?>
          <span>Files unavailable</span>
          <?php else: ?>
          <?php foreach ($available[$name] as $format=>$path): ?>
          <?php if ($format==='pdf'): ?>
          <a class="button primary" href="<?=$path?>" aria-label="Open PDF for <?=$title?>"><?=$formats[$format]?></a>
          <?php else: ?>
          <a class="button" href="<?=$path?>" download aria-label="Download <?=$title?> in <?=$formats[$format]?>">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>
            <?=$formats[$format]?>
          </a>
          <?php endif; ?>
          <?php endforeach; ?>
          <?php endif; ?>
        </div>
      </section>
      <?php endforeach; ?>
    </div>
    <p class="docs-note">Cedar Ridge uses synthetic data. Check model inputs and results against field measurements before making operational decisions.</p>
  </main>
</body>
</html>
