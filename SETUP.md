# ABCO Glazing team website — go-live guide (Dec 8, 2026)

How it fits together
- Google Sheet (the "Copy of Estimation Projects - Spreadsheet Links") = all the data.
- Google Apps Script (Code.gs, inside that sheet) = the back end. It reads/writes the sheet, Drive, Gmail and sends emails.
- GitHub Pages (the 13 website files) = what people open in the browser. It talks to Apps Script.
Nothing is copied or frozen: every page load reads the sheet live, and every change on the site is written straight back.

Files in this folder
- apps-script/Code.gs → goes into Apps Script (not on GitHub Pages)
- index.html, login.html, estimation.html, pm.html, calendar.html, tracking.html, files.html,
  users.html, app.js, styles.css, config.js, logo.webp, logo-light.webp → go on GitHub (13 files)

What changed in the copy (already done, Dec 8)
- The three canvas tabs and the Home tab are deleted — the website replaces them. Backup tabs and
  Website Spec are hidden. Restore anything from File → Version history if ever needed.
- New "Activity Log" tab: every action on the site (new bid, stage move, proposal sent, won, project
  update, task done, file added) is written there with who/when/$ — Tracking is built from it.
- Priority List W:Z = Proposal Amount, Created, Stage Since, Outcome.
- Project Management 1 J:M = Source Deal, Started, Stage Since, Last Update.
- Reminders N = Done Note (what the person wrote when they ticked a task off).
- New "Notifications" tab: the bell on the site. Task given to you → you get a notification + email.
  Task you gave is done → you get a notification + email with their note.
