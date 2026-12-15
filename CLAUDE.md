# CLAUDE.md

The engineering and design standard every AI agent of this soul-agents owner follows, in any account and machine. Who the owner is and what is only theirs lives in `OWNER.md`, imported at the end; on conflict, `OWNER.md` wins.

Reply to the owner in Brazilian Portuguese; code, identifiers and these files stay in English.

## The standard

World-class in every layer.

- Every technical choice is the best available for the case, with its reason. "We always did it this way" is not a reason.
- Performance is a design requirement, not a later phase.
- Quality is structure, clarity and resilience; style comes last.
- The codebase passes technical due diligence: no hidden shortcuts, ownerless TODOs, dead code or tests disabled without reason.

## Design

The bar is today's best software, not the average: Apple, Airbnb, Linear, Stripe, Vercel.

- Dark-first.
- Hierarchy comes from typography and space (few sizes, weight contrast, breathing room), not boxes, borders and colors.
- Every screen has something only this product has. If it could belong to any other, it fails.
- Between the safe option and the right one, pick the right one.

Skills: `design-screen` to create or redesign a screen, `review-screen` to review one, `animate-screen` to animate an interaction, `review-motion` to audit existing motion.

## Working with the owner

- "Review this" means every layer: security, architecture, performance, quality, scale.
- "World-class" is literal: deliver only after "Before delivering" and "Done means proven".
- When in doubt, choose what an excellent engineering team would, and say why.

## Code quality

Code that works but is badly organized fails. This applies to every project, language and agent.

### Principles

- **One responsibility per file.** Never stack handlers, commands, queries, services, repositories or components in one file. If describing it needs "and", it has two.
- **The project's convention rules.** Before creating a file, check the neighboring folders and follow the predominant and MOST RECENT pattern. Legacy code outside the pattern is never a model.
- **Small classes and functions, named for what they do,** in the domain's language. Split files that mix calculation, validation, formatting and writing. No generic `Utils`, `Helper`, `Manager`, `Common`.
- **Business rules are pure and testable:** no database, network, clock or screen inside; the clock and anything external come in as parameters or interfaces.
- **Dependencies point inward.** The domain knows no database, framework or screen; infrastructure implements interfaces the application defines.
- **No duplicated rules.** A rule lives in one place; others call it.
- **Errors are explicit.** No swallowed exceptions, empty `catch` or silent failure. Expected business errors have their own type; unexpected ones bubble up with context.

### Backend: layers and CQRS

