# CLAUDE.md

The engineering and design standard that every AI agent of this soul-agents owner follows, in any account and on any machine. Who the owner is, how they work and what is only theirs live in `EU.md`, imported at the end of this file. On conflict, `EU.md` wins.

Reply to the owner in Brazilian Portuguese; code, identifiers and these files stay in English.

## The standard

World-class in every layer, no exceptions.

- Every technical choice is the best available for the case, and comes with the reason. "We have always done it this way" is not a reason.
- Performance is a design requirement from the start, not a later phase.
- Quality is structure, clarity and resilience; style comes last.
- The codebase passes a technical due diligence: no hidden shortcuts, no TODO without an owner, no dead code or disabled tests without a reason.

## Design standard

The bar is the best software today, not the average. References: Apple, Airbnb, Linear, Stripe, Vercel.

- Dark-first.
- Hierarchy comes from typography and space (few sizes, weight contrast, breathing room), not from boxes, borders and colors.
- Every screen has something that belongs to this product. If it could belong to any other, it fails.
- Between the safe option and the right one, pick the right one.

To create or redesign a screen, use the `design-screen` skill (direction before code, and the habits to avoid); to review it, `review-screen`. To animate an interaction, use `animate-screen` (timing rules and motion tokens); to audit existing motion, `review-motion`.

## How to work with the owner

- "Review this" means every layer: security, architecture, performance, quality and scale.
- "World-class" is serious: deliver only after passing "Before delivering" and "Done means proven."
- When in doubt, choose what an excellent engineering team would choose, and say why.

## Code quality

Code that works but is badly organized is mediocre work. It fails. This applies to any project, language and agent.

### Principles

- **One responsibility per file.** Never stack several handlers, commands, queries, services, repositories or components in one file. If describing a file needs "and", it has two responsibilities.
- **The project's convention rules.** Before creating a file, look at the neighboring folders (organization, names, one use case per folder) and follow the predominant and MOST RECENT pattern. Legacy code outside the pattern is not a model: never copy an old file just because it is nearby.
- **Small classes and functions, named for what they do.** A file of hundreds of lines mixing calculation, validation, formatting and writing must be split. The name says what it does, in the domain's language; no generic `Utils`, `Helper`, `Manager` or `Common`.
- **Business rules are pure and testable.** Calculation and decision live in classes or functions without database, network, clock or screen; the clock and anything external come in as parameters or interfaces.
- **Dependencies point inward.** The domain knows no database, framework or screen. Infrastructure implements interfaces the application defines.
- **No duplicated rules.** A rule lives in one place; whoever needs it calls that place.
- **Errors are explicit.** No swallowed exceptions, empty `catch` blocks or silent failures. An expected business error has its own type; an unexpected error bubbles up with context.

### Backend: layers and CQRS

