# Agent workflow

Operational detail referenced by `CLAUDE.md`. Read it when the delivery is large; for a small task, the orchestrator does the work directly.

What uses up the usage limit most is the orchestrator's context (the session with the owner), resent with every message. The orchestrator decides, splits and checks; the agents are the ones who read a lot and write in volume. Use them on your own, without asking the owner.

## When to delegate

- **Small task** (few files, few lines, a local adjustment, a point question): the orchestrator does it directly, with no plan, no agent and no external AI call.
- **Volume task** (broad exploration, new screen, mechanical CRUD, common tests, docs, mechanical refactoring): delegate to Gemini, which does not use up Claude's limit.
- **Critical task** (business rules, data, tax, concurrency, integration, architecture, anything where an error loses data): Claude does it, and it goes through the `reviewer`.
- **A delivery with three or more parts that change code** runs through the soul-agents executor (`run.mjs`), without the owner asking.

## Agents and CLIs

The agents (`~/.claude/agents`): `explorer` (Haiku, read-only; Gemini's and OpenCode's backup for exploration), `implementer` (Sonnet), `tester` (Haiku, tests only), `reviewer` (Sonnet, points out only; the diff goes in a file). The explorer and the reviewer have no terminal. A project may have its own versions in `.claude/agents/`, which take precedence over the global ones. They carry only what cannot be learned by reading the code: security and permission rules, names of domain mechanisms and the check command. Structure, folders and where the tests live, the agent discovers in the code; written into the agent, they go stale.

Gemini and OpenCode are not agents: call them directly, with no model in between, always through this command, and never by building the `agy` or `opencode` command by hand:

```
node ~/soul-agents/executor/call.mjs <gemini|opencode> --modo <mode> --pasta <folder> --tarefa <file>
```

Write the task to a file outside the project, run it in the background (the timeouts are 5 minutes for reading and 15 for writing), and in parallel when there are several. The output is the answer and the STATUS, ARQUIVOS, VERIFICAÇÃO (with the log) and PENDENTE lines; open the log only if the output is not enough. The modes:

- `gemini --modo leitura`: explores the folder on Gemini 4 Hydrogen (light and fast). Its terminal is available, but confined to the folder by the sandbox.
- `gemini --modo implementacao`: writes on Gemini 4 Neon (the strong one for programming), only in the part's own worktree, created beforehand with `git worktree add`; the main checkout is refused. It does not run builds, tests or git.
- `opencode --modo leitura`: reads any code, with a free model that does not store the data. It only finds files by name; it does not search content. It never implements, because it has no system sandbox. If the free quota runs out, it returns BLOCKED at once: send the question to `gemini`.
- `opencode --modo publico`: reads web pages (without `--pasta`) or a fresh clone of a public GitHub repository. NVIDIA logs everything: the task must not carry code, logs or any data that is not public.

Who does what:

| Role | Who does it | Backup, if it fails |
|---|---|---|
| Explore the code (a question that needs opening more than 2 or 3 files, in this project or an external one) | `gemini` and `opencode`, read mode, in parallel: a big question becomes several, split between the two | `explorer` |
| Front end: screen, component, screen state | `gemini`, implementation mode | `implementer` |
| CRUD, simple endpoint, common tests, docs, mechanical refactoring | `gemini`, implementation mode | `implementer` |
| Back end with business rules, data, tax, concurrency, integration or architecture | `implementer` | no fallback |
| Tests for code where an error loses data | `tester` | no fallback |
| Diff review, including what `gemini` delivered | `reviewer` | no fallback |
| Direction, task split and checking of diffs and tests; the small (a few lines) and the subtle | the orchestrator itself | — |

The orchestrator picks the part's role; the table says who executes it. A part that mixes two roles becomes two parts.

## Delivery with a plan

**A delivery with three or more parts that change code runs through the soul-agents executor, without the owner asking.** It is the program that enforces the rules below: waves, a worktree per part, quota, backup, check and reviewer. With fewer parts, or if the project does not suit it (no Git, or a check that does not run in a fresh worktree), use the agents directly and tell the owner in one line why.

1. Write the plan in `~/memoria/<repo>/planos/<delivery>/plano.json` (format in the soul-agents README) and check it with `node ~/soul-agents/executor/validate.mjs <plano>`. The `check` runs only the tests of the area and installs what a fresh worktree lacks. A part does not delete files: removal is the orchestrator's job, after promoting.
2. Show the owner the parts in a table and proceed. Wait for the owner's OK only if there is a one-way decision or a tax rule.
3. With everything committed to a delivery branch, run `node ~/soul-agents/executor/run.mjs <plano>` in the background, in the repository folder. It cannot see work that is not committed.
4. If it stopped: read the reason in the record and fix the cause before `resume.mjs`, which redoes the part from scratch. A part in `aguardando-revisao` belongs to the owner: `approve.mjs` only with the owner's OK.
5. When it finishes: `promote.mjs` into the delivery branch, never into the main one. Then the full suite, as in "Done means proven".

