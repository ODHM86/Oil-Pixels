# Oil Pixels App Store

Open [the standalone catalog](oil-pixels-app-store-v3.html) directly in a current browser. It works offline with JavaScript enabled. Add `?lang=es` or `?lang=en` to choose a language, or use the language switch. The initial language otherwise follows the browser.

To host it, publish **only** `oil-pixels-app-store-v3.html` as a static HTML file at the web root. The **Open Oil Pixels** link points to `/OilPixels/public/` on the same host. The rest of the page uses no server, account, remote scripts, fonts, analytics or other network services.

## Refresh a release

Use Node.js 20 or later from the repository root. The generator uses built-in modules only.

~~~sh
node portal/build-store.mjs
node portal/build-store.mjs --check
~~~

The first command rebuilds the file. The second fails if the stored page differs. Both print a SHA-256 checksum. The inputs are the catalog in `public/assets/hub.js`, the version in `src/version.php`, the official SVG files in `public/assets/`, and the original `.opmodule.json` files in `public/samples/`. When adding entries, update the translated descriptions in `store.template.html`. Keep the catalog field order, license mapping and bundle serializer aligned with `openStore()`.

## Downloads and activation

- Each **Package** download preserves the original bytes, units and limits. The build checks Automated PTA against the approved SHA-256 in `src/PtaAddon.php`. Never reformat the package before installation.
- The original installer can activate Automated PTA through **Administration → Automated PTA → Choose package**. Check the reviewed digest, then choose **Install module**. Formula packages use **Modules → Install or update**. The catalog cannot change any installation.
- Built-in modules, command-line connectors and workers offer descriptive JSON manifests. Connectors and workers depend on workspace configuration. A **Pro prototype** label describes a proposed tier.
- **Export bundle** writes the selected manifests and study packages as JSON. The bundle contains no field records, credentials or execution permissions. For installation, use the individual package download. The OSDU entry describes a connector for a custom manifest. This page does not submit records or validate any tenant schema.

## Release checks

Run `node tests/portal.cjs` from the repository root with Playwright Chromium installed to reproduce the offline UI checks.

Open the generated file offline. Compare the module total with `opCatalog`, switch languages, search without accents and change both filters. Select modules across filters, inspect the bundle, and clear the selection. Verify package bytes with `cmp` or SHA-256 against the matching sample. Check narrow screens, long manifest lines and keyboard dismissal of the dialog. Test the workspace link separately on the configured host.