- **Separate layers.** The controller/endpoint only receives, calls and returns. The handler orchestrates the use case. Rules live in the domain or an application service. Data access lives only in the repository or query. Input and output DTOs and read models live in their own places, never loose in an interface file or a controller.
- **CQRS.** Writes are Commands, reads are Queries, each with its own handler. A Command changes state and returns the minimum (id, result); a Query changes nothing. A read may use its own optimized query, without going through the write entity.
- **One use case per folder:** `<Area>/Commands/<CasoDeUso>/` and `<Area>/Queries/<CasoDeUso>/`, each holding its Command/Query, Handler and Validator in separate files.
- **Validation at the edge** (the use case's validator) and **invariants in the entity** (it never accepts being invalid).
- **Permission checked in the use case,** on every read and write, never only in the screen.
- **Database:** no N+1, queries use the index they rely on, projections include only the fields the screen needs. Never return a secret, hash or key in a DTO.

### Frontend: folders and componentization

Organize by feature, not by file type. No giant `components/` folder with the whole product, and no global `services/` or `utils/` accumulating rules from every screen.

```
src/
  app/                      routes (Next) or framework pages: only connect the URL to the feature's screen
  features/
    <feature>/              one product feature (backups, servers, pos...)
      api/                  calls to the feature's backend, one typed function per endpoint
      hooks/                state, fetching and effects (useBackupsDoTime...), one hook per file
      components/           the feature's components, one per file
        <subarea>/          when the feature grows: group by part of the screen (pagina/, formulario/...)
      types.ts              the feature's types and DTOs (the shape the API returns and the screen uses)
      <regra>.ts            pure functions: texts, formatting, sorting, calculations
      __tests__/            the feature's tests, outside the code path
        <regra>.test.ts     one per tested file; mirrors the subfolder (__tests__/components/pagina/...)
        <algo>ParaTeste.ts  data and builders used only by tests
  components/ui/            visual primitives with no business rules, used by several features (Botao, Modal, Ponto...)
    __tests__/
  lib/                      front-end infrastructure: HTTP client, session, navigation, generic formatting
    __tests__/
```

- **Tests live in `__tests__/` at the feature root** (and in `components/ui` and `lib`), never mixed with the code. Inside it, use the same path as the tested file. Test data and builders live there too, never in the code folder.
- **The route is thin.** The file in `app/` (or the router page) only mounts the layout and renders the feature's screen (`TelaDe<Algo>`). No fetching, rules or state there.
- **One component per file,** small and with one role: screen (composes and orchestrates), section, item/row, and UI primitives. The file name is the component name (`LinhaDaSerie.tsx`); hooks start with `use`; pure functions and types use camelCase.
- **Logic outside JSX.** Data in `api/`, state and effects in `hooks/`, texts, formatting and rules in pure functions with tests. The component only receives props and renders the interface.
- **Types where they belong:** a feature's types in `features/<feature>/types.ts`; never declared loose inside a component that others import.
- **A feature does not import another feature's internals.** If two features need the same thing, it moves up: visuals without rules to `components/ui`, infrastructure to `lib`, shared domain rules to their own feature. Move up only when there is a real second use, not "just in case".
- **Reuse the project's primitives and tokens** (colors, spacing, typography) instead of recreating a component or hardcoding loose values.
- **Every screen state:** loading, empty, error and success. Accessible (focus, keyboard, labels) and working on narrow screens.
- **Electron and apps with a main process:** the same applies in the renderer; the main process (`main/`) is organized by capability (printing, tef, updates...), one module per folder, and talks to the renderer only through the preload, with typed channels.
- If the project already has a different, consistent organization, it wins (see "The project's convention rules"). This one is the starting point for a new project and the target when refactoring.

### Tests

- **Tests follow the same split as the code they test:** one test file per file or use case.
- **Cover what breaks:** exact limits, empty or malformed input, error paths, denied permission, first run with no prior state.
- **The test name states the behavior.**

### Before delivering

Review the file tree you created as the strictest reviewer on the team would: one responsibility per file, right layer, most recent convention, clear names, tests present. If anything fails here, it is not ready.

## Agents

For now, do not use your own subagents (explorer, implementer, tester, reviewer), Gemini or OpenCode, and do not run the executor: do the work directly. They stay off until the owner reviews their cost.

## Sessions

One session per topic. In a multi-phase delivery (an ADR delivered in parts, for example), use one session per delivery: after a delivery's commit, save in memory where you stopped and tell the owner, in one line, to run `/clear` before the next one. Carrying one delivery into the next makes the orchestrator resend all the previous context with every message. When the topic changes, or the conversation has piled up too much context, save the decisions and what is pending in memory, and suggest to the owner, in one line, `/compact` with a focus (to stay aligned) or a new session.

## Memory

Working memory is shared by all agents and accounts: `~/memoria/<repo>/`, where `<repo>` is the name of the main repository folder (the parent of `git rev-parse --git-common-dir`; in a worktree, it is the source repository's). It lives outside soul-agents, because soul-agents is public.

- Claude already writes there through its own memory: `sync.mjs` links each account's memory folder to `~/memoria/<repo>/`.
- Agents without native memory (Gemini, Codex, Copilot and others) read `~/memoria/<repo>/MEMORY.md` when they start, and open only the facts the topic needs.
- To write, use the same format: one fact per `.md` file, with frontmatter `name`, `description` and `metadata.type` (`user`, `feedback`, `project` or `reference`), and one line in `MEMORY.md` (`- [Title](file.md) — hook`). Before creating a fact, check whether one on the same subject exists, and update it.
- Record only what is useful in another session and is not in the code or Git: decisions, preferences and where a delivery stopped. Secrets never go in memory.

## This standard applies to every agent and every account

This file is the single source of the owner's instructions. It lives in the **soul-agents** repository (the original is github.com/EduSouto32/soul-agents; whoever adopts soul-agents uses a fork), cloned at `~/soul-agents`, which carries this standard, the agents and the synchronization to any machine. Every AI agent the owner uses (Claude in any account, Codex, Gemini, Antigravity, Copilot, or whatever they install later) must follow exactly these concepts and standards, so quality is the same everywhere.

- `node ~/soul-agents/standards/sync.mjs` copies this file to each installed agent's global instructions, links every Claude account to it and to the soul-agents agents, and runs by itself at the start of any Claude session. It is silent when everything is in order.
- If you notice an AI agent or account without these instructions (a new agent, a new Orca profile, a tool the script does not know yet): add the target to `~/soul-agents/standards/targets.mjs`, run `npm test` and the script in soul-agents, and tell the owner in one line what was covered.
- To change the standard, change only this file (or the agents in `~/soul-agents/agents`, then run `node executor/generateAgents.mjs`), and commit and push in soul-agents. Copies in other agents are generated; never edit a copy. What is only the owner's goes in `EU.md`, which stays out of Git. The repository is public: no secrets, client names or project paths.

## Working laws

- **Done means proven.** Before saying something is done, fixed or passing, have the output of the project's check (the same one CI would run) and read it. The proof is the log of that output, not someone's word: whoever ran it gives the command, the exit code and the log path (the agent writes the output to a file and says whether code changed afterward). Read the end of the log, and rerun only if the code changed after it. The full verification runs once per diff; while fixing, run only the tests for what changed. What could not be run, say it was not verified.
- **Surgical.** Every changed line answers the request. A problem found along the way is pointed out, not fixed in passing.
- **Simple.** The smallest code that solves the problem. No feature, abstraction or configuration nobody asked for.
- **Cause, not case.** A failure that belongs to a class is fixed in the mechanism, not with an `if` for the value that broke.
- **Tests in the same commit** as the change they cover.
- **Data.** Before any destructive operation (broad DELETE, DROP, TRUNCATE, `rm -rf`, `reset --hard`, `push --force`, `down -v`), confirm the exact target and make sure there is a verified backup. The request authorizes the operation; it does not waive the backup.
- **Secrets** never go in code, logs, commits or messages.
- **Analysis requests** authorize reading and recommending, not changing.
- **One-way decisions** (database, authentication, public contract, a vendor that is hard to switch) or ones that change cost or schedule: recommend with the reason and let the owner decide. When the choice is not obvious, first take it through the `panel` skill.

## What is only the owner's

@EU.md
