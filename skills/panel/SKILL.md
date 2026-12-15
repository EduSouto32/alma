---
name: panel
description: Takes a hard decision to two or three independent models, one for, one against and one neutral, and combines the results into a recommendation. Use before recommending a one-way decision to the owner (database, authentication, public contract, a vendor that is hard to switch, a new tool on the machine) or one that changes cost or schedule. Not for reviewing diffs.
---

# Panel

A one-way decision belongs to the owner (see "Working laws" in `CLAUDE.md`). The panel exists so that the recommendation reaching the owner is not one model's opinion. Diffs do not go to the panel: diffs go to the `reviewer`.

## 1. The question

Write one question that each member can read alone:

- The decision in one sentence, and the real options (include "do nothing" when it is an option).
- The context that cannot be learned by reading: the owner's relevant decisions, constraints, known numbers.
- The paths each member may read, and what it may not (secrets never go in).
- What to return: the verdict, the three strongest reasons, the biggest risk, what would change its opinion, and a confidence from 0 to 10.

## 2. The members

Two or three, each in a new session, without seeing the others' answers:

- **For:** defends the option, but points out at least one real problem.
- **Against:** attacks the option, but does not oppose a good idea just to disagree.
- **Neutral:** reports the real balance, not a forced tie.

Prefer different models, because identical errors reinforce each other. Gemini joins through `call.mjs` in read mode (see `CLAUDE.md`), in the project folder; Claude joins as a new agent (never by continuing a session that already gave its opinion). A member is never the session that gathers the answers.

## 3. Combining

Write it without repeating what they said:

- **Where they agree,** and with what confidence.
- **Where they disagree and why:** a different fact, weight or premise. If a fact is in dispute, check it yourself before going on.
- **The recommendation,** with the reason in one or two sentences.
- **The remaining risks,** and the signal that would show the decision was wrong.

Give the owner the recommendation first and the disagreement right after. The decision is theirs.
