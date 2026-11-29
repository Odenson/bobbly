# How to release a new version of Blobby

Plain-language steps. You do not need to be a developer.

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
- **After that:** an installed Blobby checks for new releases every few hours, downloads quietly, says "Version x is ready", and installs when you next close him. No rebuild, no Node.js needed.
- Blobby started with `Start-Blobby.bat` does not auto-update. That is the developer way. Use the installer.

## The sorting script (Code.gs) is separate
Auto-update only covers the desktop app. `Code.gs` lives in your Google account, so after a rule change:
1. Open your project at script.google.com and paste in the new `apps-script/Code.gs`.
2. **Keep your own secret**: re-enter your `SECRET` phrase on the line near the top (the repo copy only has a placeholder).
3. **Deploy > Manage deployments > pencil icon > Version: New version > Deploy.** Editing the existing deployment keeps the same web app link, so Blobby's settings still work. Do not choose "New deployment", it creates a different link.

Release notes should say when a version also needs a new Code.gs.

## Where your private values go
- The Apps Script web app link and secret: Google (the `SECRET` line) and Blobby's settings box. Never in GitHub.
