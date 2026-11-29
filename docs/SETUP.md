# Blobby setup (Windows 11), about 15 minutes, once

Blobby has two parts: a Google Apps Script that does the sorting inside your Gmail account (no AI, no cost), and a small desktop app that shows Blobby and has the buttons.

## Part 1: the sorting script
1. Go to https://script.google.com while signed in as your Gmail account. Click **New project**.
2. Delete the sample code and paste in the whole of `apps-script/Code.gs`.
3. Near the top, change `SECRET` to a long phrase only you know (for example three random words and some numbers). Keep a copy of it.
4. Click **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy**.
5. Google asks you to authorize. Choose your account. If it says "Google hasn't verified this app", click **Advanced > Go to (project) (unsafe)**. This is your own script. Click Allow.
6. Copy the **Web app URL** (ends in `/exec`).

Notes on safety:
- The script can only be used by someone who has both the URL and your secret.
- Google describes the Gmail permission broadly ("read, compose, send and delete"). The code only ever adds a label and archives, and you can read it in `Code.gs`: it has no delete, spam, unsubscribe or send calls.
- A spreadsheet called "Blobby move log" is created in your Google Drive on the first sort. It records every move and powers Undo.

## Part 2: the desktop app
1. Install Node.js (the LTS version) from https://nodejs.org if you don't have it.
2. Copy the `desktop-app` folder anywhere (for example `C:\Users\Gary\workspace\email-assist\blobby\desktop-app`).
3. Double-click `Start-Blobby.bat`. The first run installs what it needs (a minute or two).
4. Blobby appears at the bottom right. Paste the Web app URL and your secret into the settings box and click Save.

## Using Blobby
- **Preview what I'd sort**: shows counts and examples. Changes nothing.
- **Sort my inbox**: shows the preview, then asks "Go ahead?". Nothing moves until you click Yes.
- **Undo last sort**: puts the last batch back in your Inbox.
- Each run looks at up to 100 inbox emails, so click again if more remain.
- Drag Blobby by his body to move him. The `–` minimises and `×` closes him.

## What gets sorted
Same rules as our rules doc (`gmail/filter-rules-draft.md`): people you've replied to, starred mail, bills, receipts, banking, security, government, cex.io, AGL bills, Booking.com stays and Medibank account mail all stay in your Inbox. Unrecognised newsletters go to ai-to-review. Unrecognised personal mail stays in your Inbox. To change rules, edit the lists near the top of `Code.gs`, save, and redeploy (**Deploy > Manage deployments > edit > New version**).

## Check the rules still pass
`node test/test-rules.js` runs 43 example emails through the rules without touching Gmail.
