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
| `mappingVersion` | Integer `1` for the Oil Pixels mapping format. Independent of the tenant schema version. |
| `partition` | Target data partition. Use the same prefix in field and well references. |
| `kind` | Registered four-part kind with a numeric version, such as `example:wks:DailyProduction:1.0.0`. Confirm the authority, dataset and record type with the tenant. |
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

## Validate the handoff

1. Confirm the field, well references, reporting period, kind, groups, legal tags and unit choices with the destination team.
2. Validate each record's `data` object against the generated schema. Reconcile counts and volume totals per well and day. For example, 400 STB and 100 STB on consecutive days total 500 STB. A 360 Mscf report represents 360,000 scf.
3. Have the receiving team validate a small sample in an approved test partition through its normal ingestion workflow. Confirm the resulting references and searchable values. Apply the tenant's batch limits, governance and transport controls before handling the full file.

Run `php tests/osdu.php` with PDO SQLite to exercise a synthetic, read-only in-memory installation. The test does not contact or certify a live tenant.
