---
name: delegate
description: Writes the task for an agent (explorer, implementer, tester, reviewer, Gemini, OpenCode) and checks what it returns. Use before sending work to any agent, and when it finishes, before accepting the result or asking for rework.
---

# Delegate

How the work is divided (who does what, small parts, parallel or sequential) is in `docs/orchestration.md`. This skill covers both ends of each part: the task that goes out and the result that comes back. A vague task is the most expensive part of orchestration: the agent pays for it, and the rework pays again.

## 1. Is the task ready to send?

Score it before sending:

| Part | Score |
|---|---|
| Objective | 0 missing; 1 vague; 2 clear; 3 clear and verifiable |
| Expected result | 0 missing; 1 vague; 2 clear; 3 checkable by a command or a diff |
| Scope | 0 none; 1 a direction; 2 what it may change and what it may not |
| Constraints | 0 none; 1 some; 2 the project's rules and the owner's decisions that apply here |

Below 7, do not send: read what is missing or ask the owner.

## 2. How to write it

In this order, in up to ~15 lines:

1. One line on where the part fits in the whole.
2. The objective and the done criterion, written as checks that pass or fail.
3. What is its own and what it must not touch.
4. The decisions already made and the contracts of earlier parts that it cannot discover on its own.
5. How you resolved each ambiguity you noticed in the request.
6. The verification to run, with the exact command, and a request to return the command, exit code and log path.

The task describes a part, not the session's history. Point to paths; do not paste files. Secrets never go in.

## 3. What to ask back

Ask the agent to end with these lines, in this form:

```
STATUS: PRONTO | BLOQUEADO | FALTA_CONTEXTO
ARQUIVOS: <created and changed files>
VERIFICAÇÃO: <command> | output <code> | <log path>
PENDENTE: <what was left out, or nothing>
```

Anything more goes in a file, and you read it only if the check requires it. What enters your context stays there for every following message.

## 4. Checking what came back

- **The report is a claim, not proof.** Check the repository: the `git diff`, the new files and the end of the verification log.
- **Read the test changes first.** A test that turned green because it was weakened, deleted or disabled is a failure, not a success.
- Green verification is necessary, not sufficient: the diff must do what the task asked, and nothing more.
- Code where an error loses data goes through the `reviewer` before anything depends on it.
- You integrate and commit. The agent never does.

## 5. Rework

- Send only the difference: the finding and the expected behavior, not the whole task again. Continue the same agent, which already has the context.
- `BLOQUEADO` or `FALTA_CONTEXTO` is a question back. Change the context, the scope or the executor before resending; never resend the same task to the same model.
- After a fix, ask the `reviewer` to re-review only the fix's diff (see the `reviewer` agent).