- Automation Settings: NOTIFY_BY_EMAIL (TRUE/FALSE) and SITE_URL (paste the GitHub Pages link
  here once it's live, so the notification emails link straight to the site).
- Drive: files go into ABCO GLAZING HUB › Takeoffs / Quotes / Invoice / Drawings & Specs /
  Proposals / Contracts / Shop Drawings & Submittals / Site Photos / Emails › <project name>.
  Your existing Takeoffs, Quotes and Invoice folders are used as they are.
  Please don't rename or move these columns — the website reads them by position.

------------------------------------------------------------------------------------------
## Step 0 — Decide which sheet is "the" sheet (do this first)
The website is built on the COPY. Anything typed into the ORIGINAL will not show on the site.
Recommended: make the copy the team's main sheet — rename it (e.g. "ABCO Team Data"), share it with
the team (Editor), and stop editing the original. Keep the original as a read-only archive.

## Step 1 — Back end (Apps Script) — done by Amir, in the copy
1. Open the copy → Extensions → Apps Script.
2. Click Code.gs, select all, delete, paste the whole new apps-script/Code.gs → Save (disk icon).
3. Check the tabs exist (they do already): Users, Reminders, Automation Settings, Deal Files, Deal Emails.
   Also: Activity Log. Users has the whole team; Amir and Raffey are Admin.
4. In the function dropdown pick `selfTest` → Run → "Review permissions" → choose amir@abcoglazing.com
   → Allow (Sheets, Drive, Gmail, send email, external requests). Open "Execution log": you should see
   ~141 deals, ~22 with a link, and the user list.
5. Pick `setupTriggers` → Run (once). This turns on: email parser every hour, daily 7am digest,
   email sync. Each only works when its switch is TRUE in Automation Settings.
6. Deploy → New deployment → gear ⚙ → Web app
   - Execute as: Me (amir@abcoglazing.com)
   - Who has access: Anyone
   → Deploy → copy the Web app URL (ends in /exec).
7. Drive: the site files everything inside the shared folder
   https://drive.google.com/drive/folders/1QElsbn3pGXe9NQiygtjWZ_BnwVcGN5Di
   ("ABCO GLAZING HUB", owned by Amir — Automation Settings → DRIVE_ROOT_FOLDER_ID).
   IMPORTANT: that folder is currently shared "Anyone with the link can EDIT". Change it to
   "abcoglazing.com — Editor" (Share → General access) so only the team can open deal files.
8. Gmail: create the label ABCO-Projects in Amir's Gmail and a filter that adds it to project emails
   (vendors, GCs). Sub-labels like ABCO-Projects/Edgewater force an email onto one project.

Sign-in codes, task invites and calendar invites are sent from Amir's Gmail (limit ~1,500 emails/day).

## Step 2 — Website (GitHub Pages)
1. github.com → sign in (create a free account for the company if needed) → New repository
   → name: abco-glazing-hub → Public → Create.
2. "uploading an existing file" → drag in the 13 website files listed above → Commit changes.
3. Open config.js in GitHub → pencil (Edit) → replace PASTE_YOUR_WEB_APP_URL_HERE with the /exec URL
   from Step 1.6 → Commit changes.
4. Settings → Pages → Source: Deploy from a branch → Branch: main, folder / (root) → Save.
   After 1–2 minutes the site is live at https://<your-github-name>.github.io/abco-glazing-hub/
   (Public is fine: no password or customer data is in these files; data only comes through
   Apps Script after someone on the Users tab signs in.)
5. Optional own address (e.g. team.abcoglazing.com): Settings → Pages → Custom domain, then add the
   CNAME record GitHub shows at your domain host.

## Step 3 — Test (10 minutes)
- Open the site → enter amir@abcoglazing.com → code arrives by email → you are in.
- Estimation: 141 active, 70 proposals sent. Click each tile: the board filters.
- Drag a test card one column and back → two "Changed" rows in Team Notes Log.
- Open a deal → Files & emails → Open Drive folder → opens inside the shared ABCO folder.
- Assign yourself a task with a time → the invite arrives in your email.
- Project Management → Rhode Island is in Closeout. Email & Notes Parser → Check emails now.
- Estimation → open a deal → "🏆 Won → Project Management" (or drag the card onto the green
  "Won the job?" strip) → it appears on Project Management with a "Won from Estimation" chip, and its
  Drive folder moves under Project Management.
- What to do next (Hub, and a tab on both boards) → shows a ranked to-do list.
- Tracking → Estimation / Project Management / Team views show what you just did.
- Files → upload a test file into a project's "Contract" folder → it shows in the list and in Drive.
- Team access (Amir/Raffey only): add/edit a person.
Then send the link to the team. The canvases are already removed from the copy; the original sheet
stays as a read-only archive. If the ORIGINAL sheet still runs its own email parser, switch it off so
emails aren't processed twice.

## Step 4 — Optional "Sign in with Google" button
1. console.cloud.google.com → APIs & Services → Credentials → Create credentials → OAuth client ID
   → Web application → Authorized JavaScript origins: https://<your-github-name>.github.io → Create.
2. Copy the Client ID → Apps Script → Project Settings → Script Properties → Add:
   GOOGLE_CLIENT_ID = that ID. The sign-in page then shows a Google button.

------------------------------------------------------------------------------------------
## Making changes later (it is not static)

Day-to-day data — no code at all
- Deals, projects, notes, tasks: on the website or straight in the sheet (Refresh shows sheet edits).
- Who can sign in, roles: Team access page (Amir/Raffey) or the Users tab.
- Team roles & duties: Team access page → Team roles & duties, or the Team tab.
- Automations (follow-ups, digest, parser on/off, Gmail label, Drive folder): Automation Settings tab
  or the switches on the site.
- Vendor list, High Priority rule (3 days, Joe/Eli/Efraim): config.js on GitHub (edit → commit).

Website look / pages (HTML, CSS, JS) — on GitHub
- Open the file on GitHub → pencil → change → Commit. Live in about a minute (hard-refresh: Ctrl+F5).
- Bigger edits: GitHub Desktop (free app) → clone the repo → edit locally → Commit → Push.

Back end (Code.gs) — in Apps Script
- Edit → Save → Deploy → Manage deployments → pencil on the existing deployment → Version: New version
  → Deploy. The URL stays the same. (If you skip "New version", the site keeps running the old code.)
- Keep GitHub in sync: also paste the new Code.gs into apps-script/Code.gs in the repo, so the repo
  always has the latest of everything (history + backup).

Asking Claude for changes
- Say what you want; you get the changed files back. Upload them to GitHub (and paste Code.gs into
  Apps Script + New version if it changed). Nothing else to redo.
