# StrataField literature guide

The library links to technical literature through DOI records. The installer reads `data/papers.csv` locally. Search by author, title fragment, DOI or publication. A DOI link asks the resolver for the publisher’s record. You may need an institutional login, membership entitlement or purchase to read a paper.

## Snapshot

The 22 December 2026 snapshot contains **64,074 unique DOIs** dated 1916–2026. It includes 59,296 records under the `10.2118` prefix, 2,251 under `10.2523` and 2,527 under `10.4043`.

| Search topic | Records |
| --- | ---: |
| PVT correlations | 138 |
| PVT & fluids | 1,632 |
| Nodal analysis | 378 |
| Multiphase flow | 3,140 |
| Artificial lift | 3,126 |
| Production | 24,771 |
| Reservoir | 30,889 |

The searches returned 135,208 records including repeated matches, covering 92,067 distinct DOIs before screening. The included records comprise 51,693 proceedings articles and 12,381 journal articles by Crossref type. Each listed DOI and its registered destination host were checked against the retrieved metadata.

**Coverage is partial.** The [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) supplies public bibliographic records. Only journal and proceedings articles whose primary resource is registered at `onepetro.org` or `www.onepetro.org` are eligible. The collector never crawls OnePetro. This package contains no abstracts, article text or PDFs. [OnePetro’s terms](https://onepetro.org/pages/terms) restrict systematic retrieval without prior written permission. A subscription may entitle you to read specific papers. Check your agreement or obtain permission from SPE before bulk retrieval or redistribution.

DOIs are lowercased and deduplicated. The builder joins the author names, unescapes markup and falls back to the publisher for unusable venue labels. For otherwise identical metadata it favors current OnePetro destinations over legacy URLs and collapses paired IPTC identifiers. Known abstract-only DOI suffixes are excluded. Journal articles, conference versions, translations and summaries can have distinct DOIs. The counts represent bibliographic records. They do not measure independent studies, peer review or current full-text access.

Each record has one search topic. The classifier uses English title patterns plus a short list of classic correlations. For example, a title mentioning both gas lift and nodal analysis appears in Nodal analysis. Search across all topics for overlapping subjects. The broader PVT category includes measurement, fluid characterization, phase behavior and comparisons. The correlation category identifies candidates for review, including papers on mixed fluids and related properties. This method can miss articles, misclassify titles and include peripheral material. Other publishers, articles without DOIs, older deposits pointing elsewhere and non-English titles may be underrepresented. Individual links and access rights were not tested at scale.

## Finding hydrocarbon PVT papers

1. Select **PVT correlations** for the focused list. Check **PVT & fluids** for work described as measurements, estimation or prediction. A paper may discuss an empirical relation without using the word “correlation” in the title.
2. Clear the topic filter for cross-disciplinary searches. Search one phrase at a time. Useful variants include `bubble point`, `bubblepoint`, `solution gas`, `solution GOR`, `formation volume factor`, `oil viscosity`, `Z-factor`, `dew point` and `dewpoint`.
3. Search for a DOI such as `10.2118/6719-PA` to locate a specific publication. Open the DOI link to check the publication type and full-text access. Confirm the original source before implementing equations.

## Reading paths for engineering work

Before implementing a correlation, check the original paper for units, fluid type, separator conditions, saturation regime, fitting range and reference state. Compare predictions against representative laboratory samples or well tests. The library is independent of the implemented calculations. Refer to [engineering notes](engineering.md) for the calculation methods actually used.

| Engineering question | Suggested starting points |
| --- | --- |
| Which black-oil correlation is appropriate? | [Lasater, 1958](https://doi.org/10.2118/957-G), [Glasø, 1980](https://doi.org/10.2118/8016-PA), [Vasquez and Beggs, 1980](https://doi.org/10.2118/6719-PA), [McCain, 1991](https://doi.org/10.2118/18571-PA), [Al-Shammasi, 2001](https://doi.org/10.2118/71302-PA) |
| How do I select and validate a method? | [Black-oil selection guidelines](https://doi.org/10.2118/150650-MS), [review of property correlations](https://doi.org/10.2118/172833-MS), [regional versus global correlations](https://doi.org/10.2118/172494-MS), [comparison of gas Z-factor models](https://doi.org/10.2118/207979-MS) |
| Do regional fits transfer to the target field? | [Middle East](https://doi.org/10.2118/13718-PA), [UAE](https://doi.org/10.2118/20989-PA), [Gulf of Mexico](https://doi.org/10.2118/51395-PA), [Nigerian crude oils](https://doi.org/10.2118/203658-MS) |
| How should viscosity be estimated? | [Beal, 1946](https://doi.org/10.2118/946094-G), [Chew and Connally, 1959](https://doi.org/10.2118/1092-G), [Lohrenz et al., 1964](https://doi.org/10.2118/915-PA), [Lee et al., 1966](https://doi.org/10.2118/1340-PA), [Beggs and Robinson, 1975](https://doi.org/10.2118/5434-PA) |
| How should gas density or compressibility be checked? | [Standing and Katz, 1942](https://doi.org/10.2118/942140-G), [Dranchuk and Abou-Kassem, 1975](https://doi.org/10.2118/75-03-03), [Sutton, 1985](https://doi.org/10.2118/14265-MS) |
| How do gas condensate, volatile oil and laboratory tables differ? | [El-Banbi et al., 2006](https://doi.org/10.2118/102240-MS), [Nassar et al., 2013](https://doi.org/10.2118/164712-MS), [Singh et al., 2025](https://doi.org/10.2118/225382-MS) |
| What guides inflow, tubing hydraulics and lift decisions? | [Vogel’s solution-gas drive inflow relationship](https://doi.org/10.2118/1476-PA), [Hagedorn and Brown on vertical flow](https://doi.org/10.2118/940-PA), [Beggs and Brill on inclined flow](https://doi.org/10.2118/4007-PA), [an artificial lift field case](https://doi.org/10.2523/IPTC-23079-MS) |
| Which reservoir methods should be evaluated? | [Arps on decline curves](https://doi.org/10.2118/945228-G), [Havlena and Odeh on material balance](https://doi.org/10.2118/559-PA) |

For Standing’s 1947 California oil correlation, look for API-47-275 in *Drilling and Production Practice*. This is a separate reference from the Standing and Katz gas paper. The [Whitson reference notes](https://wiki.whitson.com/bopvt/vol_props_correlations/) identify the API work. We could not verify a OnePetro-linked Crossref DOI for it.

## Refresh or extend the catalog

Run these commands from the application directory on a workstation with Python 3.9 or newer and curl. These are optional administrative tools. Running the installed PHP app requires neither the Python collector nor a connection to Crossref. Keep cache files outside the public directory and the container image.

The snapshot was built with the query groups below. These commands write a separate snapshot for review. Crossref can update deposits and result ordering, so rerunning may change counts.

```sh
python3 tools/collect_metadata.py --cache ../paper-cache --prefix 10.2118 \
    --term pvt \
    --term 'bubblepoint viscosity compressibility pseudocritical' \
    --term correlations \
    --term 'nodal inflow outflow' \
    --term multiphase \
    --term 'lift submersible' \
    --term 'correlation bubble dew volumetric' \
    --term 'inclined conduits decline' \
    --term production \
    --term reservoir \
    --term reservoirs \
    --term 'waterflood waterflooding' \
    --term 'esp esps pumping' \
    --term 'behavior behaviour equilibrium' \
    --term balance \
    --term 'miscible displacement EOR' \
    --term 'permeability wettability' \
    --term 'flowline pipeline holdup slugging' \
    --term 'workover stimulation' \
    --term 'condensate compositional' \
    --term 'reserves injection productivity' \
    --term 'completion completions' \
    --term 'forecasting simulation' \
    --term 'flooding imbibition' \
    --term 'transient drawdown buildup' \
    --term fracturing \
    --term 'allocation metering' \
    --term 'dewpoint blackoil fvf zfactor pseudoreduced' \
    --term 'lifted beam sucker plunger gaslift' \
    --term 'IPR VLP productivity' \
    --term 'deliverability flowlines' \
    --term 'characterization recovery' \
    --term 'acidizing acidising wettability' \
    --term 'density densities viscosities solubility thermodynamic saturation' \
    --term 'properties fluids phase' \
    --term 'volatile oilfield undersaturated saturated' \
    --term 'slug assurance choke chokes loading intervention dynamometer deliquification' \
    --term 'vertical horizontal tubing'
python3 tools/collect_metadata.py --cache ../paper-cache --prefix 10.2523 \
    --term 'pvt correlations viscosity compressibility bubblepoint' \
    --term 'production reservoir reservoirs lift multiphase nodal correlation' \
    --term 'density densities viscosities solubility thermodynamic saturation' \
    --term 'properties fluids phase' \
    --term 'volatile oilfield undersaturated saturated' \
    --term 'waterflood stimulation recovery fracturing completion permeability pressure'
python3 tools/collect_metadata.py --cache ../paper-cache --prefix 10.4043 \
    --term 'pvt correlations viscosity compressibility bubblepoint' \
    --term 'production reservoir reservoirs lift multiphase nodal correlation' \
    --term 'density densities viscosities solubility thermodynamic saturation' \
    --term 'properties fluids phase' \
    --term 'volatile oilfield undersaturated saturated' \
    --term 'waterflood stimulation recovery fracturing completion permeability pressure'
python3 tools/supplement_metadata.py --cache ../paper-cache tools/core-dois.txt
python3 tools/build_catalog.py --cache ../paper-cache --as-of 2026-12-22 --output ../snapshot.csv
```

The collector requests up to 1,000 records per page, serially, with a delay and retries. It follows cursors and caches completed pages. Reuse a cache to skip previously downloaded pages. If a cursor expires during an interrupted run, repeat the affected query with a fresh cache directory. Use a new directory for a fresh retrieval. An optional `--mailto` passes your contact email to Crossref. A nonzero exit means a query failed. Review the log before importing. The metadata endpoint, query parameters and fields are documented in the [Crossref retrieval guide](https://www.crossref.org/documentation/retrieve-metadata/rest-api/tips-for-using-the-crossref-rest-api/).

To cast a wider net, pass `--all` to page through entire prefixes. This can take a long time. Even with `--all`, the builder filters for publisher destination, article type, date and relevant title patterns. Add known prefixes with repeated `--prefix` flags. Restrict by publication date with `--since YYYY-MM-DD` or limit requests per query with `--pages N`.

```sh
python3 tools/collect_metadata.py --cache ../extended-citations --prefix 10.2118 --prefix 10.2523 --prefix 10.4043 --all
python3 tools/build_catalog.py --cache ../extended-citations --merge data/papers.csv --output ../updated-papers.csv
```

To supplement the supplied catalog with a permitted export, provide a UTF-8 RIS file containing `DO` tags or a plain text file with one DOI per line. Only the DOI list is sent to Crossref. The same inclusion checks apply. Review the generated file and confirm that expected records appear.

```sh
python3 tools/supplement_metadata.py --cache ../added-citations ../references.ris
python3 tools/build_catalog.py --cache ../added-citations --merge data/papers.csv --output ../updated-papers.csv
```

Run `python3 -B tools/test_catalog.py` to check the supplied CSV, core DOIs, filter behavior, RIS parsing and pagination offline. To update an installed database, run the following in a configured PHP environment that can read your new CSV.

```sh
php tools/import.php ../updated-papers.csv
```

The importer inserts new records and updates existing records by DOI in one transaction. Existing bookmarks are preserved. Records omitted from the input remain in MySQL. To include changes in future installations, update `data/papers.csv` before packaging or rebuilding the container image. Back up the previous catalog and database first.
