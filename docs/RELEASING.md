# How to release a new version of Blobby

Plain-language steps. You do not need to be a developer.

## Two paths
| What changed | How it goes live |
|---|---|
| **Look only** (`index.html`, `renderer.js`, `panel.html`, `panel.js`) | Merge the pull request to `main`. The "Publish UI" workflow runs the tests, then publishes the new look to the `ui-published` branch. Installed Blobbys fetch it within 4 hours (or at next start), check it, and say "I've got a fresh look." No installer, no restart. |
| **App code** (`main.js`, `preload.js`, the Gmail modules `google-auth.js`, `gmail-client.js`, `classify.js`, `sorter.js`, `move-log.js`, anything else in `desktop-app/`) | Tagged release, as below. A look alone cannot carry app code. |

The first publish creates the `ui-published` branch. Check it exists, is public and is not protected against the Actions push.

**Roll back a look:** revert the commit on `main`. The revert publishes a new folder with the old files. Do not re-run an old "Publish UI" run: it points `latest.json` back at that run's older version.

If a new look needs an app feature the installed app lacks, Blobby keeps his current look and says "There's a newer look, but I need an app update first." Release the app.

## The idea
Every version of Blobby has a number like `1.0.1`. When we are happy with a change, we give it the next number. GitHub then builds the Windows installer for us and posts it on the repo's **Releases** page. Blobby on your PC checks that page and updates itself.

## Releasing (about 5 minutes)
1. Changes are made on a branch and arrive as a **pull request**. Check the green tick (the sorting-rule tests passed) and click **Merge**.
2. Pick the next number. Small fix: `1.0.0` to `1.0.1`. New feature: `1.0.0` to `1.1.0`.
3. Ask Claude "release 1.0.1". Claude updates the number in `desktop-app/package.json` in a small pull request. Merge it.
4. On GitHub: **Releases > Draft a new release > Choose a tag**, type `v1.0.1` (a `v` then the number), choose "Create new tag on publish", and click **Publish release**.
   (Or Claude can push the tag for you if you say so.)
5. Open the **Actions** tab. A run called "Release Blobby" starts. After about 5 to 8 minutes it finishes and the installer `Blobby-Setup-1.0.1.exe` appears on the release.
   If the run is red, tell Claude. The usual cause is the tag number not matching `package.json`.

## Getting the update on your PC
- **First time:** download `Blobby-Setup-x.y.z.exe` from the Releases page and run it. (Windows may warn that the app is unsigned. Click More info > Run anyway. This is your own app.)
- **After that:** an installed Blobby checks for new releases at start and every 4 hours, downloads quietly, says "Version x is ready", and shows a **Restart to update** button near him. Press it to install now, or ignore it and the update installs when you next close him. No rebuild, no Node.js needed.
- Blobby started with `Start-Blobby.bat` does not auto-update. That is the developer way. Use the installer.

## The sorting script (Code.gs) is separate
Auto-update only covers the desktop app. `Code.gs` lives in your Google account, so after a rule change:
1. Open your project at script.google.com and paste in the new `apps-script/Code.gs`.
2. **Keep your own secret**: re-enter your `SECRET` phrase on the line near the top (the repo copy only has a placeholder).
3. **Deploy > Manage deployments > pencil icon > Version: New version > Deploy.** Editing the existing deployment keeps the same web app link, so Blobby's settings still work. Do not choose "New deployment", it creates a different link.

Release notes should say when a version also needs a new Code.gs.

**Script-out-of-date warning:** every reply from `Code.gs` carries `SCRIPT_VERSION`. If it is lower than the version Blobby expects, he says once per session: "My Google script is out of date. Redeploy it as in RELEASING.md." Actions still work. Redeploy with the steps above.

**Bumping `SCRIPT_VERSION`** (done when `Code.gs` behaviour changes) makes every PC show this warning until the new `Code.gs` is redeployed. Bump it only when you are ready to redeploy. Merging a `Code.gs` change also publishes a new UI folder, since the expected version travels in its manifest.

**Rollout order for v1.1.0:** release v1.1.0 first, and deploy the new `Code.gs` once (`SCRIPT_VERSION = 1`).

**Rollout order for apiLevel 4 (Gmail directly, app 1.3.0):**
1. Merge to `main` once the tests are green. "Publish UI" publishes a level-4 look at once. Installed older apps (level 3) say once "There's a newer look, but I need an app update first." and keep their old look (REQ-082).
2. Tag the installer release (`v1.3.0`) right away, so the gap is short. Installed apps update, clear the cache and fetch the level-4 look.
3. 1.3.0 contains app code (the direct Gmail engine in the main process), so it needs this tagged release. A UI merge alone is not enough.
4. 1.3.0 also upgrades Electron (from 33 to 45) and electron-builder, because Electron 33 is no longer supported and the app now stores a Google sign-in. Before you call it done, install `Blobby-Setup-1.3.0.exe` on your PC and check: the installer runs, Blobby starts and shows the new Settings, and Settings reports 1.3.0.
5. The new engine ships switched off. Blobby keeps using the Apps Script until you choose "Gmail directly" in Settings, so updating cannot change how your mail is sorted. Follow `docs/SETUP.md` Part 1b to turn it on.
6. `Code.gs` is not changed, so no Apps Script redeploy and `SCRIPT_VERSION` stays as is.
7. Rollback: revert the commit on `main` (see "Roll back a look"). Do not re-run an old "Publish UI" run. A bad app release is fixed by tagging a newer version.

**Earlier rollout (apiLevel 3, app 1.2.0):** same pattern, Settings upgrades. The clearer secret messages in `Code.gs` needed a manual redeploy.

## Where your private values go
- The Apps Script web app link and secret: Google (the `SECRET` line) and Blobby's settings box. Never in GitHub.
- The Google client ID, client secret and sign-in for the direct engine: Google Cloud console and Blobby's settings box (stored encrypted on your PC). Never in GitHub.
