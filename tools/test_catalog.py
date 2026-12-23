"""Offline checks for the released catalog, filtering, RIS parsing and cursor handling."""

from collections import Counter
import csv
import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import collect_metadata as crossref
from build_catalog import COLUMNS, TOPICS, clean, record, topic
from supplement_metadata import parse_dois

HERE = Path(__file__).resolve().parent


class Bibliography(unittest.TestCase):
    def test_release(self):
        counts = Counter()
        observed = set()
        with (HERE.parent / "data" / "papers.csv").open(
            encoding="utf-8", newline=""
        ) as stream:
            reader = csv.reader(stream)
            self.assertEqual(next(reader), COLUMNS)
            for row in reader:
                doi, title, year, authors, publication, label, url = row
                self.assertNotIn(doi, observed)
                self.assertIn(label, TOPICS)
                self.assertTrue(title and year.isdigit() and len(year) == 4)
                self.assertTrue(url.startswith("https://doi.org/10."))
                self.assertTrue(
                    all(not cell.startswith(("=", "+", "-", "@")) for cell in row)
                )
                observed.add(doi)
                counts[label] += 1
        self.assertEqual(set(counts), set(TOPICS))
        self.assertFalse(set(parse_dois(HERE / "core-dois.txt")) - observed)

    def test_citations(self):
        self.assertEqual(
            topic("Oil formation volume factor correlations"), "PVT correlations"
        )
        self.assertEqual(topic("Two-phase flow in horizontal pipes"), "Multiphase flow")
        self.assertEqual(topic("Gas-lift performance"), "Artificial lift")
        self.assertEqual(topic("Nodal analysis for gas-lift wells"), "Nodal analysis")
        self.assertIsNone(topic("Table of contents"))
        self.assertEqual(clean("A &amp;amp; B CO&lt;sub&gt;2&lt;/sub&gt;"), "A & B CO2")
        self.assertEqual(clean("  =1+2"), "'=1+2")
        sample = {
            "type": "journal-article",
            "DOI": "10.2118/EXAMPLE",
            "published": {"date-parts": [[2025, 6, 1]]},
            "title": ["PVT correlations"],
            "resource": {"primary": {"URL": "https://onepetro.org/example"}},
        }
        self.assertEqual(
            record(sample, datetime.date(2026, 1, 1))[0], "10.2118/example"
        )
        self.assertIsNone(record(sample, datetime.date(2025, 5, 31)))
        sample["resource"]["primary"]["URL"] = "https://onepetro.org.example.com/x"
        self.assertIsNone(record(sample, datetime.date(2026, 1, 1)))

    def test_ris(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "citations.ris"
            path.write_text(
                "TY  - JOUR\nDO  - 10.2118/18571-PA\nER  -\nDO  - https://doi.org/10.2118/18571-pa\n"
            )
            self.assertEqual(parse_dois(path), ["10.2118/18571-pa"])

    def test_cursor_and_cache(self):
        with TemporaryDirectory() as folder:
            args = SimpleNamespace(
                cache=Path(folder),
                pages=0,
                mailto=None,
                since=datetime.date(2025, 1, 1),
            )
            replies = [
                {
                    "items": [{"DOI": "10.2118/a"}],
                    "total-results": 2,
                    "next-cursor": "etc+",
                },
                {"items": [{"DOI": "10.2118/b"}], "total-results": 2},
            ]
            with patch.object(crossref, "request", side_effect=replies) as mock:
                crossref.pages("10.2118", "pvt", args)
                crossref.pages("10.2118", "pvt", args)
                self.assertEqual(mock.call_count, 2)
                self.assertIn("from-pub-date:2025-01-01", mock.call_args[0][0])
                self.assertIn("cursor=etc%2B", mock.call_args[0][0])


if __name__ == "__main__":
    unittest.main()
