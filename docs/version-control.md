# Working with Oil Pixels in Git

The main development branch is `main`. The tags `v1.0.0` and `v1.0.1` preserve the two original source packages. See the [release history](../CHANGELOG.md). The MySQL compatibility fix is in `v1.0.1`.

## Review or install a release

Use [ODHM86/Oil-Pixels](https://github.com/ODHM86/Oil-Pixels) for the field engineering platform. The hyphen distinguishes it from the separate mobile prototype. For a new checkout, use

```sh
git clone https://github.com/ODHM86/Oil-Pixels.git
cd Oil-Pixels
```

If your existing checkout still uses the former repository URL, first verify its identity with `git remote -v`. From the field engineering checkout, update its remote with `git remote set-url origin https://github.com/ODHM86/Oil-Pixels.git`. Leave the mobile prototype’s remote unchanged.

Run these commands from the field engineering checkout to review the release and create its installation ZIP.

```sh
git fetch origin --tags
git log --oneline --decorate --graph --all
git diff --stat v1.3.0 v1.4.0
git archive --format=zip --prefix=Oil-Pixels/ --output=../Oil-Pixels-1.4.0.zip v1.4.0
```

Git stores the application source and the public DOI catalog. Keep deployment secrets, production exports and backups outside Git. Back up MySQL separately using the [deployment guide](deployment.md). For SQLite, stop all writers and back up the entire private `config/` directory. Checking out an older tag leaves the database schema unchanged.

## Documentation in each release

The [version archive](releases.md) points to each edition. The current branch contains guides for past releases without altering their immutable release tags. Include the six files in each new tag and run `php tools/documentation.php` before creating a release. Use the [packaging procedure](administration.md) to produce both the documentation and upgrade ZIPs.

## Make a change

Create a branch with a descriptive name, edit the relevant files and run the tests. For example, for a change to the PHP installer use

```sh
git switch main
git pull --ff-only
git switch -c fix/installer
# Edit src/setup.php and its tests.
php tests/database-version.php
php tests/engineering.php
python3 -B tools/test_catalog.py
git status --short
git add src/setup.php tests/database-version.php
git diff --cached
git commit -m "Improve installer compatibility"
git push -u origin fix/installer
```

Open a pull request into `main` on GitHub. Review the changes and test with a disposable database when the schema or installer changes. After merging, pull the updated main branch.

## Mark a new release

Update the changelog and version references in the reviewed changes. After testing the merged commit, choose a new tag. For example, a future patch release could use the following commands.

```sh
git switch main
git pull --ff-only
git tag -a v1.4.1 -m "Oil Pixels 1.4.1"
git push origin v1.4.1
```

Use a new tag for each release. The tags track the code. Deployment is a separate step.

The full source ZIP is separate from a [signed runtime upgrade](administration.md). Keep the signing key outside the source tree.