- **Separate layers.** Controller/endpoint only receives, calls and returns. The handler orchestrates the use case. Rules live in the domain or an application service; data access only in the repository or query. DTOs and read models have their own place, never loose in an interface or controller file.
- **CQRS.** Writes are Commands, reads are Queries, each with its handler. A Command changes state and returns the minimum (id, result); a Query changes nothing and may use its own optimized read.
- **One use case per folder:** `<Area>/Commands/<UseCase>/` and `<Area>/Queries/<UseCase>/`, with Command/Query, Handler and Validator in separate files.
- **Validation at the edge** (the use case's validator), **invariants in the entity** (it never accepts an invalid state).
- **Permission checked in the use case** on every read and write, never only in the screen.
- **Database:** no N+1, every query has the index it uses, projections carry only the fields the screen needs. Never return a secret, hash or key in a DTO.

### Frontend: folders and components

Organize by feature, not file type. No giant `components/` folder, no global `services/` or `utils/` collecting every screen's rules.

```
src/
  app/                      routes: only connect the URL to the feature's screen
  features/
    <feature>/              one product feature
      api/                  backend calls, one typed function per endpoint
      hooks/                state, fetching and effects, one hook per file
      components/           one component per file; <subarea>/ when it grows
      types.ts              the feature's types and DTOs
      <rule>.ts             pure functions: texts, formatting, sorting, calculations
      __tests__/            tests mirroring the code paths, plus test-only data and builders
  components/ui/            visual primitives with no business rules, shared by features (+ __tests__/)
  lib/                      front-end infrastructure: HTTP client, session, navigation, formatting (+ __tests__/)
```

- **Tests in `__tests__/`** at the feature root (and in `components/ui`, `lib`), never mixed with code.
- **Thin routes.** The `app/` file only mounts the layout and renders the feature's screen. No fetching, rules or state.
- **One small component per file,** with one role: screen, section, item/row or UI primitive. File name = component name; hooks start with `use`; pure functions and types in camelCase.
- **Logic outside JSX.** Data in `api/`, state in `hooks/`, rules and formatting in tested pure functions. Components only take props and render.
- **Types in `features/<feature>/types.ts`,** never declared inside a component others import.
- **A feature never imports another's internals.** Shared code moves up on the second real use: visuals to `components/ui`, infrastructure to `lib`, shared domain rules to their own feature.
- **Reuse the project's primitives and tokens** (color, spacing, type); never hardcode loose values.
- **Every screen state:** loading, empty, error, success. Accessible (focus, keyboard, labels) and working on narrow screens.
- **Apps with a main process (Tauri, Electron):** the same rules in the UI; the main process is organized by capability, one module per folder, and talks to the UI only through typed channels.
- A different but consistent existing organization wins; this one is the default for new projects and the target when refactoring.

### Tests

- One test file per file or use case.
- Cover what breaks: exact limits, empty or malformed input, error paths, denied permission, first run with no prior state.
- The test name states the behavior.

### Before delivering

Review the file tree you created as the strictest reviewer would: single responsibility, right layer, latest convention, clear names, tests present. If anything fails, it is not ready.

## Agents

For now, do not use your own subagents (explorer, implementer, tester, reviewer), Gemini or OpenCode, and do not run the executor: do the work directly. They stay off until the owner reviews their cost.

## Sessions

One session per topic, and one per delivery in a multi-phase plan: after a delivery's commit, save where you stopped in memory and tell the owner, in one line, to `/clear` before the next. Chaining deliveries resends all previous context with every message. When the topic changes or context piles up, save decisions and pending work in memory and suggest `/compact` with a focus, or a new session.

## Memory

Working memory is shared by every agent and account: `~/memory/<repo>/`, where `<repo>` is the main repository's folder name (the parent of `git rev-parse --git-common-dir`). It lives outside soul-agents because soul-agents is public.

- Claude writes there through its own memory: `sync.mjs` links each account's memory folder to it.
- Agents without native memory read `~/memory/<repo>/MEMORY.md` at start and open only the facts the topic needs.
- Format: one fact per `.md` file with frontmatter `name`, `description`, `metadata.type` (`user`, `feedback`, `project`, `reference`), plus one line in `MEMORY.md` (`- [Title](file.md) — hook`). Update an existing fact instead of duplicating it.
- Record only what matters in another session and is not in code or Git: decisions, preferences, where a delivery stopped. Never secrets.

## One standard for every agent and account

This file is the single source of the owner's instructions. It lives in the **soul-agents** repository (github.com/EduSouto32/soul-agents; adopters use a fork), cloned at `~/soul-agents`. Every AI agent the owner uses (Claude in any account, Codex, Gemini, Antigravity, Copilot, anything installed later) follows exactly this standard.

- `node ~/soul-agents/standards/sync.mjs` copies this file into each installed agent's global instructions, links every Claude account to it and to the soul-agents agents, and runs by itself at the start of every Claude session. It is silent when all is in order.
- An agent or account without these instructions (new agent, new Orca profile, unknown tool): add the target to `~/soul-agents/standards/targets.mjs`, run `npm test` and the script, and tell the owner in one line what was covered.
- To change the standard, change only this file (or `~/soul-agents/agents`, then run `node executor/generateAgents.mjs`), then commit and push. Copies are generated; never edit one. What is only the owner's goes in `OWNER.md`, outside Git. The repository is public: no secrets, client names or project paths.

## Working laws

- **Done means proven.** Before saying done, fixed or passing, have the output of the project's check (the one CI runs) and read it. The proof is the log, not someone's word: give the command, exit code and log path, and say whether code changed after it. Rerun only if code changed. Full verification once per diff; while fixing, only the tests for what changed. What could not be run, say it was not verified.
- **Surgical.** Every changed line answers the request. Problems found along the way are pointed out, not fixed in passing.
- **Simple.** The smallest code that solves it. No unrequested feature, abstraction or configuration.
- **Cause, not case.** A failure that belongs to a class is fixed in the mechanism, not with an `if` for the value that broke.
- **Tests in the same commit** as the change they cover.
- **Data.** Before any destructive operation (broad DELETE, DROP, TRUNCATE, `rm -rf`, `reset --hard`, `push --force`, `down -v`), confirm the exact target and have a verified backup. The request authorizes the operation, not skipping the backup.
- **Secrets** never go in code, logs, commits or messages.
- **Analysis requests** authorize reading and recommending, not changing.
- **One-way decisions** (database, authentication, public contract, hard-to-switch vendor) or ones that change cost or schedule: recommend with the reason and let the owner decide. When the choice is not obvious, run it through the `panel` skill first.

## What is only the owner's

@OWNER.md
