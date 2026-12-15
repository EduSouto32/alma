---
name: frontend-feature
description: Creates or changes a front-end feature (screen, section, form, list) in the feature-based organization. Use when creating a new screen, connecting a screen to an endpoint, or splitting a large component into parts.
---

# Front-end feature

The rules are in the global `CLAUDE.md`, under "Frontend: folders and componentization". This skill is the checklist.

## 1. Before writing

- Open the project's most recent feature and use it as the model: HTTP client, hook pattern, `components/ui` primitives, tokens, how tests build the screen. Where the project diverges from this skill, the project wins.
- List the UI primitives and tokens that already exist. A new component goes in `components/ui` only if none fits and it is used by more than one feature.
- Write the screen's states before the code: loading, empty, error, success, and what changes with permissions or on a narrow screen.

## 2. Build order

1. **`types.ts`**: the shape the API returns and the screen uses.
2. **`api/`**: one typed function per endpoint, using the project's HTTP client.
3. **Pure functions** (`<regra>.ts`): texts, formatting, sorting, calculations, each with a test.
4. **`hooks/`**: fetching, state and effects, one hook per file (`use<Thing>`).
5. **`components/`**: one component per file, with props and JSX only. A screen (`TelaDe<Algo>`) composes and orchestrates; sections and rows only display.
6. **Route**: the file in `app/`, or the router page, only renders the screen.

No import from another feature's internals. If two features need the same thing, it moves up (see `CLAUDE.md`).

## 3. Each state, for real

- **Loading:** a skeleton in the shape of the content, with no layout jump when the data arrives.
- **Empty:** says why it is empty and what the next step is.
- **Error:** says what happened and what to do, including how to retry. Never a raw API error.
- **Success:** the content. Actions with visible feedback in under 100 ms (sending state, disabled button).

## 4. Accessibility and narrow screens

Everything works with the keyboard, focus is visible, and every field and icon button has a label. No horizontal scrolling at 390 px.

## 5. Tests

In `__tests__/`, mirroring the path of the tested file: the pure functions, each hook (success, error, empty) and each component with visible rules (what appears in each state, what happens on click). Test data and builders live there too.

## 6. Done when

- The project's typecheck, lint and tests ran now, and the output was read.
- The screen was seen running in the four states, wide and narrow, with no new console errors.
- For visual quality, use the `review-screen` skill.
