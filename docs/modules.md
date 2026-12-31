# Modules and calculators in Oil Pixels 1.6.0

Select **Modules** in the current section. The dialog opens over your workspace and starts with calculators assigned to this section. **Show all sections** reveals the rest of the catalog. Section tags help people find a calculator. They do not restrict access to its results.

## Install Automated PTA

After [upgrading from 1.5.0](administration.md#upgrade-oil-pixels-150-to-160) or installing 1.6.0, the original installer can open **Administration → Automated PTA → Review bundled package**. Verify the checksum and model list, then choose **Install module → Open module**. Alternatively, select **Choose package** and review the unchanged [model package](../public/samples/automated-pta.opmodule.json). Its `oilpixels.pta/1` format requires the dedicated Administration panel. The formula editor below accepts calculator packages only.

The optional package adds **Engineering → Automated PTA** for workspace members. The core **Pressure transients** tool remains available independently. See [installation, permissions and removal](installation-pta.md) and [model assumptions](pta-models.md).

## Try a calculation

1. In **Production log**, open **Modules → Downloads → Daily production check → Try example**. Guests can use the examples without saving anything.
2. Keep oil at 400 STB/d, water at 100 STB/d and produced GOR at 900 scf/STB. Use measured production on the same time basis. Exclude recirculated lift gas.
3. Choose **Calculate**. Expect 360 Mscf/d of gas, 500 STB/d of total liquid and 20% water cut. Change **Display units** to Metric. Gas becomes approximately 10,194 Sm³/d and liquid becomes 79.494 m³/d. The ratio stays at 20%.
4. Edit an input and calculate again, or use **Reset**. Calculations use the entered values. They do not change the underlying well, history or controls.

| Download | Formula in field units | Default check and limits |
| --- | --- | --- |
| [Daily production check](../public/samples/production-check.opmodule.json) | `qg = qo * gor / 1000`, `ql = qo + qw`, `wc = 100 * qw / ql` | M means one thousand. GOR requires positive oil production. |
| [Test drawdown](../public/samples/well-drawdown.opmodule.json) | `dp = pr - pwf` and `pi = ql / max(dp, 0)` | For stabilized single-phase flow at one datum, 3400 and 2700 psia give a 700 psi drawdown. At 840 STB/d the productivity index is 1.2 STB/d/psi. Zero or negative drawdown stops the calculation. |
| [Reservoir pore volume](../public/samples/pore-volume.opmodule.json) | `pv = 7758.36735 * area * pay * phi / 100` | 640 acres, 45 ft net pay and 20% effective porosity give about 44.69 million reservoir barrels of pore space. The factor converts acre-feet to reservoir barrels. Saturation, fluid expansion and recovery are outside this estimate. |

## Install or update a package

The bundled examples are now at version 1.0.1. An installer can upgrade the original 1.0.0 examples through **Downloads** after reviewing each change. Existing user-authored packages retain their source and checksum.

The original installation administrator can add, update, export and remove calculators for the entire installation. Use **Downloads → Install** on a sample or **Install or update** to select a UTF-8 `.opmodule.json` file up to 24 KiB. You can still import earlier `.sfmodule.json` packages using the original `stratafield.formula/1` format. Application upgrade ZIPs use the separate [Administration](administration.md) workflow.

1. Obtain the original package from its publisher. If the publisher provides a SHA-256 checksum through a trusted channel, enter it before selecting **Review package**. A mismatch stops the process. A matching checksum verifies the file against that value. Identity and license checks remain with you and the publisher.
2. Check the ID, version, inputs, defaults, formulas and results. Change display units to cross-check the test case. Select **Install module** and confirm. Open **My modules → Run** to check a second case before using the calculator.
3. For a replacement, first **Export** the installed package to keep a copy. Select **Update** on that calculator, supply the same ID and a higher three-part version, then review and **Save update**. If another administrator session changed the package since preview, reopen the list and review again.
4. **Remove** deletes that calculator from every section after confirmation. To recover a previous implementation, review it under a higher version or remove the current version and reinstall the saved file. The activity log stores IDs, versions and hashes. Keep your own copies of prior scripts.

## Own modules development

1. Open **Modules → Own modules development** as the original installer. The editable production template initially targets the current section. Change the ID, title, author, description, inputs and output formulas. For example, change the oil default to 250 STB/d. With 100 STB/d water and 900 scf/STB the expected values are 225 Mscf/d, 350 STB/d and about 28.57% water cut.
2. Select **Test and review**. Check the default results. Choose **Back to editor** to revise the script, **Export package** for a local copy, or **Install module** to make it available. Drafts stay in this dialog until saved or exported. **Undo to last saved script** restores the original file or template.
3. To revise an installed script, select **My modules → Edit script**. The editor increments the patch version as a starting point. To build a separate calculator, choose a different ID.

### Package rules

Use the exact object structure in the examples. Only JSON data and bounded arithmetic expressions are supported. An expression can use declared inputs and earlier outputs. It cannot call PHP or JavaScript, open files, contact a service, read other data or issue commands.

- Set `format` to `oilpixels.formula/1`. Use a 3–64 character `id` beginning with a lowercase letter. Subsequent characters may include lowercase letters, digits and hyphens. Use `version` such as `1.0.0` with up to six digits per part and no leading zeros. Include `name`, `author` and `description`.
- Set `sections` to a nonempty list of section IDs. Use `["*"]` to show a calculator everywhere. Expand **Formula language and units** in the editor for all supported section IDs and units.
- Define 1–16 inputs. Each requires `key`, `label`, `unit`, `default`, `min` and `max`. Enter numeric limits and defaults as numbers between −10¹⁵ and 10¹⁵. Keep each default inside its limits.
- Define 1–12 outputs. Each requires `key`, `label`, `unit` and `formula`. Variable keys begin with a lowercase letter and contain up to 32 lowercase letters, digits or underscores. Use unique names. Function names, `constructor` and `prototype` are reserved.
- A formula can use decimal or scientific notation, parentheses, `+`, `-`, `*`, `/` and `^`. Powers associate to the right. Functions include `sqrt(x)`, `ln(x)`, `log10(x)`, `exp(x)`, `abs(x)`, `min(x,y)` and `max(x,y)`. Each expression allows 100 tokens and 400 bytes. Division by zero and nonfinite results stop calculation.
- Scripts always use the unit IDs in the package. The dialog converts inputs and outputs between field and metric display. Use `psi` for a differential and `psia` for absolute pressure. Enter percentages as 20 for 20%. The interpreter validates unit IDs and numeric limits. Authors must verify dimensional consistency, ranges, assumptions and engineering validity independently.

## Publisher catalog for a deployment

An operator can set the PHP process environment variable `OILPIXELS_MODULE_CATALOG` to a JSON list of up to 50 entries. Each requires a `name`, an HTTPS `url` without embedded credentials, and a lowercase 64-character hexadecimal `sha256` for the exact downloaded file. The example below is a placeholder. Replace both the address and checksum with values from a trusted publisher.

```json
[
  {
    "name": "Example calculator",
    "url": "https://example.org/catalog/calculator",
    "sha256": "0000000000000000000000000000000000000000000000000000000000000000"
  }
]
```

The installer sees **Downloads → Purchased modules → Visit publisher**. The publisher handles payment, licensing and download. Return to **Check downloaded file** for a package review with the configured checksum. The application server never fetches the external URL. Without a configured catalog, use **Open a purchased file** for an independently obtained package. Only compatible formula packages work here.

## Code and verification

`src/Modules.php` validates the manifest, evaluates arithmetic, checks permissions and handles the `modules` API. The `sf_modules` table holds up to 100 installed formula packages with their latest version, source, editor and timestamp. The reserved `@automated-pta` entry is separate from that limit. [PtaAddon.php](../src/PtaAddon.php) verifies the approved model package and handles its activation and removal. Include it in database backups. The browser dialog in `public/assets/modules.js` shares the unit conversions in `public/assets/engineering.js`. It receives input definitions for installed modules. Only the installer can retrieve the complete installed package through the API.

Run `node tests/modules.js` for the dialog and unit checks. Run `php tests/modules.php` with the application's PHP dependencies for formula and package tests. With `pdo_sqlite` the latter also exercises install, export, update, execution, removal and audit records in memory.

## App Store and manifest version 2

Use **App Store** to search or filter the catalog, inspect required inputs and outputs, stage a selection and export a list. The three formula examples support the installer review path. Built-in tools open their existing workspace. A worker or CLI listing describes a separate deployment. A selection grants no account permissions or purchase rights.

A formula package may add all four properties below to its existing version 1 keys. Keep `format`, field identifiers, input limits and formula definitions. The server validates the engine, units, tolerance in (0,1] and one to twelve domain names. The tolerance describes the publisher's numerical target. Test it against reference results separately. The runtime evaluates the same restricted arithmetic language for both versions.

```json
{
  "schema_version": "2.0.0",
  "domains": ["surveillance"],
  "unit_systems": ["FIELD", "METRIC"],
  "determinism": {"engine": "oilpixels.formula/1", "tolerance": 0.000001}
}
```
