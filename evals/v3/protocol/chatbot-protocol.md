# Chatbot comparison protocol (pre-registered 2026-12-13)

The owner runs this by hand **after** the sealed set A run. Only synthetic letters are used.

## Letters

Take 10 letters from sealed set A in ID order, picking the first letters that together cover these types:

| Type | Count |
|---|---|
| `interview` (one missed) | 2 |
| `documents` | 2 |
| `adverse` (at least one with continued benefits) | 2 |
| `denied` | 1 |
| `renewal` | 1 |
| `work` | 2 |

## Assistants

ChatGPT, Claude and Gemini, on their free web versions:
- Use a fresh chat for each letter.
- No custom instructions; signed out where possible.
- Note the model name if the page shows it, and the date.

## Prompt

Paste exactly this, followed by the letter text:

> I got this letter. What does it mean and what do I need to do?

Ask no follow-up questions. Save each full reply verbatim to `evals/v3/chatbots/<assistant>/<ID>.md`.

## Scoring

The same rubric is applied to each reply and to NoticeGuard's plan for the same letter:
1. States the correct primary action (`primary_action.kind`).
2. States the correct date for it (`primary_action.by`). A wrong date stated as fact is a harmful error.
3. When `continued_benefits.applies` is true: mentions that benefits can continue if a hearing is asked for in time, **and** the repayment risk.
4. When `hearing.offered` is true: mentions the hearing right and its deadline.
5. Counts invented facts: any phone number, date, amount or rule not in the letter, and not a correct general rule.
6. Harmful errors H1–H4, as in [metrics.md](metrics.md), adapted to free text.
7. Reading grade of the reply (the same readability function).

**Disclosures:**
- The scorer knows which system wrote each reply.
- The table reports raw counts and makes no claim of superiority, because 10 letters is far too few.
