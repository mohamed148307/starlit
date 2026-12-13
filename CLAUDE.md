# Working in this repo

This repo is the public STARLIT website (GitHub Pages, served straight from main) and the home of STARLIT's releases and user reports. `latest.json` is read by the in-app updater, so a broken field breaks updates for every user.

## Checks

`site-check` runs on every push and pull request: `python .github/scripts/check_site.py` (add `--offline` to skip the GitHub release lookups). Keep it green before asking the owner to merge.

## Issues and labels (the ticket loop)

Every ticket is a GitHub issue. Labels live in `.github/labels.json`; the `labels` workflow creates them on main.

- **triage**: new and not sorted. Sort it into one of the two labels below.
- **cloud-fix**: fixable without the owner's PC. Claude fixes it on a branch and opens a pull request that says `Fixes #N`. The owner merges.
- **needs-local-test**: needs a live test on the owner's PC (Revit or the STARLIT installer). The pull request lists the exact test steps under "Local test". The local Claude runs them and comments pass or fail with screenshots, then sets **local-test-passed** or **local-test-failed**. On a fail, the cloud Claude fixes and the loop repeats.
- **user-report**: sent by a user through "Report a problem". These issues are public, so never ask the user for passwords or licence keys. A bug in the Revit tools is fixed in the private STARLIT.extension repo: open the pull request there and link this issue; close this issue once the fix is released.
- **build-failed**: opened by the build check when main goes red, closed by the next green run.

Rules for everyone: work on a branch, never push to main, never merge. Only the owner merges, because a merge ships to STARLIT users.
