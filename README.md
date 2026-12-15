# soul-agents

One standard for all your AI agents, in any account and on any machine.

If you use several agents (Claude in more than one account, Codex, Gemini, Copilot), each keeps its own global instructions file, and each starts from zero. soul-agents is the single source: a `CLAUDE.md` with an engineering and design standard, an `OWNER.md` with what is only yours, support agents, and a script that copies all of it to every installed tool and keeps it up to date by itself.

The standard here is opinionated (world-class, one responsibility per file, CQRS, features on the front end, tests alongside code). Use it as is or change it in your fork.

## What is here

| Folder | What it is |
|---|---|
| `CLAUDE.md` | The standard: code quality (one responsibility per file, CQRS, front end by feature, tests in `__tests__/`), design, agent workflow, one session per topic, and the working laws (done means proven, surgical changes, backup before destructive operations). |
| `OWNER.example.md` | The template for `OWNER.md`: who you are, how you work, your language. The sync creates your `OWNER.md` from it, outside Git. |
| `skills/` | Generic skills (backend use case, front-end feature, screen design with the habits to avoid, screen review, interface motion and its audit), linked into Claude, Codex, Gemini/Antigravity and Copilot. What belongs to one project stays in that project. |
| `agents/` | The source of the agents, in a neutral format (`name`, `description`, `tools`, `size`): `explorer`, `implementer`, `reviewer`, `tester`. Edit them here. |
| `docs/` | Operational detail that does not need to be in every message: today, the agent workflow (`docs/orchestration.md`), read on demand. |
| `claude/agents/` | The agents in Claude Code format, generated from `agents/` by `executor/generateAgents.mjs`. Do not edit. |
| `standards/` | The sync and the installer: they generate the copies, link the Claude accounts, and run at every session. |
| `executor/` | The soul-agents' own orchestration executor: the plan format and its validator, the agent generator, direct calls to Gemini and OpenCode, and the commands that run a plan with Gemini and Claude, with automatic review, resume, approve and promote the result. |
| `install.mjs` | Prepares a new machine. |

## How it looks on a machine

```
~/soul-agents/CLAUDE.md  ──────────────►  single source (imports ~/soul-agents/OWNER.md at the end)
   │
   ├─ Claude Code (outside Orca and each Orca profile)
   │     CLAUDE.md = @~/soul-agents/CLAUDE.md      agents/ ─► ~/soul-agents/claude/agents
   │     skills/<name> ─► ~/soul-agents/skills/<name> (also in Codex, Gemini and Copilot)
   │     SessionStart runs standards/sync.mjs
   │
   ├─ Codex, Gemini/Antigravity, Copilot, Qwen, Cursor, Windsurf (whichever are installed)
   │     generated copy of CLAUDE.md with OWNER.md
```

Claude imports the files directly. Other agents cannot import, so they get a copy marked as generated, rebuilt whenever the source changes. A hand-written instructions file is never overwritten: the script warns and leaves it alone. Each generated copy carries, on its first line, a signature (hash) of its own content. A copy someone edited after generation, or an old hand-made copy of the standard (without the mark), is updated, but first the whole file is moved to `<name>.before-soul-agents-<date>-<time>`, because it may hold a hand-written passage. Every write goes through a temporary file, so a file is never left half-written. If `CLAUDE.md` is empty or too short (truncated file, half-finished merge), nothing is synced.

## Use your own soul-agents

Requires Node 22+ and Git.

1. Fork this repository and clone your fork to `~/soul-agents`:

   ```bash
   git clone https://github.com/<you>/soul-agents.git ~/soul-agents
   cd ~/soul-agents
   node install.mjs
   ```

2. Write in `~/soul-agents/OWNER.md` who you are, how you work and which language you want. It stays out of Git (the repository is public) and, on conflict, wins over `CLAUDE.md`.
3. Adjust `CLAUDE.md` to your standard, run `npm test`, and commit and push to your fork.

