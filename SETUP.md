# ABCO Glazing team site — how it fits together

Google Sheet (copy)  ← the data (bids, projects, tasks, chat, notes)
Apps Script (Code.gs) ← the back end that reads/writes the sheet, Gmail and Drive
GitHub Pages          ← the website people open (and the phone app)
Drive: ABCO GLAZING HUB › Takeoffs / Quotes / Invoice / … › project  ← the files

## Updating (every time you get new files from Claude)
1. Apps Script: Extensions → Apps Script → Code.gs → select all, delete, paste new code → Save.
   If a new permission is asked for, run selfTest once and click Allow.
   Deploy → Manage deployments → ✏️ → Version: New version → Deploy. (Link stays the same.)
2. GitHub: repository → Add file → Upload files → drag in the new website files → Commit changes.
   Never upload config.js again (yours holds the back-end link).
3. Phones: close the site/app and open it again.

## Website files on GitHub
index.html, lite.html, chat.html, estimation.html, pm.html, calendar.html, tracking.html, files.html,
users.html, login.html, app.js, styles.css, sw.js, manifest.webmanifest, config.js,
logo.webp, logo-light.webp, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png

## Sheet tabs the site uses (don't rename or move their columns)
Priority List, Project Management 1, Completed, Red/Not working, Team, Users, Reminders, Notifications,
Team Chat, Team Notes Log, Project Management Updates, Activity Log, Deal Files, Deal Emails, Automation Settings.

## Reminders tab columns
A–N as before, O = Calendar Invite (TRUE when a calendar invite went out; Google Calendar then does the before-due reminder).

## Optional switches (Automation Settings tab)
NOTIFY_BY_EMAIL, SITE_URL (your GitHub Pages link), EMAIL_PARSER_ON, EMAIL_PARSER_READ_INBOX, DAILY_DIGEST.
Screenshots of bid emails: Apps Script → Services (+) → Drive API → Add.

## The phone app
Open the site on the phone → tap your name → "📱 Lite app" or "Add to home screen".
iPhone: Safari → Share → Add to Home Screen. Android: Chrome ⋮ → Install app.

## Notifications (per device)
Bell → "Turn on pop-up notifications for this device" → Allow. Pop-ups for tasks, finished tasks, @mentions,
DMs, chat messages, notes on your projects, tasks due soon / overdue, bids due tomorrow / today / passed.
Each pops up once. Tap your name → Chat pop-ups to limit chat to @mentions and DMs.

## Email: 6-month back-fill and connecting more inboxes (Dec 10)

Run these in Apps Script (Extensions → Apps Script), choosing the function from the dropdown next to ▶ Run.
Each person runs them **signed in as themselves**: Google only lets a script read the mailbox of the person who runs it.

- `backfillMyInbox` — once per person (Amir, Jessica…). Links every project email from the last 6 months
  (inbox, archive and sent). It only links emails; it never changes stages. Big mailboxes keep going on their own
  every minute until done. `backfillStatus` shows progress.
- `connectMyInbox` — once per person other than Amir, so the hourly check reads their inbox too.
  (Amir's inbox is already read.) `disconnectMyInbox` stops it.

After that the hourly check also: links new emails, finds older emails for any project added since the last check,
and keeps the "Waiting on our reply" list (Hub) and reply times (Tracking) up to date. Nothing pops up for replies.

## Dec 10 batch: Pipedrive, hand-offs, PM folders, export/import, housekeeping
- **Before anything big:** File → Make a copy of the sheet.
- **Pipedrive import (once):** put `ABCO Pipedrive import.json` anywhere in your Drive → Apps Script → run `importPipedrive`. Safe to run twice (it skips what's in). 2024 deals are left out; bring them in later with Import.
- **Triggers:** run `setupTriggers` once more → adds the weekly backup (Sunday 2am, Drive › ABCO Backups, last 8 kept) and the yearly archive (runs in January).
- **Backup now:** run `weeklyBackup` once to see it work.
- **Archive:** `archiveOld` moves Not doing / Completed / PM Finished older than 12 months, old emails of finished projects, and log rows older than 2 years into a separate "ABCO Archive" sheet. Nothing is deleted. It runs by itself each January.
- **PM files:** new Drive folder `ABCO PROJECT MANAGEMENT / <project> / Contracts, Shop Drawings & Submittals, Orders & Deliveries, Site Photos, Invoice, Emails`. Made the first time someone opens/uploads. Won bids get a "Bid files (from Estimation)" folder with shortcuts. Share the ABCO PROJECT MANAGEMENT folder with abcoglazing.com.
- **Uploads:** 35 MB per file, 50 MB per upload. Bigger → "Open the project's Drive folder" button.
- **Export / Import:** top of Estimation and PM. Export = everyone; Import (CSV) = admins, with a check-first preview (Add / Fill in / Skip). Max 500 rows at a time.

## Weekly report (Dec 10)
- Made by itself every **Thursday at 7 AM Eastern**, for the 7 days that just ended (**Thursday → Wednesday**). Written as plain values, so it's final and doesn't change later.
- Each week's headline numbers are added to the **Weekly Report History** tab.
- Run `weeklyReportNow` any time to see "so far this week". Run `setupTriggers` once to switch on the Thursday report.

## Daily report (Dec 10)
- Made by itself **every day at 7 AM Eastern** for **yesterday**, on the **Daily Report** tab and the Hub (Daily report tab next to Weekly report).
- Covers: at a glance numbers, what each person did (with details), proposals sent, new bids, won / Not doing, bids due today, PM updates logged, PM jobs with no update for 7+ days.
- Run `dailyReport` to remake yesterday's, `dailyReportToday` for "so far today". `setupTriggers` switches on the 7 AM timer.
