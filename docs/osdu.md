# Export daily production for an OSDU tenant

The command-line exporter writes a local JSON array of [OSDU Storage records](https://osdu.pages.opengroup.org/platform/system/storage/#record-structure). Each entry represents one well on one reporting date. The receiving team needs to agree on a **custom** data schema, identifiers, access groups, legal tags and units. This tool has no OSDU credentials, remote upload, schema registration, ingestion or synchronization functions.

## Prepare the tenant mapping

Run from the Oil Pixels installation directory with the same PHP database drivers and configuration used by the installed application. Use an authorized database operator account. The command reads the installation directly, outside browser roles. Store the mapping and output in a private local directory outside the public web root.

```sh
umask 077
mkdir -p "$HOME/oilpixels-handoff"
php tools/osdu.php template > "$HOME/oilpixels-handoff/mapping.json"
```

Replace every sample value with tenant-approved values. Do this before generating the schema or exporting records. The example identifiers and access groups are fictional.

| Mapping key | What the exporter expects |
| --- | --- |
| `mappingVersion` | Integer `2` for nullable daily gas. Legacy `1` requires a number for gas. This setting is independent of the tenant's schema version. |
| `partition` | Target data partition. Use the same prefix in field and well references. |
| `kind` | Registered four-part kind with a numeric version, such as `example:wks:DailyProduction:2.0.0`. Confirm the authority, dataset, record type and version with the tenant. |
| `field.id` | Positive integer from `sf_fields.id`. One field per export. |
| `field.reference` | Full tenant record ID for that field, for example `example:master-data--Field:F001`. |
| `wells` | Object keyed by local `sf_wells.id`. Each value is a unique full tenant well ID, for example `{"17":"example:master-data--Well:W017"}`. Include every well reporting within the requested field and dates. |
| `acl.owners` and `acl.viewers` | Nonempty arrays of approved entitlement groups beginning with `data.` and containing the group domain. |
| `legal.legaltags` | Nonempty array of the approved legal tag names. |
| `legal.otherRelevantDataCountries` | Array with at least two uppercase two-letter country codes covering origin and storage. Confirm the correct entries with the tenant. |
| `units` | `field` preserves stored units. `metric` converts all five measures as described below. |
| `rename` | Optional object mapping source property names to unique tenant property names. For example, `{"OilVolume":"ReportedOil"}` also renames the associated key in `Units`. |

An authorized operator can reconcile local keys with a read-only query before preparing the mapping.

```sql
SELECT f.id AS field_id, f.name AS field_name, w.id AS well_id, w.name AS well_name
FROM sf_fields f JOIN sf_wells w ON w.field_id=f.id
ORDER BY f.id, w.id;
```

Use the tenant's verified crosswalk. Names alone may be ambiguous. The command checks formatting, completeness and duplicate destination well IDs. It cannot resolve references, confirm legal eligibility or verify membership in tenant groups.

## Upgrade an existing daily production handoff

Oil Pixels 1.5.0 allows an unknown daily gas volume. Before upgrading, back up the files and database, pause other instances and allow space for a production table copy. Apply the software update, restart the PHP workers and sign in as the original installer to run the database upgrade. On MySQL and MariaDB the database account needs permission to alter `sf_production.gas` to nullable `DECIMAL(14,3)`. On portable SQLite the installer rebuilds the stock table transactionally with a nullable `REAL` column. The upgrade preserves row IDs, reporting dates, revisions, timestamps and recorded volumes, including all zeros. Review custom table dependencies with your database administrator before upgrading.

Legacy mappings retain their original numeric `GasVolume` schema and record identifiers. If an interval contains unknown gas, the version 1 exporter stops and removes its incomplete file. To accept those reports, generate a version 2 template, copy the approved field and well mappings, units, names, groups and legal settings, and have the tenant approve a revised kind. Generate the revised schema and verify it before transferring any data. Keep the same partition, record type and well references to preserve record IDs. The software upgrade does not change a tenant's schema.

## Generate the data schema and export

```sh
handoff="$HOME/oilpixels-handoff"
php tools/osdu.php schema "$handoff/mapping.json" > "$handoff/data-schema.json"
php tools/osdu.php export "$handoff/mapping.json" "$handoff/march.json" 2026-03-01 2026-03-31
```

The schema command emits a JSON Schema Draft 7 definition of the record's **data object only**. The receiving team adapts this definition to its [Schema Service registration](https://osdu.pages.opengroup.org/platform/system/storage/#schema-structure), including any required metadata, indexing, reference format and unit declarations. Changes to unit choices or property names alter the schema. Agree on a new kind version before switching conventions.

Export includes both dates. It emits each existing report in well and date order, including recorded zero production. It leaves unreported days absent. The exporter rejects existing output files, unmapped reporting wells, empty results and invalid date ranges. A handled error removes the incomplete file. Transfer only after a successful exit and a count check.

## Interpret each record

Top-level `id` uses the partition and record type from the mapping. Its UUIDv5 is derived from the mapped tenant well ID and calendar date. A correction to that well and date keeps the same identifier. A remapped well or changed record type changes identity. Agree on correction and duplicate handling before submitting a second export.

The `kind`, `acl` and `legal` blocks come from the mapping. Each `data` object carries mapped field and well references, names, source IDs as strings, source report version, application version, mapping version, date, measures and a `Units` object. Report dates remain calendar dates. The exporter assigns no time zone or midnight timestamp. It excludes free-text notes and user information.

| Daily measure | Field | Metric | Conversion from field |
| --- | --- | --- | --- |
| Oil volume | STB | m³ | × 0.158987294928 |
| Gas volume | Mscf | Sm³ | × 28.316846592 |
| Water volume | bbl | m³ | × 0.158987294928 |
| Producing hours | h | h | unchanged |
| Absolute wellhead pressure | psia | bara | × 0.06894757293168 |

Volumes represent daily quantities without adjustment for producing hours. An absent pressure remains null. Standard gas conversions assume identical reference conditions. Verify the reporting basis and destination pressure convention before ingestion.

In mapping version 2, `GasVolume` is a required key with a nonnegative number or JSON `null` in either unit system. A new report with blank gas and blank GOR stores null. A correction with both blank preserves the previous gas volume. Zero is an explicit measurement. With positive oil and no direct gas value, the importer derives Mscf as GOR (scf/STB) × oil (STB) ÷ 1,000. The export reports the resulting volume. It does not carry a separate GOR or a measured-versus-derived flag.

For example, two wells report 100 and 80 STB on the same day. One reports 50 Mscf and the other has no gas value. The oil total is 180 STB and the gas total is unknown. The export contains separate gas entries of `50` and `null`. If the second well is corrected to 0 Mscf, the gas total becomes 50 Mscf and the revised record keeps its ID. Apply this completeness check to all reported rows before summing across wells or dates. Entirely unreported days remain absent.

## Validate the handoff

1. Confirm the field, well references, reporting period, kind, groups, legal tags and unit choices with the destination team.
2. Validate each record's `data` object against the generated schema. Reconcile counts and volume totals per well and day. For example, 400 STB and 100 STB on consecutive days total 500 STB. A 360 Mscf report represents 360,000 scf.
3. Have the receiving team validate a small sample in an approved test partition through its normal ingestion workflow. Confirm the resulting references and searchable values. Apply the tenant's batch limits, governance and transport controls before handling the full file.

Run `php tests/osdu.php` with PDO SQLite to check both mapping versions, failure cleanup, stable IDs and gas nulls in synthetic records. Run `php tests/gas.php` to check the portable database upgrade, rollback, import, correction and undo. Both tests run in memory. Neither contacts or certifies a live tenant.

## Automated PTA cases

The Oil Pixels 1.6.0 extension stores local field projects of kind `auto_pta` using `oilpixels.test/1`. The field ID and optional well ID refer to this installation. A well value of zero means unassigned. Revisions use the stored project ID and expected version. Sample pairs contain elapsed hours and absolute pressure in psia. Rate steps use hours and total STB/d with positive withdrawal. A single-rate test uses a magnitude and test direction instead. Missing pressure values must be resolved before analysis. A reported zero rate is a real shut-in.

The comparison JSON includes the selected case, rate and pressure inputs, solver settings, package digest, ranking, numerical series, UTC export time and run ID. Export time is distinct from the gauge time origin. A tenant handoff still needs that origin and datum, stable tenant wellbore and test references, a versioned kind, unit references, source and revision identifiers, access groups and legal tags. The daily production exporter never turns these transient samples into daily production. No tenant mapping or ingestion has been verified for PTA.

Run `node tests/pta-fit.js` for rate and timing conventions and `node tests/pta-addon.cjs` for cross-field rejection, access checks, revision conflicts and case recovery.
