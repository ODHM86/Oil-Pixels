# Verification record

Tests ran against isolated data on 22 December 2026 using PHP 8.4.23, MySQL 8.4.0 and headless Chromium. The checks used a separate local MySQL instance and the PHP development server. No production records or real credentials are included.

| Scope | Outcome |
| --- | --- |
| Wizard with server-supplied database credentials | Passed with 12 synthetic wells, 1,080 daily reports and 64,074 unique citation DOIs |
| Wizard with manually entered database settings | Passed without sample fields. Verified private configuration permissions and removal of the temporary setup key |
| HTTP smoke tests | Nine pre-install and nine post-install checks passed. Setup redirects after installation and readiness changes to HTTP 200 |
| Engineering | 1,148 checks passed in `tests/engineering.php`. Includes numerical benchmarks, range checks, data shape and repeatability |
| API with MySQL | 140 checks passed in `tests/http.py`. Includes access roles, CSRF, revoked sessions, invalid dates, optimistic locking, atomic imports, calculated values, saved case round trips, bookmarks and audit entries |
| Browser workflows | Passed sign-in, field selection, a well-linked calculation, all seven default modules, saving and comparing results, bibliography search, bookmarks, data entry, edits, CSV import and export, activity log, team list and sign-out |
| Citation file | Four offline test groups passed. The installed database contained 64,074 distinct DOIs, including 1,770 records in the two PVT groups |
| Interface review | Overview checked at 1440 × 1000 and 390 × 844. Offline HTML checked for sample data, scenario changes and DOI lookup |
| Deployment files | Compose interpolation and schema checks passed. Kustomize rendered seven resources. Kubernetes schema checks, key references, service selectors and ports passed |
| Pending infrastructure tests | No Docker engine or live Kubernetes cluster was available. Build and run the images, test a volume restart, restore a backup, verify TLS, check network policies and load-test the intended infrastructure before shared operation |

The automated numerical examples cover a limited set of correlations and conditions. They do not establish accuracy for any producing asset. No vendor comparison, field calibration, regulatory assessment or independent security audit has been performed.
