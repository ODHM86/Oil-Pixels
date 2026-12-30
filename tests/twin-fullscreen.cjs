'use strict';

// Run with Playwright Chromium and WebGL. No credentials, database or network.
// Check CSS and actual GPU dimensions, including the reduced-motion path.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const asset = (name) => path.resolve(__dirname, '../public/assets', name);
(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const [width, height] of [[1654,1035], [1366,768], [1024,768], [768,1024], [390,844], [320,568], [844,390], [667,375]]) {
      const page = await browser.newPage({
        viewport: { width, height }, reducedMotion: 'reduce', deviceScaleFactor: width < 1000 ? 2 : 1,
      });
      page.setDefaultTimeout(6000);
      await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><section class="card twStage"><div class="twOverview"><div id="twEquipment"><svg viewBox="0 0 800 370"></svg></div><div class="twReadings"><div><small>Simulator · Production</small><h2>Example</h2><p>Phase flow indicated</p></div><div>' +
        '<button><span>Liquid rate</span><strong>1,700 STB/d</strong></button>'.repeat(7) +
        '</div></div></div><div id="twTime"><button id="twPlay">Replay</button><input type="range"><button>Latest</button></div></section>');
      for (const file of ['main.css', 'twin.css']) await page.addStyleTag({ path: asset(file) });
      await page.addScriptTag({ path: asset('twin3d.js') });
      await page.evaluate(() => { TwinOffshore.mount(document.querySelector('#twEquipment'), 'production'); });
      async function dimensions(full) {
        await page.waitForFunction((full) => {
          const canvas = document.querySelector('canvas');
          if (!canvas || !!document.fullscreenElement !== full || !canvas.clientHeight) return false;
          const ratio = Math.min(1.5, devicePixelRatio);
          const gl = canvas.getContext('webgl');
          return gl.drawingBufferWidth === Math.round(canvas.clientWidth * ratio)
            && gl.drawingBufferHeight === Math.round(canvas.clientHeight * ratio);
        }, full);
        return page.evaluate(() => {
          const rect = (s) => document.querySelector(s).getBoundingClientRect();
          const canvas = rect('canvas'), bounds = rect('.twCanvasWrap');
          return {
            w: canvas.width, h: canvas.height, pane: bounds.height,
            fills: Math.abs(canvas.width - bounds.width) < 1 && Math.abs(canvas.height - bounds.height) < 1,
            timeline: rect('#twTime').bottom,
          };
        });
      }
      const normal = await dimensions(false);
      assert.ok(normal.fills);
      await page.click('[data-view=full]');
      const full = await dimensions(true);
      assert.ok(full.fills, JSON.stringify(full));
      if (height > 700) assert.ok(full.h > normal.h, JSON.stringify({ normal, full }));
      assert.ok(full.timeline <= height + 1, JSON.stringify(full));
      await page.click('[data-view=cut]');
      assert.ok(await page.locator('#twEquipment svg').isVisible());
      await page.click('[data-view=home]');
      assert.deepEqual(await dimensions(true), full);
      await page.click('[data-view=full]');
      assert.deepEqual(await dimensions(false), normal);
      await page.close();
      console.log(width, height, normal.h, '→', full.h, '→', normal.h);
    }
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