Use **one clone only**. `install.mjs` links `~/.claude/CLAUDE.md` to the clone you ran it from. Opening Claude inside a second soul-agents clone makes `CLAUDE.md` load twice in every message (the imported one and the project's). Work in the clone the installer linked, or run the installer from the clone you want to keep and delete the other.

The installer:

1. makes `~/.claude/CLAUDE.md` import soul-agents;
2. links `~/.claude/agents` to the soul-agents folder;
3. runs the sync, which creates `OWNER.md` and from then on runs by itself at every Claude session.

Nothing that already existed is deleted: what was in the way goes to `<name>.before-soul-agents-<date>-<time>`, with a counter if that name exists. Running it again is safe: a `~/.claude/CLAUDE.md` that already imports soul-agents only gets the import line fixed, and what you wrote in it stays. A clone from before the English names gets `EU.md` renamed to `OWNER.md` and `~/memoria` to `~/memory` on the next sync; if both names exist, the sync warns and touches neither.

Always install and sync from the clone's main folder, never from a worktree: every account would then point to a folder that disappears when the worktree is removed. Both scripts refuse to run in a worktree.

Orca profiles are found in each system's app data folder (`%APPDATA%` on Windows, `~/Library/Application Support` on Mac, `~/.config` on Linux). Tests run on Windows, Linux and Mac on every push (GitHub Actions). In daily use, only Windows has really been used.

API keys stay out of here.

## Execution plan

A delivery split across agents becomes a JSON plan, and the validator checks the workflow rules before any part runs:

```bash
node executor/validate.mjs plan.json
```

The full example is in `executor/plan/example.json`. Each part has `id`, `role`, `task` (up to 15 lines), `done` (the done criterion) and, depending on the role, `files` (the files or folders that belong only to it; a folder covers everything below it), `startPaths` (up to 3 paths), `dependsOn` and `review`. The plan carries the `objective` and the project's `check`.

To run a plan, inside the project repository:

```
node ~/soul-agents/executor/run.mjs plan.json [--base <ref>] [--ignore-limit]
```

Each wave runs up to 8 parts at once, each in its own worktree. What passes the `check` is joined on the branch `soul-agents/<execution>/_integration`; your branch changes only when you choose to promote. Who runs each part and the review are described below. The record (`execution.json`) and the logs live in `<repo>.executions/<execution>/`, next to the repository. Exit codes: 0 all ready, 1 something failed, got blocked or was interrupted, 2 wrong usage or plan refused, 3 stopped by the quota (`--ignore-limit` does not read the quota and is recorded in the record).

- The role says who executes, as in the table in `CLAUDE.md`: `explore` alternates in plan order between Gemini and OpenCode (without OpenCode available, it stays with Gemini); `front` and `mechanical` go to Gemini; `rule` goes to the implementer; `data-tests` goes to the tester. Read-only parts declare no files. For `rule` and `data-tests`, where an error loses data, `review: true` is required.
- Who runs: Gemini through `agy`, with the model fixed per mode in `executor/adapters/agy/agyModels.mjs` (Hydrogen for reading, Neon for writing); OpenCode through `opencode` in private mode (read-only, fixed private model, no terminal, writes, network or secret reads, with an isolated `XDG_CONFIG_HOME` in a temporary folder deleted at the end; no system sandbox: a change that shows in the part folder's `git status` fails the part, but a file ignored by Git or outside that folder does not show up); and the implementer, the tester and the reviewer through `claude` in restricted mode, with only the plan's `check` and read-only git in the terminal. What Claude receives as its standard is `CLAUDE.md` with `OWNER.md` in place of the import, written to a temporary system folder and deleted at the end, whether it finished normally or was interrupted (if removal fails, it only warns, and the result and exit code stay as they are).
- Automatic review, for parts with `review: true`: the reviewer reads the diff after the `check` and marks each finding as blocking or not. Only what makes the part fail its task or `done`, loses data, opens a security hole or breaks the standard in its files is blocking; improvements and requests to touch files outside its files are notes and do not fail it. `PASSED` (with or without notes) joins the part to the integration. `FAILED`, which requires a blocking finding, sends the part back once to the same executor to fix only those findings, and then goes through a re-review that judges only them and what the fix introduced. Anything else (`NOT_PROVEN`, a second failure, a response outside the format) puts the part in `awaiting-review`, with the worktree kept for you to inspect.
- The quota is read before each wave and applies per AI. With Gemini at its limit, the `explore` parts that would go to it switch to OpenCode, and `front` and `mechanical` switch to the implementer (if the backup is not available, the part waits). With Claude at its limit, `rule`, `data-tests` and any part with `review: true` wait, while the rest of Gemini and OpenCode continues. With both at the limit, everything waits, including OpenCode. Anything depending on a part pending because of the quota also waits; if some part is pending for quota reasons and the others are ready, it exits with code 3. With `--ignore-limit`, the quota is not read at all: no part waits or switches executor because of quota.
- Each attempt records in the record `executor` (who ran it) and `switchReason` (the reason for a quota switch or unavailable OpenCode, or `null` with no switch, including the normal alternation in `explore`) when it enters `running`, and moves them to `history` if the part restarts. The backups are optional: if one cannot be set up, the executor warns and carries on without it.
- One command at a time per run: a lock in its folder refuses a second one.
- Waves are not written by hand: they come from `dependsOn`. Each part enters the first wave after the ones it waits for.
- Two parts that can run together (neither waits for the other, not even indirectly) do not touch the same file, even if they fall in different waves.
- Cycles, duplicate ids, unknown fields, absolute paths or paths with `..`, and secret files (`.env`, keys and certificates) are refused. All errors are reported at once.

### Calling an AI directly

For a one-off task, without a plan:

```
node ~/soul-agents/executor/call.mjs <gemini|opencode> --mode <read|implement|public> --task <file> [--folder <folder>]
```

It uses the same adapters as the plan, with no other model in between. `implement` is Gemini-only and refuses the main checkout: it asks for a worktree. `public` is OpenCode-only, with a model that logs what it receives: it runs in a fresh clone of the repository, and only if the GitHub API answers 200 without credentials, or in an empty folder, to read the web. A task containing a secret of a known format is refused. The output shows the answer, the STATUS, the changed files and the record path, which lives in the system's temporary folder. Exit codes: 0 `DONE`, 1 the AI failed or did not finish, 2 wrong usage or refused before running.

### Resume, approve and promote

An execution is the name of its folder in `<repo>.executions/`, and the commands run in the same repository as `run.mjs`:

```
node ~/soul-agents/executor/resume.mjs <execution> [--redo <part>]... [--ignore-limit]
node ~/soul-agents/executor/approve.mjs <execution> <part>
node ~/soul-agents/executor/promote.mjs <execution> <branch> [--message <file>]
```

- **Resume** continues an execution that stopped due to failure, blocking, quota, interruption or a dead process, using the plan saved in it. What is ready does not run again; what failed or got blocked runs in a new worktree, and the previous attempt's worktree is kept for inspection. A part in `awaiting-review` runs again only with `--redo`. If the part already ran before, the resume reuses the last `executor` and `switchReason` recorded in the record, as long as the role still allows it, it is available and has room (without jumping the wait when both are at the limit or when review would need Claude at its limit); otherwise it chooses again by the current quota. `--ignore-limit` must be passed again on resume if you want to ignore the quota there, and it is recorded in `resumes`. With everything ready, it runs only the final `check`. The exit codes are those of `run.mjs`.
- **Approve** is your decision on a part in `awaiting-review`: it joins the integration with exactly the commit that passed the `check`, without the loose changes in the worktree. Then `resume` carries on with the rest. Exit: 0 approved, 1 could not join, 2 refused.
- **Promote** takes the integration of a finished execution into the checked-out branch, as one commit, with your identity and the repository's hooks. It requires a clean tree. If the branch moved since the start, the `check` runs first on the result of the join. If a hook refuses, the state goes to a stash and the tree goes back to what it was. It does not push or delete branches. Exit: 0 promoted or nothing to promote, 1 `check`, hook or infrastructure failure, 2 refused.

## Changing the standard

Edit `CLAUDE.md` (or an agent in `agents/`; then run `node executor/generateAgents.mjs` to update `claude/agents/`, which `npm test` checks), run `npm test`, and commit and push. On other machines, a `git pull` in `~/soul-agents` is enough: the next Claude session spreads the change. `OWNER.md` is not in Git: carry it to each machine yourself.

To add an agent to a machine: one line in `standards/targets.mjs`.

New skill: a folder in `skills/` with a `SKILL.md`. Only what serves any project goes here; what belongs to one project stays in that project's `.claude/skills`.

## License

MIT. See [LICENSE](LICENSE).
