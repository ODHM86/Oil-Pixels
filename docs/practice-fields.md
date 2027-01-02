# Practice fields in Oil Pixels 1.8.0

Open **Workspace → Practice fields** in an installed site or guest session. Choose Norne, Volve or Johan Sverdrup. Plot monthly sales oil, sales gas or produced water. Choose another table to inspect a wellbore, pressure test, logging interval, fluid sample or casing record. Filter by a well name or regulator ID and download the result as CSV. The table previews up to 100 rows. The download includes all matching rows. These records are preloaded alongside Cedar Ridge and stay outside the editable production database.

| Field | Monthly records | Wellbores | DST records | Log entries | Oil samples | Casing/formation test records |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Norne | 348 | 63 | 10 | 37 | 5 | 15 |
| Volve | 114 | 27 | 3 | 19 | 3 | 9 |
| Johan Sverdrup | 87 | 138 | 7 | 333 | 45 | 150 |

The snapshot uses the Norwegian Offshore Directorate [monthly field data](https://factpages.sodir.no/en/field/tableview/production/saleable/monthly) and [wellbore tables](https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer), layers 5000, 5001, 5008, 5011 and 5013. The data are distributed under the [regulator’s NLOD 2.0 terms](https://www.sodir.no/en/facts/data-and-analyses/open-data/). Oil and produced water use million standard cubic metres per month. Gas uses billion standard cubic metres per month. Well records were linked by the regulator wellbore ID. Source dates for well records are retained as delivered by the API, including numeric ArcGIS timestamps. Table names and units can be cross-referenced with the schema at the regulator. Missing records reflect this snapshot's source coverage.

## Work a case

1. Choose Volve and compare its oil and water histories using the metric selector in the chart. Export the monthly volumes. Under **Planning → Custom dashboards**, paste the CSV as a custom table. Map Month to X and the desired volume to Y. Keep the monthly basis when interpreting the chart.
2. Choose Norne and review a drill-stem test. Filter casing, logs and available fluid samples by the same wellbore name or ID. Check which intervals have published records. Pressure values are test summaries and log entries are inventory and depth intervals. Use source test files for full gauge traces and well-log curves.
3. Download the separate Norne benchmark archive for its OPM Flow deck, grid, petrophysics, historical schedule, PVT tables, completion model and vertical-flow/pipe tables. Treat the tables as model inputs and check the deck’s unit system. The benchmark does not establish installed tubing, pump or lift equipment specifications. Run the source deck in an external OPM Flow environment.

## Source coverage

- [OPM open datasets](https://opm-project.org/?page_id=559) provides the original Norne benchmark under ODbL/DbCL. The companion archive includes its deck tree and the license texts.
- [Equinor Volve data sharing](https://www.equinor.com/energy/volve-data-sharing) is a deeper source for well and reservoir data. The bundled Volve records come from Sodir. Obtain the full operator files from Equinor under its source terms.
- [Teapot Dome, United States](https://wiki.seg.org/wiki/TEAPOT_DOME_3D_SURVEY), [New Zealand Petroleum Exploration Data Pack](https://www.nzpam.govt.nz/about/news/updated-petroleum-exploration-data-pack-released), and the [Dutch NLOG pressure database](https://www.nlog.nl/en/pressure-southern-north-sea-psns-database) are candidates for further ingestion. Their packages are referenced here and require separate dataset and license review before bundling.

## Custom dashboard

Drag a chart button to the dashed **Drop a chart here** area. Drop onto an existing tile to insert ahead of it. Grab the tile handle to reorder. Clicking the chart buttons and using the reorder arrows are alternatives. Save layouts with **Save dashboards**.
