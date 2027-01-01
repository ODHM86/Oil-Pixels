# Custom dashboards and the pressure library

## Build a dashboard

Open **Planning → Custom dashboards**. Name your dashboard, drag a chart onto the canvas and select the X and Y columns. Click a tile type to add it from a keyboard or touch screen. Use the tile handle to reorder or use the arrows. The × removes a tile. Add further dashboards with **New dashboard**. **Save dashboards** keeps the layouts and custom data in the current browser profile for this Oil Pixels account and field. Clearing site storage removes those copies. Shared computers require separate browser profiles for confidential finance tables.

Daily field totals follow the active field, reporting period and field/metric preference. A numeric X column uses its numeric scale. A text X column preserves row order. The latest-value tile takes the last valid row. Blank values remain missing. Under **Data source** paste CSV or tab-separated rows with a header and consistent column counts. Use decimal points and plain unquoted values. Include source units in the headers. Choose **Apply data**, then map the axes.

| Month | Budget USD | Actual USD |
| --- | ---: | ---: |
| January | 100000 | 93000 |
| February | 80000 | 84000 |

Drag a bar chart onto the board, choose Month for X and Actual USD for Y. Add a second chart for Budget USD. A latest-value tile mapped to Actual USD should show 84000. This is a local analysis of supplied figures. Connections to C3 AI and SAP HANA Finance require separate integrations.

## Explore pressure records

Install the signed 1.6.0 → 1.7.0 application upgrade through Administration after backing up files and the database. Activate the existing Automated PTA package if needed. Open **Engineering → Automated PTA → Pressure library**. Search by well, source, test type or pressure basis. Select a curve to see its chart, original axis labels, attribution, license and processing notes. CSV downloads from the dialog contain the displayed data. For the complete collection, download **Oil-Pixels-1.7.0-pressure-data.zip** from the release and start with catalog.json. Use the source links to reach the publishers' records.

The collection contains 188 traces and 3,722,123 pressure readings. Counts include multiple observation locations or channels from a test. There are 180 measurement-derived traces, seven teaching curves of uncertain origin and one dimensionless simulation. Browser previews select up to 280 equally spaced row indices for reference curves. Eligible pressure transfers retain up to 5,000 points. The complete archive retains the extracted series, CSV checksums and companion rates or derivatives where available.

| Collection | Traces | Source |
| --- | ---: | --- |
| Oil-well buildup workbook, ten distinct curves from eleven tabs | 10 | [Mendeley Data](https://doi.org/10.17632/prpx7bh97z.1) |
| Redwell Basin interval injection tests | 13 | [USGS](https://doi.org/10.5066/P900URV6) |
| West Trenton pumping, recovery and interference channels | 78 | [USGS](https://doi.org/10.5066/P95XFIYV) |
| Geothermal injection, falloff, stimulation and observation channels | 41 | [DOE Geothermal Data Repository](https://gdr.openei.org/) |
| 3W operational downhole gauge histories | 44 | [Petrobras](https://github.com/petrobras/3W/tree/c7c619435d5767b6f26b0f51506f5fa987bc3048/dataset) |
| Hutubi gas storage and fracture-network benchmark | 2 | [Gas storage](https://doi.org/10.17632/z8tt6rrr8c.1) and [fracture benchmark](https://doi.org/10.17632/4sf7vz7hhm.1) |

**Use in test** transfers ten absolute-pressure water-injection histories and three Permian buildup records. Missing reference, fluid, rock and well inputs require review. The Permian records derive pressure from acoustic fluid levels. The original paper distinguishes oil and water rates. Check phase assumptions before using its oil rate in a liquid model. Window selection and rate-step approximation are documented per record. Surface and unknown-datum records, differential head, gas storage and dimensionless responses are available for plotting and inspection. The pressure archive contains public-source data under the indicated CC BY 4.0 or CC0 terms. Keep attribution and transformation notes when reusing data.

Dashboard layouts are browser-local. Pressure catalog records preserve publisher identifiers and units. Neither feature publishes records to an OSDU tenant.
