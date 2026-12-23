#!/usr/bin/env python3
"""Turn cached Crossref pages into the application's UTF-8 DOI catalog."""
import argparse
import collections
import csv
import datetime
import gzip
import html
import json
import os
from pathlib import Path
import re
from urllib.parse import quote, urlsplit

TOPICS = [
    "PVT correlations",
    "PVT & fluids",
    "Nodal analysis",
    "Multiphase flow",
    "Artificial lift",
    "Production",
    "Reservoir",
]
# Classic property methods often have no 'correlation' keyword in their title.
CORRELATION_METHODS = {
    "10.2118/942140-g",  # Standing and Katz, gas compressibility
    "10.2118/946094-g",  # Beal, viscosity
    "10.2118/915-pa",  # Lohrenz, Bray and Clark, viscosity
    "10.2118/1340-pa",  # Lee, Gonzalez and Eakin, gas viscosity
    "10.2118/5434-pa",  # Beggs and Robinson, oil viscosity
    "10.2118/75-03-03",  # Dranchuk and Abou-Kassem, gas compressibility
    "10.2118/14265-ms",  # Sutton, gas properties
}
COLUMNS = ["doi", "title", "year", "authors", "publication", "topic", "url"]
FLUID = re.compile(
    r"\b(?:p ?v ?t|pressure volume temperature|black ?oils?|bubble ?points?|dew ?points?|formation volume factors?|solution (?:gor|gas oil ratio)|fvfs?|reservoir fluid (?:propert\w+|characteri\w+|analys\w+)|fluid (?:physical )?propert\w+|gas (?:deviation|compressibility) factor\w*|gas gravity|z ?factors?|phase behavio\w+|phase equilibr\w*|phase envelope\w*|equations? of state|eos|saturation pressure\w*|pseudo ?critical\w*)\b"
)
PHYSICAL = re.compile(
    r"\b(?:viscosit\w+|compressibilit\w+|densit\w+|solubilit\w+|thermodynamic\w*|volumetric propert\w+|physical propert\w+)\b"
)
PETROLEUM = re.compile(
    r"\b(?:oil\w*|crudes?|hydrocarbon\w*|petroleum|gas(?:es)?|condensate\w*|reservoir fluids?|methane|bitumen\w*)\b"
)
EXCLUDE_FLUID = re.compile(
    r"\b(?:polymer\w*|fracturing|drilling|cement|gel\w*|proppant\w*|foam\w*|rock\w*|resistivit\w*|logging|logs?|sandstone\w*|permeability|surfactant\w*|viscosity reduc\w*|high viscosity|low viscosity|emulsions?)\b"
)
NODAL = re.compile(
    r"\b(?:nodal analys\w*|nodal systems? anal\w*|inflow performance|outflow performance|ipr\w?|vertical lift performance|vlp|well deliverabilit\w*|productivity ind\w*)\b"
)
LIFT = re.compile(
    r"\b(?:artificial lift\w*|gas ?lift\w*|plunger lift\w*|rod lift\w*|hydraulic lift\w*|submersible\w*|submergible\w*|esp\w?s?|pcps?|pumpjacks?|sucker rods?|rod pump\w*|beam pump\w*|jet pump\w*|progressi\w* cavity|dynamometer\w*|gaslift\w*)\b"
)
FLOW = re.compile(
    r"\b(?:multi ?phase|two phase|three phase|gas liquid|liquid gas|pressure (?:loss\w*|drops?|gradients?)|slugging|slug flow|flow assurance|flow ?lines?|holdup|hold up|flow regime\w*|(?:horizontal|vertical|pipe|pipeline|inclined) flow|flow (?:in|through) (?:inclined|horizontal|vertical|pipelines?|tubing|pipes?))\b"
)
PROD = re.compile(
    r"\b(?:production|productivit\w*|producing wells?|producer wells?|well performance|well optimization|well intervention\w*|inflow\w*|outflow\w*|liquid loading|deliqu\w+|completions?|work ?overs?|stimulation\w*|fracturing|coiled tubing|produced (?:waters?|fluids?|gas)|sand control|water shut ?off|acidizing|acidising|water cuts?|chokes?|water coning|water handling|flow metering|well testing|well tests?|gas oil ratios?)\b"
)
RES = re.compile(
    r"\b(?:reservoir\w*|water ?flood\w*|steam ?flood\w*|gas ?flood\w*|material balance|in place|decline\w*|well test\w*|history matching|eor|ior|(?:oil|gas|enhanced|improved|secondary|tertiary|ultimate) recovery|reserves?|compositional|flooding|hill\w* curves?|imbibition|condensat\w*|permeabilit\w*|wettabilit\w*|miscib\w*|capillary pressure\w*|displacement|pressure (?:build ?up|draw ?down|transient\w*)|rate transient\w*|porous media|field development|pressure maintenance|(?:gas|water|steam|polymer|co2) injection|injectivity)\b"
)
OTHER_FLUID = re.compile(
    r"\b(?:pure water|surfactant\w*|carbon capture|nmr|minimum miscibility pressure|carbon storage|geothermal)\b"
)
UNRELATED = re.compile(
    r"\b(?:obituary|table of contents|in memoriam|correction to|erratum|call for papers)\b"
)


