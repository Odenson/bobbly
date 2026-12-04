---
name: release-blobby
description: Release a new version of Blobby (Odenson/bobbly): bump version, tag, check the GitHub build, and remind about the Code.gs deploy. Use when Gary says /release-blobby or asks to release Blobby.
---

# Release Blobby

Blobby is Gary's Windows desktop email helper: an Electron app plus a Google Apps Script backend (Code.gs), in the GitHub repo Odenson/bobbly. The full steps are in `docs/RELEASING.md` in the repo; follow that file if it differs from this one.

Argument: an optional version (e.g. `1.2.0`) or `patch` / `minor` / `major`. Default is `patch`.

## Steps

1. **Check the state.** Make sure main is up to date and there are no open, unmerged changes meant for this release. Run the sorting-rule tests (`node test/test-rules.js` or the npm test script). Stop and tell Gary if they fail.
2. **Pick the version.** Read the current version from `desktop-app/package.json` and the latest `v*` tag. Work out the new version from the argument.
3. **Summarise the changes.** List the merged PRs and commits since the last tag, in plain language.
4. **Confirm with Gary.** Show the new version and change summary, and wait for his yes before tagging. Releasing pushes to GitHub and auto-updates his installed Blobby.
5. **Bump and tag.** Update the version in `desktop-app/package.json`, commit `Release vX.Y.Z` on main, create tag `vX.Y.Z` and push the commit and the tag.
6. **Watch the build.** Use `gh run watch` (or `gh run list`) on the release workflow. When it passes, check that the GitHub Release has the Windows installer attached, and add the change summary as release notes. If it fails, read the log, fix it in a PR and tell Gary.
7. **Code.gs reminder.** If `apps-script/Code.gs` changed since the last tag, tell Gary to paste the new code into Apps Script, keep his own SECRET, then Deploy > Manage deployments > pencil > New version. That keeps the same web app link.
8. **Report.** In one or two lines: the version, the Release link, whether Code.gs needs redeploying, and that installed Blobby will update itself when he next closes it.

## Rules

- Never commit the real SECRET or the web app URL. Code.gs keeps the CHANGE-ME placeholder.
- Never commit built zips or node_modules.
- Never retag or delete an existing release; bump to a new version instead.