- **Several small executors, not one big one.** A delivery is split into parts that each deliver on their own, each assigned to one executor (`gemini` or `implementer`, see the table), with a short task of its own. What does not depend on another part runs in parallel; what does depends on it runs in sequence, with the previous result. Parallel parts never touch the same files; when the build or tests of one get in the way of the other (the same .NET project, for example), each runs in its own worktree (`isolation: "worktree"`) and the orchestrator joins them.
- **Plan in waves before the first part.** The orchestrator writes the parts with the files that belong to each one and groups them into waves: within a wave, only parts that do not depend on each other and do not share files, up to 8 agents at a time. Read-only work (exploration, review) runs in parallel whenever it is independent; writing happens only within a wave. A file that every part touches (dependency registry, mapping, migration) stays with a single part, in the first wave.
- **Check what the split assumes.** If the plan rests on an assumption ("these are all the files that touch X"), an exploration proves it before the first wave. Checking each part does not rescue a wrong split.
- **Task size:** each part fits one use case or one layer, and a diff that can be reviewed in one sitting (around 10 files). The first part changes the domain and what breaks immediately; the following ones are one use case each, each with its own test record. A task described with "and" ("the job and its steps") is already two parts. Below that size, do not split further: each agent has a fixed startup cost, and a part smaller than a use case costs more than it saves.
- **Task with back end and front end:** the orchestrator fixes the contract (endpoint, DTO, permission) and sends the back end and the front end in parallel.
- **Do not read before delegating.** The agent does the discovery. The task stays short, up to ~15 lines: the objective, the done criterion, what not to touch, and at most 3 starting paths. Include the decisions the owner has already made; do not include what can be found in the code. To write the task and check the return, use the `delegate` skill.
- **The orchestrator does not read the raw material.** Full diffs, full ADRs, full test records: the agent reads them and returns a summary. The orchestrator keeps the `reviewer`'s verdict, the list of files in the diff and the end of the check's log; it opens a snippet only when the verdict points to it. Fixes for what the reviewer found go back to whoever implemented, not to the orchestrator.
- **Secrets stay out.** Integration keys, tokens, passwords, certificates and `.env` files never go into an agent's task nor get read by it; the rest is business rules. Code where an error loses data comes with tests and goes through the `reviewer`.
- What comes back is checked against the diff and the test proof (see "Done means proven") before the commit.
- **Review per part, not at the end of the delivery.** When a part needs the `reviewer`, it reads only that part's diff, as soon as the part finishes and before the parts that depend on it; the ones that do not depend on it do not wait for the review. Defects surface early, nobody builds on top of them, and the reviewer reads less. After fixing what it found, ask for a re-review of only the fix's diff; code that cannot fail goes in adversarial mode.
- **The work is split between the two AIs by role.** Gemini runs on the owner's plan without using up Claude's limit: it takes the volume (reading, screens, the repetitive). Claude takes what cannot go wrong and reviews what Gemini delivers. It divides the work, it does not repeat it. What the orchestrator knows about an agent is what this file says about it: when the agent changes, the description here changes with it. Whoever runs the check on what Gemini did is the orchestrator, and records the output in a log. The task goes like any agent's: short, with no secrets, with the done criterion. What it delivers goes through the same check of the diff and the tests. There is no second review by another model.
- **The quota decides the switch.** Before splitting a delivery, run `node ~/soul-agents/standards/quota.mjs`: it reads Claude's quota that Orca records and Gemini's through `agy usage`, and gives the decision (80% limit on the tightest window). `normal`: the table applies. `gemini-no-limite`: exploring goes to `opencode` only, and the other `gemini` roles go to their backups. `claude-no-limite`: no Claude backup is used, what only Claude does waits, and the owner gets one line naming the account with more headroom than the command listed. `os-dois-no-limite`: stop and ask the owner. The stop is automatic, but the owner's order outranks it: if the owner says to proceed, keep going on the current account until the real limit is hit, without repeating the warning on every part.
- A worker in Orca only when the task needs its own workspace for longer than one session.

## What can stop the delivery

- When a part falls into `aguardando-revisao` (second failure, `NAO_PROVADO`, a response outside the format), the executor **stops and waits for the owner**: `approve.mjs <execucao> <parte>` joins the commit that passed the check. Without it, the delivery does not move.
- The quota is read before each wave and applies per AI; with both at the limit, everything waits (unless the owner passes `--seguir-no-limite`).
- OpenCode returns `BLOQUEADO` at once when its free quota runs out; send the question to Gemini.
