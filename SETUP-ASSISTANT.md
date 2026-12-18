# Amir: the ABCO project assistant

*Part 1 is for the whole team. Part 2 is setup, for whoever installs it.*

Amir is a chat bubble in the bottom-right corner of every signed-in page on the ABCO team site.
It reads and changes **tasks** (the Reminders tab) and reads **projects** (Project Management 1 and Priority List).

## Part 1: How to use Amir (for the team)

Amir is the little robot in the **bottom-right corner** of every page (on the phone app it sits just above the bottom tabs). Tap it to open, tap ✕ or press Esc to close. Type like you'd text a coworker.

**Quick buttons** when he opens: *Today's priorities* · *Overdue tasks* · *Add a new task* · *Summarize my week*.

**Ask him things**
- "What's due today?" / "What's due tomorrow?"
- "What's overdue?" (yours, plus tasks you gave others that are late)
- "Summarize my week" (what you finished, what's coming, your jobs and bids)
- "How is Rhode Island going?" (stage, PM, GC, next actions, latest note, open tasks)
- "Show my tasks" · "What did I give to others?" · "My projects"
- "Team workload" · "Bids due this week"
- "How do I upload a file?" (also: bids, PM board, chat, calendar, notifications, phone app)

**Have him do things.** He always shows you a card first, and nothing changes until you tap the button.
- **Add a task:** "Remind me to call the GC tomorrow at 2pm", or "Add a task for Eli to send submittals on Ohana by Monday". He picks up the date, time, person, project, and "urgent".
- **Finish a task:** "Mark the closeout binder task done", or tap **✓ Done** next to any task he lists.
- **Move a due date:** "Move the glass order task to Friday"
- **Cancel a task:** "Cancel the insurance task"

If several tasks match, he shows them and you tap the right one.

**Dates he understands:** today, tomorrow, Friday, next Friday, next week, end of week, in 3 days, 12/22, Dec 22, plus times like 2pm or 9:30am.

**Good to know**
- You can only change tasks given **to** you or **by** you (admins can change any).
- Whoever gave you a task is notified when you finish it, just like on the site.
- He only talks about ABCO work. Ask him something out of his range and he'll say he's referring it to his human self, and he really does: your question lands in the 🔔 bell of **Amir and Jessica** (whoever is on the list), so one of them can get back to you.
- ⟲ in his header clears the conversation. Your recent chat is kept on this device only.

## Part 2: Setup

### The spec, filled in from the real site

| Spec placeholder | Filled in as |
|---|---|
| Bot name | **Amir** (Robo Amir, the robot version of the real Amir). To rename: change `BOT_NAME_` at the top of Assistant.gs and `'Amir'` near the top of assistant.js |
| Site name | ABCO Glazing team site |
| Avatar | A dark chat-bubble robot head with cyan eyes, smile, ears and antenna (based on the Dec 18 reference logo). He blinks now and then. Logo files: `amir-robot.svg` and `amir-robot-512.png`. He pops in after the page loads, waves, and says "Salaam! Need a hand?" once per visit |
| Frontend | Plain HTML/JS pages on GitHub Pages. The widget is one file, `assistant.js`, loaded after `app.js` |
| Backend | Your existing Apps Script web app (`doPost`). Amir is a new file, `Assistant.gs`, plus one line in Code.gs |
| Task tab and columns | `Reminders`: ID, Created, Created By, Assigned To, Project, Reminder, Due Date, Priority, Status, Repeat, Source, Completed At, Completed By, Done Note, Calendar Invite |
| Project tabs | `Project Management 1` (Project Name, Stage, Updates, PM, Amount, GC, Priority, Next Actions, Notes…) and `Priority List` (bids) |
| AI mode | **Both.** Mode A (rules, free, no key) always runs. Mode B (Gemini) switches on only if you add a key, and only for messages the rules don't understand |

### Look and feel
* Chat text uses the iPhone system font (San Francisco) on iPhone, iPad and Mac. Windows and Android show their own system font, because Apple's font only ships on Apple devices.

### What it does

* Starter buttons: Today's priorities · Overdue tasks · Add a new task · Summarize my week
* Answers: what's due today/tomorrow, what's overdue, my week, my tasks, tasks I gave others, team workload, bids due this week, "How is Rhode Island going?", "How do I upload a file?"
* Changes: add a task (with date, time, person and project), mark done, move the due date, cancel. **Every change shows a confirm card first.** Nothing is written until the person taps the button.
* Off-topic questions get a friendly "I'm just your project helper here…" and the starter buttons.

### Who gets the "out of range" questions
* Automation Settings → **ASSISTANT_REFER_TO** (default `Amir, Jessica`). Admins can change it on the site: **Estimation → Tasks & Alerts → Automation settings**, or in the sheet's Automation Settings tab. Use first names or full names, comma-separated, e.g. `Amir, Jessica, Eli`.
* The row is added automatically the first time anyone opens the assistant.
* These go to the bell only, not email. The person asking is never notified about their own question, the same question isn't sent twice in 6 hours, and each person can send at most 15 a day.

### Safety rules built in

* The person is taken from their sign-in on the server. A name sent by the browser is ignored.
* People can only change tasks given **to** them or **by** them (admins can change any).
* Confirmed changes are checked again on the server before they're written. Text is made formula-safe like the rest of the site.
* No sheet links, script links or keys are sent to the browser. The Gemini key lives only in Script Properties.

### Step by step

#### 1. Apps Script (2 minutes)
1. Open the sheet → **Extensions → Apps Script**.
2. Next to **Files** press **+ → Script**, name it `Assistant`, delete what's in it, and paste all of **Assistant.gs**. Save.
3. Open **Code.gs**. Either paste the whole new Code.gs from this pack (it's the Dec 18 version with the one line added), **or** find this line in `doPost`:
   ```js
   if (b.action === 'chatDelete') return chatDelete_(b, user);
   ```
   and add right under it:
   ```js
   if (b.action === 'assistant') return assistant_(b, user);
   ```
   Save.
4. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy.** The link stays the same, so config.js doesn't change.

#### 2. Website (GitHub)
1. Repository → **Add file → Upload files** → drag in **everything** in the `Upload to GitHub` folder (21 files). Commit.
   * It's the complete site as of Dec 18: the v21 "Proposal Sent" pages, the new Hub top section, the assistant, and the delayed welcome screen. There's no config.js in it, so yours stays.
2. Phones: close the site/app and open it again.

#### 3. Optional: turn on Gemini (Mode B)
1. Get a free key at https://aistudio.google.com/apikey
2. Apps Script → **Project Settings (⚙️) → Script Properties → Add property**: `GEMINI_API_KEY` = your key. Save.
3. Optional: `GEMINI_MODEL` (default `gemini-flash-latest`).
4. The first time, Apps Script may ask for permission to "connect to an external service". Run `selfTest` once in the editor and click Allow.

Notes on Gemini: only the signed-in person's own tasks, their projects and project names are sent, never other people's private tasks or any links. Each person gets up to 40 Gemini replies an hour (change `BOT_GEMINI_PER_HOUR_`). On Google's free tier, Google may use the prompts to improve its products. If that matters for client data, use a paid key or leave Mode B off. Mode A covers all the starter features on its own.

### Check it works
1. Open the site, tap the cyan bubble bottom-right. Amir says hi and tells you what's overdue.
2. Tap **Add a new task**, type `Call the GC tomorrow at 2pm`, tap **Add task**. It shows up on the Calendar and in the bell.
3. Type `mark the call the GC task done` → **✓ Mark done**.
4. Type `who won the game last night` → Amir politely declines.

Amir's changes appear in the Activity Log and task history like any other change (Source = "Amir").
