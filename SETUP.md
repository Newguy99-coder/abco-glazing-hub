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

## Dec 11 — faster chat
- Opening chat no longer reads the whole bid list and PM list each time; project names for # come from the cached board data.
- Chat messages are kept in the server cache until someone sends or removes a message.
- Sending a message doesn't wait behind other saves or the email sync any more, and your message shows straight away (faded until it's saved).
- Rooms you already opened this visit show at once when you go back to them, then refresh.
- Sign-in checks no longer read the Users tab on every request (kept 10 minutes; any admin change refreshes it).
To install: paste the new Code.gs → Deploy → Manage deployments → Edit → New version. Upload app.js, chat.html and sw.js to GitHub.

## Dec 11 — remove lines from a project's history
- In any bid or project pop-up, "History & team chat" now has a small ✕ on lines you can remove (it shows when you point at the line).
- Everyone can remove their own notes, "Changed" lines, PM updates and chat messages. Admins (Amir, Raffey) can remove anyone's, and can also unlink a wrongly linked email.
- Pipedrive history and tasks can't be removed this way (tasks have their own Done / delete).
- Every removal is logged — it shows in Tracking → Who did what as "Removed from history", with what was removed.

## Dec 13 — security update (from the GitHub Copilot review, checked and corrected)
What changed
- Sign-in tokens are no longer put in web addresses: every page now loads its data with POST. Only the public "config" check still uses GET.
- Admin-only on the server: Automation Settings, Run email parser, Find a bid email, Users, Import, Clean up old bids.
- "Find this project's emails" only ever searches emails that mention that project (or come from its customer). Typed words narrow it further; Gmail operators like from: or in:sent are treated as plain words.
- Nothing typed on the site or arriving by email can become a spreadsheet formula (=, +, -, @ at the start are stored as plain text). CSV exports are protected the same way.
- Links must be https:// with no password in them. Old text already sitting in a link cell (e.g. "Elizabeth-Linden") is kept and never blocks moving a bid.

Install — do both parts back-to-back (5 minutes), the old site and new back end don't talk to each other:
1. Apps Script: paste Code.gs → Save → Deploy → Manage deployments → ✏️ → New version → Deploy.
2. GitHub: upload app.js, estimation.html, pm.html, files.html, sw.js (or the whole folder; never config.js).
3. Everyone: close the site/app and open it again.

