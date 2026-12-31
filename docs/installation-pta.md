# Install Automated PTA

Automated PTA 1.0.0 adds a model library to Oil Pixels 1.6.0. The core **Engineering → Pressure transients** screen remains available with or without this module. Installation applies to the whole workspace. A team member who wants to analyze a test can use an installed module without knowing the installer password.

## Install or update the application first

For a new site, install the full Oil Pixels application and sign in as the original installer. On a 1.5.0 site, back up the application, private configuration and database, then follow the [application upgrade procedure](administration.md). Use the signed application update under **Administration → Package upgrade**. Containers use a [replacement image](deployment.md). Confirm application version 1.6.0. This change retains the 1.5.0 database schema.

## Add the module

1. Open **Administration → Automated PTA** as the original installation administrator. The controls are separate from the formula editor and application upgrade.
2. Select **Review bundled package**. To use a downloaded file, choose **Choose package** and select [automated-pta.opmodule.json](../public/samples/automated-pta.opmodule.json). The installer also offers **Download package**. In **App Store**, search for `automated-pta`, open **Manifest** and select **JSON** for the same file. A study bundle contains metadata for multiple tools and is unsuitable for this file picker.
3. Review the package version, checksum and expandable list of 38 pressure models. Both sources have the same SHA-256 for this release.

   ```text
   1f540b9473c86b224664cbf604792a723439b5c07f9ec5a596ffd8078c87cceb
   ```

4. Select **Install module**, then **Open module**. Team members can refresh an existing tab and select **Engineering → Automated PTA**. Confirm the model list is present. The [model guide](pta-models.md) describes the basis and limitations of the available responses.
5. Review **Administration → Activity log** for the installation entry. The installer can repeat the action on a different workspace using its own administrator account.

### Roles

| Account | Install or remove | Analyze and read saved tests | Save or revise a test |
| --- | --- | --- | --- |
| Original installer with active admin rights | Yes | Yes | Yes |
| Other admin or engineer | No | Yes | Yes |
| Viewer | No | Yes | No |
| Guest | No | No | No |

Guest sessions use an isolated demonstration database. The core pressure-transient examples remain available there. A local analysis that was already open when the module was removed can still have gauge data in memory. Close or reload that tab when a session ends.

## Remove or recover

Select **Administration → Automated PTA → Remove module → Confirm removal**. This operation removes the workspace activation. It retains core features, earlier audit entries and saved studies. Access to saved Automated PTA studies is suspended until a compatible module is installed again. A module removal cannot revoke copies previously downloaded by users.

If a file is rejected, choose the original package for this release or select **Review bundled package**. Editing, reformatting, changing line endings or resaving JSON changes the approved bytes. In the event of an incompatible stored package, an installer can remove that entry, review the matching package and reinstall. A stale confirmation requires reopening Administration. If the entire application needs to be reverted, restore the matching file and database backups together.

## Installation contract and data handling

- The signed application release supplies the compiled-in model implementations and their interface. The declarative `oilpixels.pta/1` package selects the approved model IDs. The server pins the exact approved UTF-8 file by SHA-256. This check depends on the installed application code. It does not authenticate arbitrary third-party files.
- The `ptaAddon` API supports `status`, `preview`, `install` and `remove`. Requests use the existing session and CSRF checks. Preview and both mutations require the original installer. Preview accepts either `bundled: true` or a literal `source` string up to 24 KiB. Installation checks the source again with `confirm: true` and the reviewed digest. Removal requires confirmation plus the exact stored version and digest.
- The installer writes the approved package to the reserved `@automated-pta` slot in `sf_modules`. The shared installation lock serializes changes. Installation and removal each update the audit trail in the same transaction. The slot is outside the formula editor’s ID grammar and package count. The module installer accepts no executable code, remote URLs or filesystem paths. No additional writable application directory is required.
- Saved studies are field-scoped `auto_pta` projects in `sf_projects`. The `oilpixels.test/1` input record uses absolute bottomhole pressure in psia, elapsed time in hours, rates in STB/d, length in ft, permeability in md, viscosity in cP, porosity as a fraction, compressibility in 1/psi and volume factor in RB/STB. Distinguish pressure changes in psi from absolute pressure. A signed rate history identifies rate changes at interval starts. The optimizer’s relative-improvement threshold of 10⁻⁹ describes a stopping rule. It is independent of physical accuracy and data quality.
- The server checks workspace activation, writer rights, field and optional well reference, model, mode, unit basis and basic sample structure. A well ID of zero indicates an unassigned well. Store the gauge reference, original source, test start and time zone alongside the exported interpretation. These studies have no registered OSDU tenant kind. The [daily production exporter](osdu.md) does not upload tests or bind them to tenant records. A future handoff needs governed field and wellbore IDs, pressure datum, timestamps, source revision, model and unit metadata, valid access groups and legal tags. No tenant acceptance is claimed.

## Verification

Run `php tests/pta-addon.php` for the package integrity, version and in-memory catalog checks. With Playwright Chromium, PHP and PDO SQLite, run `node tests/pta-addon.cjs`. This test starts a temporary loopback site, verifies the bundled and downloaded package paths, checks rights and invalid files, saves and revises synthetic tests, checks field isolation and confirms restoration after removal and reinstallation. It also checks the Spanish mobile layout and the App Store download against the original bytes.
