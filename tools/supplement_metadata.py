#!/usr/bin/env python3
"""Retrieve public metadata from Crossref for a DOI list or an authorized RIS export."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
from urllib.parse import urlencode

from collect_metadata import FIELDS, request

DOI = re.compile(r"10\.\d{4,9}/[-._;()/:a-z0-9]+", re.I)


def parse_dois(path):
    lines = path.read_text(encoding="utf-8-sig").splitlines()
    is_ris = path.suffix.lower() == ".ris" or any(
        re.match(r"^TY\s+-\s+", line) for line in lines
    )
    result = set()
    for i, line in enumerate(lines, 1):
        if is_ris:
            tag = re.match(r"^DO\s+-\s+(.+)", line)
            if not tag:
                continue
            line = tag[1]
        if not line.strip():
            continue
        doi = re.sub(
            r"^(?:(?:https?://(?:dx\.)?doi\.org/)|doi:\s*)", "", line.strip().lower()
        )
        if not DOI.fullmatch(doi):
            raise ValueError(f"Invalid DOI at line {i}")
        result.add(doi)
    if not result:
        raise ValueError("No DO tags or DOI lines found")
    return sorted(result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "input", type=Path, help="UTF-8 RIS file with DO tags or one DOI per line"
    )
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--mailto", help="Optional contact for Crossref polite pool")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    try:
        ids = parse_dois(args.input)
    except ValueError as error:
        parser.error(str(error))
    received = set()
    for i in range(0, len(ids), 20):
        group = ids[i : i + 20]
        params = {
            "select": FIELDS,
            "filter": ",".join("doi:" + d for d in group),
            "rows": len(group),
        }
        signature = hashlib.sha256(repr(params).encode()).hexdigest()
        path = args.cache / (signature + ".json.gz")
        if path.exists():
            with gzip.open(path, "rt", encoding="utf-8") as stream:
                msg = json.load(stream)
        else:
            if args.mailto:
                params["mailto"] = args.mailto
            url = "https://api.crossref.org/works?" + urlencode(params, safe=",:")
            msg = request(url)
            tmp = path.with_suffix(".tmp")
            with gzip.open(tmp, "wt", encoding="utf-8") as stream:
                json.dump(msg, stream, ensure_ascii=False)
            os.replace(tmp, path)
        received.update(row["DOI"].lower() for row in msg["items"])
    missing = set(ids) - received
    print(
        f"Returned {len(ids)-len(missing)} of {len(ids)} unique DOI records before topic, date, type and destination checks."
    )
    for doi in sorted(missing):
        print("Not returned by Crossref:", doi)


if __name__ == "__main__":
    main()