def topic(title):
    t = re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()
    if UNRELATED.search(t):
        return
    if FLUID.search(t) or (
        PHYSICAL.search(t) and PETROLEUM.search(t) and not EXCLUDE_FLUID.search(t)
    ):
        return TOPICS[
            0 if re.search(r"\bcorrelat\w*", t) and not OTHER_FLUID.search(t) else 1
        ]
    if NODAL.search(t):
        return TOPICS[2]
    if LIFT.search(t):
        return TOPICS[4]
    if FLOW.search(t):
        return TOPICS[3]
    if PROD.search(t):
        return TOPICS[5]
    if RES.search(t):
        return TOPICS[6]


def clean(value):
    text = html.unescape(html.unescape(value or ""))
    text = re.sub(r"</?[a-zA-Z][^>]*>", "", text)
    text = " ".join(text.replace("\x00", "").split())
    return "'" + text if text.startswith(("=", "+", "-", "@")) else text


def record(item, as_of):
    if item.get("type") not in ("proceedings-article", "journal-article"):
        return
    destination = item.get("resource", {}).get("primary", {}).get("URL", "")
    if urlsplit(destination).hostname not in ("www.onepetro.org", "onepetro.org"):
        return
    doi = item.get("DOI", "").strip().lower()
    if len(doi) > 255 or not re.fullmatch(r"10\.\d{4,9}/[-._;()/:a-z0-9]+", doi):
        return
    if doi.endswith(("-abstract", "-ea")):
        return
    parts = item.get("published", {}).get("date-parts", [[]])[0]
    if not parts or tuple(parts) > tuple(as_of.timetuple()[:3]) or parts[0] < 1800:
        return
    title = clean(" ".join(item.get("title", [])))
    category = TOPICS[0] if doi in CORRELATION_METHODS else topic(title)
    if not title or not category:
        return
    publication = clean(" ".join(item.get("container-title", [])))
    if not publication or publication.lower() in (
        "all days",
        "day 1",
        "day 2",
        "day 3",
        "day 4",
        "day 5",
    ):
        publication = clean(item.get("publisher", ""))
    authors = []
    for person in item.get("author", []):
        name = clean(
            person.get("name")
            or " ".join(person.get(k, "") for k in ("given", "family", "suffix"))
        )
        if name:
            authors.append(name)
    return (
        doi,
        title,
        parts[0],
        "; ".join(authors),
        publication,
        category,
        "https://doi.org/" + quote(doi, safe="/"),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--merge",
        type=Path,
        help="Retain records from an existing, trusted catalog file generated by this tool",
    )
    parser.add_argument(
        "--as-of", type=datetime.date.fromisoformat, default=datetime.date.today()
    )
    args = parser.parse_args()
    entries = {}
    current_destinations = set()
    if args.merge:
        with args.merge.open(encoding="utf-8", newline="") as f:
            existing = csv.reader(f)
            if next(existing, None) != COLUMNS:
                parser.error("Unexpected catalog header")
            for row in existing:
                if (
                    len(row) != len(COLUMNS)
                    or row[5] not in TOPICS
                    or not row[2].isdigit()
                ):
                    parser.error(f"Invalid row on line {existing.line_num}")
                row[2] = int(row[2])
                if row[2] <= args.as_of.year:
                    entries[row[0]] = tuple(row)
    for path in sorted(args.cache.glob("*.json.gz")):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            for item in json.load(f)["items"]:
                row = record(item, args.as_of)
                if row:
                    entries[row[0]] = row
                    url = item["resource"]["primary"]["URL"]
                    if url.startswith("https://onepetro.org/"):
                        current_destinations.add(row[0])
    if not entries:
        parser.error("No matching bibliographic records. Check Crossref cache.")
    # Prefer deposits pointing to a current landing page over aliases using legacy
    # URLs, only for an exact match in title, year, authors, publication and topic.
    current_keys = {entries[doi][1:6] for doi in current_destinations}
    for doi, row in list(entries.items()):
        if doi not in current_destinations and row[1:6] in current_keys:
            del entries[doi]
        elif doi.startswith("10.2523/") and "/iptc-" not in doi:
            canonical = doi.replace("/", "/iptc-", 1)
            if (
                canonical in entries
                and entries[canonical][1:6] == row[1:6]
                and (
                    canonical in current_destinations or doi not in current_destinations
                )
            ):
                del entries[doi]
    rows = sorted(
        entries.values(),
        key=lambda r: (TOPICS.index(r[5]), -r[2], r[1].casefold(), r[0]),
    )
    tmp = args.output.with_suffix(".csv.tmp")
    with tmp.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(COLUMNS)
        writer.writerows(rows)
    os.replace(tmp, args.output)
    print(len(rows), "DOIs", min(row[2] for row in rows), max(row[2] for row in rows))
    print(collections.Counter(row[5] for row in rows))
    print(collections.Counter(row[0].split("/")[0] for row in rows))


if __name__ == "__main__":
    main()
