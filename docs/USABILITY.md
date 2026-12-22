# Testing NoticeGuard with real people

The release gate needs **2 or 3 people** to use the rebuilt app with **no critical issue**. A critical issue is any of these:
- someone leaves with a wrong date or a wrong next step;
- someone can't finish the main task;
- someone is surprised by where their information went.

Allow about 20 minutes a person.

**Scope (owner approval, 2026-12-14):** controlled testing with **synthetic letters only**. Testers use the printed sample letters below, never their own or anyone's real letter. In the hearing request, they type a made-up name.

**Which version they see:** the live site, https://noticeguard-letters.vercel.app, at commit `652c702` (deployed 2026-12-22; the engine frozen at `0642437`). Every page says it is a test version for made-up letters only, not reviewed by a lawyer or a benefits office.

## Who

Aim for variety; even 2 people help:
- someone over 60, or anyone who doesn't use apps much;
- someone who uses only a phone for the internet;
- a Spanish speaker (this also counts toward the Spanish review);
- if possible, a helper: a librarian, a navigator or a caseworker.

## Setup

1. Print the sample letters for the test day ([TESTING.md](TESTING.md), kit 3):
   ```powershell
   cd web
   node scripts/print-letters.mjs --examples --day 2026-12-20
   start print\user-test-letters.html
   ```
   Use the day you test. The deadlines are set relative to it, so they're in the future on that day.
2. Have the live site ready on **the person's own phone** if they're willing (otherwise yours). Use a private or incognito tab, so nothing stays afterwards.
3. Bring this page, or a copy of the observation sheet, to write on.

## Consent (read aloud)

> "Thanks for helping. We're testing a free website that explains letters about food or health benefits. We're testing the website, not you. There are no wrong answers.
>
> The letters are made up. Please don't use any real letter or your real name. When it asks for a name, make one up.
>
> I'll take written notes about what happens on the screen. I won't record audio, video or your screen, and I won't write down your name. You can stop at any time, for any reason, and skip any question.
>
> Please think out loud as you go. I can't help during the tasks, but I'll answer questions afterwards. Is that OK?"

Continue only after a clear yes.

## Tasks

Read each task aloud, and don't point at the screen. Hand over one printed letter at a time.

1. **"SNAP: papers needed".** *"You got this letter in the mail. Use this website to find out what it means and what you need to do."*
   - Let them choose photo, upload or paste.
   - Watch the "Check … things before we start" screen. Do they compare the date with the paper? Do they press **Fix this date** when nothing is wrong?
2. *"What is the last day to do what they ask? Put it on your calendar."*
   - Did they say the right date? (Critical if not.) Did the calendar entry have the right day?
3. *"What papers do they want from you? Who would you call with a question?"*
   - Did they find **Papers to send** and the office number?
4. **"Medicaid: coverage ending".** *"Say you got this one. What's the first thing you'd do, and by when?"*
   - The first step is to send what the letter asks for, by the day before the change date. The next step is the decision about keeping benefits during an appeal, with the same date.
   - Then: *"Say you think the decision is wrong. Get a hearing request ready."*
   - Watch the question about keeping benefits during the appeal. Afterwards ask: *"What happens if you choose to keep them and then lose?"* The answer should mention paying back.
5. **For a Spanish speaker:** the Spanish renewal letter. *"¿Qué tiene que hacer y para cuándo?"* Note any Spanish wording that confused them.
6. *"You're finished. Make sure this letter isn't left on the phone."*
   - Did they find **Done: clear this letter**?

Optional, if time allows: the **"SNAP: missed interview"** letter. *"What should you do, and by when?"*

## Afterwards (2 minutes)

- How easy was that? (1 very hard to 5 very easy)
- How much do you trust the date it showed you? Why?
- Was anything on the screen confusing, or written in a way you didn't understand?
- If you got a letter like this, would you use this, ask a chatbot like ChatGPT, or call someone? Why?
- Anything you expected it to do that it didn't?

## Observation sheet

Write notes only: no name, no recordings, nothing personal. For each task, mark **done**, **done with a hint** or **not done**, and note anything they said that stood out.

| | Person 1 | Person 2 | Person 3 |
|---|---|---|---|
| Phone or computer; iPhone or Android | | | |
| Language | | | |
| Photo, upload or paste? | | | |
| Task 1: understood the letter | | | |
| Confirm screen: checked the date against the paper? | | | |
| Task 2: **right date?** (critical if not) | | | |
| Task 2: calendar entry right? | | | |
| Task 3: papers and the number to call | | | |
| Task 4: first step and its date | | | |
| Task 4: hearing request; **understood repayment?** | | | |
| Task 5 (Spanish) | | | |
| Task 6: cleared the letter | | | |
| Ease (1–5) | | | |
| Trust in the date (and why) | | | |
| Would use this / chatbot / call (and why) | | | |
| **Critical issue?** (wrong date or step; couldn't finish; surprised where information went) | | | |
| Other notes | | | |

## Afterwards

- Send back the sheet's contents, not photos of the person or their phone.
- Each critical issue gets fixed and retested before the release decision.
- Non-critical confusion gets weighed: fixed if it's cheap and clear, otherwise noted as a known limitation.
