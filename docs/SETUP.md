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

## Part 1b: connect Gmail directly (optional)

This is a second way to run Blobby. Instead of the Apps Script, Blobby talks to Gmail itself. You set up a small Google "app" of your own, once. Skip this part if you are happy with Part 1. Blobby uses the Apps Script until you switch (Settings > Gmail directly), so nothing changes by itself.

Google changes its screens from time to time. If a name below does not match what you see, follow Google's current wording. Also read any warning Google shows, especially about "restricted" permissions.

### Create the Google app
1. Go to https://console.cloud.google.com signed in as your Gmail account. Accept the terms if asked.
2. Click the project picker at the top, then **New project**. Name it (for example "Blobby") and click **Create**. Make sure it is the selected project.
3. Open **APIs & Services > Library**, search for **Gmail API**, open it and click **Enable**.
4. Open **APIs & Services > OAuth consent screen** (Google may call it **Google Auth Platform**). Choose **External** and click **Create** or **Get started**. Fill in the app name (for example "Blobby"), your email as support email and as developer contact. Save.
5. On the **Data Access** (or **Scopes**) step, click **Add or remove scopes** and add `https://www.googleapis.com/auth/gmail.modify`. Save.
6. **Test users**: while the app is in "Testing" it only works for people on the test users list, and Google ends the sign-in after 7 days. Avoid this by publishing (next step). If you stay in Testing, add your own Gmail address as a test user and expect to connect again every week.
7. On the consent screen page, click **Publish app** (or **Make external / In production**) and confirm. The status should read **In production**. You do not need to send it for verification. It stays "unverified", which is fine for one person.
8. Open **APIs & Services > Credentials > Create credentials > OAuth client ID**. For **Application type** choose **Desktop app**. Name it "Blobby" and click **Create**.
9. Google shows a **Client ID** and a **Client secret**. Copy both somewhere private, for example a password manager. Do not put them in GitHub, an email or a chat.

### Connect Blobby
1. Open Blobby's Settings (the gear). Under the Gmail section, paste the **Client ID** and the **Client secret**.
2. Choose **Gmail directly** and click **Save**.
3. Click **Connect Gmail**. Your browser opens a Google page.
4. Choose your account. Google shows **"Google hasn't verified this app"**. This is expected, because it is your own app. Click **Advanced**, then **Go to Blobby (unsafe)**, then **Continue** or **Allow**. You see this warning once.
5. The page says you can close the tab. Go back to Blobby. Settings now says **Connected as** and your address.
6. Press **Preview what I'd sort** first. Nothing moves until you press Sort and say yes.

### Good to know
- The permission Google asks for (`gmail.modify`) is described broadly. Technically it would allow deleting mail. Blobby's safety rests on its code: it only adds one of its four `ai-` labels and takes mail out of the Inbox, and a test fails if any delete, spam, send or unsubscribe call is ever added. You can read the code.
- Keep 2-step login on for your Google account.
- Blobby stores the client ID, secret and sign-in on your PC, encrypted by Windows, tied to your Windows user. If Windows does not allow that, Blobby says so and saves nothing.
- The two ways keep separate logs. Undo only puts back moves made by the way that is switched on.
- An app "in production, unverified" is limited to 100 users. That is far more than you need.

### Disconnect and revoke
- In Blobby's Settings press **Disconnect**. Blobby tells Google to cancel its access and deletes the sign-in from your PC. Tick "Forget the client ID and secret too" to remove those as well.
- To check, or if Blobby is gone, open https://myaccount.google.com/permissions, pick Blobby and choose **Delete all connections** (or **Remove access**).
- To remove the app entirely, delete the project in the Google Cloud console.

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
