# Security review — status Dec 13, 2026

Source of truth: the Code.gs and site files delivered by Claude (live site was checked Dec 13: it runs the Dec 11 files, sw cache abco-v11 after this update).
GitHub Copilot's review copy was based on those same Dec 11 files; its changes were reviewed, kept where right, and corrected where they broke things.

| # | Finding | Status |
|---|---------|--------|
| 1 | Session token in GET URLs | Fixed: all signed-in reads use POST; GET only serves public config. |
| 2 | Members could change Automation Settings / run the email parser | Fixed: admin check on the server. All other admin actions were already checked server-side; the server never trusts a name or role sent by the browser. |
| 3 | Gmail operators in "Find this project's emails" could search the whole mailbox | Fixed: query always limited to the project's names/customer; typed words are quoted. Admin "Find a bid email" quoted too. |
| 4 | Unsafe link schemes | Fixed: server accepts only https:// without credentials; the site renders anything else as plain text and opens links with noopener noreferrer. |
| 5 | Spreadsheet formula injection | Fixed at every sheet write (site, email sync, imports, reports) and in CSV export. |

Corrections made to Copilot's version
- Moving a bid to Not doing / Completed / back to the board threw an error if its link cell held plain text (5 live bids do). Now the text is kept.
- One bad link in a Pipedrive or CSV import stopped the whole import. Now that link is left out.
- "Find this project's emails" only returned emails the automatic matcher already recognised — the ones people use it to find were hidden. Now it returns everything that mentions the project.
- The typed search was used as one exact phrase; now each word is matched.
- Admin "Find a bid email" still passed Gmail operators through; now quoted.
- A third "Blueprint" theme was added to the theme button without its colours in styles.css; removed until styles exist.

Tests run (copy of the live sheet, real Code.gs): security 24/24, sync 120/121 (the 1 is a test with a fixed date), email 29/29, batch 26/26, Pipedrive 9/9, history 8/8; every page desktop + phone with no errors.
Not testable here: the real Google runtime, deployed permissions, triggers, how Sheets shows the plain-text marker — see SETUP.md "Check after installing".