Check after installing (needs the real Google account, can't be tested here)
- Sign in, open Hub, Estimation, PM, Chat, Tracking: everything loads.
- As a member (not admin): Automation Settings won't save ("Only an admin can do that").
- Add a note that starts with =SUM(1,2): the Team Notes Log shows the text, not 3.
- In a bid's "Find this project's emails", search kawneer: only that project's emails show.
- Add a link starting with http:// → refused; https://drive.google.com/… → works.
- Dec 13 (later): pages now always ask GitHub for the newest app.js / styles.css (app.js?v=12, service worker abco-v12), so an update shows on the first open instead of needing a refresh. Next time any of these change, raise the number (v=13) in every .html and in sw.js.

## Dec 16 — Team tracking, chat updates linked to projects, files in chat, Thursday team report
- Tracking opens on **Team**: numbers vs last period, one card per person (what they did, projects they worked on, latest updates, bids/jobs/tasks on their plate, 7-day activity strip), "What the team is working on", and 12-week / 6-month trends. Day / Week (Thu→Wed) / Month / Quarter.
- Chat updates count as work. A message in Everyone / Estimation / PM that names a project ("Best Buy Milford", "3 Whitney", "Jones Westbrook") is linked to it — it shows under the message ("↳ project"), in the project's history, on the person's card and in the reports. Two projects that fit equally are never guessed. Typing a project name shows "Link … to …?" (one click, optional).
- Quick starts above the chat box: Working on · Done · Waiting on (optional).
- 📎 in every chat box (and drag & drop / paste a screenshot). The file goes to the project's Drive folder, its Files list and history; "Save to project" is filled in from the message. No project → ABCO GLAZING HUB / Team chat files. Files in a direct message are shared only with the two people. 35 MB per file.
- **Team weekly report** for Joe and Eli: every Thursday 7 AM Eastern (made together with the bid report), Thursday → Wednesday. Tracking → Team report (Print / save as PDF), sheet tab "Team Weekly Report", and "Team Report History". Admins can click "Make it now" any time.
Install: paste Code.gs → Deploy → New version; upload all .html, app.js, styles.css, sw.js to GitHub; then run setupTriggers once (no change needed if already set — the Thursday trigger already calls it). Ctrl+Shift+R once.
- Dec 16 (later): Team report is now laid out as a clean document (logo, sections, one card per person). "Print / save as PDF" prints only the report, with a footer on every page (ABCO Glazing · Team Weekly Report · week · site link) and page numbers. In Chrome's print window untick "Headers and footers" once so the browser's own date/URL line doesn't print too. The same message posted twice and duplicate tasks show once; only team members / site users are listed.
- Dec 16 (later): Tracking tabs are now Team · Activity · Estimating · Projects · Email replies · Project history · Team report. "Tasks" is now a section of Team (tasks by person + overdue tasks); "Who did what" is renamed Activity, "Project log" is Project history. "+N more" on a person's card opens the full list of projects they worked on. The Team report has a new look: dark header band, key numbers with ▲▼ vs last week, a bar for each person's actions, a card per person with their numbers, coloured "days since update" badges, and Needs attention grouped by person.

## Dec 16 (later) — welcome screen, fuller report, slimmer Hub
- **Welcome screen:** "Hi NAME — Let's lock in." with the ABCO logo, once per browser session (not on the login page). Click or any key skips it; it lasts under 2 seconds.
- **Team Weekly Report:** more space between sections; new "Bids & jobs this week" section (proposals sent, won, completed, new bids, not doing). Long lists are capped so the PDF stays at 5 pages or less, even for a very busy week.
- **Hub:** "Team notes" is now "Latest updates" (team chat updates from the last 2 weeks, with the projects they name and any files). New "Team report" tab. The Team tasks table is now a one-line "Team today" strip (tap a person to open their Tracking activity). "Old bids to clean up" is one line until you press Review.
- Welcome screen is personal: greeting by time of day, the person's first name, a line for their team (Estimation / Project Management / others) and the day (Monday, Thursday report day, Friday, weekends), and the date. It changes day to day and differs between people.
- Version bumped to v18 (sw abco-v18, ?v=18). Code.gs changed — paste it and Deploy → New version.

## Dec 16 — project chats: hide / delete, slimmer list scrollbar (v19)
- Hover a project chat in the list and press ✕, or open it and press **Hide**: it leaves *your* list only, and comes back if someone writes in it.
- **🗑 Delete chat** (admins, or whoever wrote every message in it): removes the whole project chat for everyone. Rows are only marked removed in the Team Chat tab (column I), and files saved to the project stay in its Drive folder.
- The chat list scrollbar is thin and no longer crowds the names.
- Code.gs changed (chatHide, chatDeleteChannel) — paste it and Deploy → New version.

## Dec 16 — "Proposals sent this month" fix (v20)
- Why it showed 0: the tile counts "sent" entries in the Activity Log, and those were only written when a bid was marked sent **on the site**. The team marks bids sent straight in the Priority List (column B tick or column T stage), so nothing was logged. Also, the Hub only loaded the last 14 days of activity.
- Fix: the sheet edit trigger (`onEdit`, which already turned names typed in the sheet into New Leads) now also logs sheet edits to column B (Proposal Sent tick) and column T (Pipeline Stage) to the Activity Log, with who did it, and stamps Stage Since (column Y). Nothing to install — it runs as soon as the new Code.gs is saved.
- The Hub now loads activity from the 1st of the month. Bids marked sent in the sheet before this fix are counted by Stage Since, or by their bid due date if that is all there is (hover the tile to see the split).

## Dec 18 — Proposal Sent works like Pipedrive (v21)
- Moving a card to **Proposal Sent**, ticking the card's "Proposal sent" box, or picking the stage in the details all do the same thing: stage = Proposal Sent, the box is ticked, it is logged as sent (counts on the Hub, Tracking and reports).
- The amount is required. If the bid has no amount, a box asks for it before the move; Cancel leaves the card where it was. The back end refuses it too, so it can't be skipped.
- In the sheet: setting Pipeline Stage to Proposal Sent also ticks column B; if the amount is empty, the amount cell gets a note to fill it in (a sheet edit can't be blocked).
