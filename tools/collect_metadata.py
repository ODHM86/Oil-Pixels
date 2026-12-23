#!/usr/bin/env python3
"""Serial, resumable Crossref citation retrieval. No calls to publisher sites."""
import argparse
import datetime
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.parse import urlencode

FIELDS = "DOI,title,author,container-title,published,resource,type,publisher"
SIZE = 1000
TERMS = [
    "pvt",
    "bubblepoint viscosity compressibility pseudocritical",
    "correlations",
    "nodal inflow outflow",
    "multiphase",
    "lift submersible",
    "correlation bubble dew volumetric",
    "inclined conduits decline",
    "production",
    "reservoir",
    "reservoirs",
    "waterflood waterflooding",
    "esp esps pumping",
    "behavior behaviour equilibrium",
    "balance",
    "miscible displacement EOR",
    "permeability wettability",
    "flowline pipeline holdup slugging",
    "workover stimulation",
    "condensate compositional",
    "reserves injection productivity",
    "completion completions",
    "forecasting simulation",
    "flooding imbibition",
    "transient drawdown buildup",
    "fracturing",
    "allocation metering",
    "dewpoint blackoil fvf zfactor pseudoreduced",
    "lifted beam sucker plunger gaslift",
    "IPR VLP productivity",
    "deliverability flowlines",
    "characterization recovery",
    "acidizing acidising wettability",
]


def request(url):
    for attempt in range(5):
        time.sleep(0.5 if attempt == 0 else 4 * 2 ** (attempt - 1))
        proc = subprocess.run(
            [
                "curl",
                "--compressed",
                "--silent",
                "--show-error",
                "--connect-timeout",
                "20",
                "--max-time",
                "120",
                "--user-agent",
                "FieldBibliography/1.0 (public DOI metadata; Crossref REST)",
                "--write-out",
                "\n%{http_code}",
                url,
            ],
            capture_output=True,
        )
        data, _, code = proc.stdout.rpartition(b"\n")
        if proc.returncode == 0 and code == b"200":
            try:
                return json.loads(data)["message"]
            except (KeyError, ValueError):
                pass
        elif code in (b"400", b"403", b"404", b"401"):
            raise RuntimeError(
                "Crossref HTTP "
                + code.decode()
                + ": "
                + data[:250].decode(errors="replace")
            )
        print(
            "Retrying after HTTP",
            code.decode(),
            proc.stderr.decode(errors="replace"),
            file=sys.stderr,
        )
    raise RuntimeError("Failed after 5 attempts")


def pages(prefix, term, args):
    cursor = "*"
    seen = set()
    for page in range(1, 1_000_001):
        params = {"rows": SIZE, "select": FIELDS, "cursor": cursor}
        if term:
            params["query.title"] = term
        if args.mailto:
            params["mailto"] = args.mailto
        if args.since:
            params["filter"] = "from-pub-date:" + args.since.isoformat()
        url = (
            "https://api.crossref.org/prefixes/"
            + prefix
            + "/works?"
            + urlencode(params, safe=",*:")
        )
        signature = hashlib.sha256(
            repr((prefix, term, args.since, cursor, FIELDS, SIZE)).encode()
        ).hexdigest()
        path = args.cache / (signature + ".json.gz")
        if path.exists():
            with gzip.open(path, "rt", encoding="utf-8") as stream:
                message = json.load(stream)
        else:
            message = request(url)
            tmp = path.with_suffix(".tmp")
            with gzip.open(tmp, "wt", encoding="utf-8") as stream:
                json.dump(message, stream, ensure_ascii=False)
            os.replace(tmp, path)
        items = message["items"]
        cursor = message.get("next-cursor")
        print(
            f'{prefix} {term or "(all)"}  page {page}: {len(items)} items, estimated total {message["total-results"]}',
            flush=True,
        )
        if not items:
            break
        if not cursor or (args.pages and page >= args.pages):
            break
        last = items[-1].get("DOI")
        if last in seen:
            raise RuntimeError("Duplicate page. Check cursor handling.")
        seen.add(last)
        if (
            len(items) < SIZE
            and (page - 1) * SIZE + len(items) >= message["total-results"]
        ):
            break


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--prefix",
        action="append",
        help="DOI prefix, repeat to add more. Default 10.2118",
    )
    parser.add_argument(
        "--cache",
        type=Path,
        required=True,
        help="Private directory outside web root for metadata pages. Reuse to resume.",
    )
    parser.add_argument(
        "--mailto", help="Optional contact email for Crossref polite pool"
    )
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--term", action="append", help="Title query. Repeat for independent queries."
    )
    group.add_argument(
        "--all",
        action="store_true",
        help="Retrieve all works from given prefix without title filtering",
    )
    parser.add_argument(
        "--since",
        type=datetime.date.fromisoformat,
        help="Optional YYYY-MM-DD minimum publication date",
    )
    parser.add_argument(
        "--pages",
        type=int,
        default=0,
        help="Optional page cap per query, 1000 results per page",
    )
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    failed = False
    for prefix in args.prefix or ["10.2118"]:
        if not re.fullmatch(r"10\.\d{4,9}", prefix):
            parser.error("Expected a DOI prefix such as 10.2118")
        for term in [""] if args.all else (args.term or TERMS):
            try:
                pages(prefix, term, args)
            except RuntimeError as err:
                failed = True
                print(prefix, term, err, file=sys.stderr, flush=True)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
