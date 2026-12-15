---
name: design-screen
description: Sets the visual direction and builds a new screen or component to the owner's design bar. Use before writing the visuals of a new screen, when redesigning an existing one, or when asked for an interface at the level of the references (Apple, Linear, Stripe, Vercel).
---

# Design a screen

The bar is in the global `CLAUDE.md`, under "Design standard". This skill explains how to reach it. Folder structure and build order come from the `frontend-feature` skill; review comes from `review-screen`.

## 1. Before the code: direction

Write it in a few lines, and show it to the owner when the screen is new or a highlight:

- **What is its own:** the idea, data or interaction that makes the screen this product's and not any other's.
- **Hierarchy:** the one main thing, and what recedes.
- **Palette, type scale and spacing,** taken from the project's tokens. A value without a token only when none exists, and then it becomes a token.
- **Motion:** what moves and why (see `animate-screen`). Motion without a function stays out.

If the project already has screens, open the most recent well-resolved one and use it as the model for visual language: the new screen belongs to the same family.

## 2. Habits to avoid

Stock moves that give away a screen built without direction:

- Cream or beige background as a shortcut for "elegant".
- One word of the title in italics or another color as emphasis.
- Section labels numbered "01 / 02 / 03".
- Generic purple or violet gradient; glow, blur or background aurora with no function.
- Everything in cards with the same border and shadow; a card inside a card.
- A grid of three identical cards with icon, title and one sentence.
- A decorative icon next to every title; an emoji in place of an icon.
- Light gray text that is too faint on a dark background.
- Radius, shadow and font weight varying without a rule.
- Motion without a function: animation that does not show state, origin or loading.
- Several elements animating at once, unrelated, competing for attention.

When one of the owner's screens repeats a pattern not listed here, add it to this list in soul-agents (`skills/design-screen/SKILL.md`), with a commit and push.

## 3. Build

- Project primitives and tokens first; a new visual component only if none fits.
- Typography with few sizes, weight with a function, and tabular numbers in values and tables.
- Dark-first. If there is a light theme, it gets the same care, not an inversion.
- All states (loading, empty, error, success) and all control states (hover, focus, active, disabled).
- Motion through the `animate-screen` skill: timing rules, tokens and `prefers-reduced-motion`.

## 4. Done when

The screen was seen running in each state, wide and narrow; no item from the habits list appears; and it passed `review-screen`.
