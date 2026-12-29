# Contributing to Oil Pixels

Every release includes documented code, an engineering reference, a product presentation and workflow tutorials. Keep them in the same change as the behavior they describe. Use the [code guide](docs/code-guide.md) to locate the implementation and its tests.

## Document a change

1. Explain new or changed public functions, model entry points and API actions next to the code. State the purpose, input and output units, validation, permissions, side effects and failure modes that matter to a caller. For a numerical method, give its source and explain how to recognize invalid results.
2. Comment decisions that a future maintainer could easily undo by accident. Examples include the sign convention for a pressure traverse, the reason for a row lock or the distinction between missing production and reported zero production.
3. Update the relevant guide in `docs/`, the user-facing equation or help text, and the [changelog](CHANGELOG.md). Record any changed default, required migration, new permission or compatibility constraint.
4. Add a reproducible test. Record the expected value and tolerance for numerical results. For a write operation, check permissions and a failure case using a disposable database.

## OSDU compatibility

Design all new modules and data changes for OSDU interoperability. Review the [tenant handoff](docs/osdu.md) before changing a field, unit or identifier. Document how a new record relates to its source asset, which versioned schema and kind it targets, the reference identifiers, units, time basis, null handling, provenance and revision behavior. Preserve prior mappings or supply an explicit migration and test the revised mapping against synthetic records.

Use tenant-provided access groups and legal tags. Keep tenant configuration and records private. For a calculator with no persisted records, document the quantities and source references needed by consumers. Distinguish offline export checks from acceptance by a configured tenant. The 1.4.0 implementation covers daily well production via a custom schema. Other data types still need mappings and tenant validation.

## Prepare the documentation for each version

Use the exact application version in [src/version.php](src/version.php), without the Git tag's initial `v`. Create a new `public/documentation/<version>/` directory for each release. Preserve the files for prior versions. Keep the following file names and case consistent with [the online catalogue](public/documentation.php).

| Deliverable | Required files | What to verify |
| --- | --- | --- |
| Product overview | `Product-Overview.pptx`, `Product-Overview.pdf` | The demonstration shows supported features and distinguishes live data, historical records and simulations. |
| Workflow tutorials | `Workflow-Tutorials.pptx`, `Workflow-Tutorials.pdf` | Examples use the current control names and user roles. Each exercise gives a starting point and an observable result. |
| Engineering reference | `Engineering-Reference.docx`, `Engineering-Reference.pdf` | Every module has its implemented equations, variables, units, assumptions, limits, worked examples and references. |

All six files can be read without an account. Use synthetic field records or public data with appropriate credit. Remove customer identifiers, credentials, tracked revisions and private presenter notes. Check every exported page for clipping, missing symbols and stale version labels. Open the editable originals as well as the PDFs.

### Packaging checks

Run `php tools/documentation.php` from the checkout to verify file types and edition labels. Supply an unused ZIP path to export the six files with their deployment paths. The package builder also requires the manuals and the documentation page in Git. PDF page review and verification of examples remain a maintainer task.

An upgrade that must work with the 1.1.0 bridge or 1.2.0 runtime requires the separate documentation ZIP. The shared 1.4.0 signed ZIP therefore requires separate manuals even when applied to 1.2.1 or 1.3.0. For a future release targeting 1.2.1 or later only, update the supported sources and tests. The package builder includes just the target manuals, and the verifier permits only their six filenames under the signed version. Stay within the per-file and archive size limits.

## Verify the release

- Run the relevant [application tests](README.md#tests). Test a fresh installation and each supported upgrade path. Record the environment, results and untested combinations in [verification](docs/verification.md).
- Open **Documentation** from sign-in, the workspace and **Help and units**. Check all six links, including the version in each URL. A signed-in user with an unsaved import must be able to read a manual without losing the import.
- Check the full installation ZIP and container image for the current documentation directory. Where the runtime updater omits documents, include a separate `Oil-Pixels-<version>-documentation.zip` containing the `public/documentation/<version>/` tree. Test extraction at the application root and check the missing-file message before extraction.
- Include the documentation with the versioned source in GitHub and identify the matching downloads in the release notes. Verify checksums and tag the tested commit. Follow the [version control guide](docs/version-control.md) and [package procedure](docs/administration.md).
