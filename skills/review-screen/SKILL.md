---
name: review-screen
description: Reviews an implemented screen or component against the owner's design bar and points out what to fix, by priority. Use when asked to review, evaluate or approve a screen, and before delivering a new screen.
---

# Review a screen

The bar is in the global `CLAUDE.md`, under "Design standard": references Apple, Airbnb, Linear, Stripe and Vercel; dark-first; nothing that looks like a template.

## 1. See the screen, not just the code

Run the app and capture each state (loading, empty, error, success) at 390, 768 and 1440 px, in dark and in light theme if there is one. If you cannot render it, say so at the top of the review and review only the code. A review without seeing the screen is a partial review.

If the owner cited a reference, compare side by side: the same state and the same width.

## 2. What to look at

- **First impression:** does it look like a template? Could it belong to any product? What is its own? Does it repeat any item from the `design-screen` habits list?
- **Hierarchy:** one main thing per screen; the eye knows where to start; secondary elements recede.
- **Typography:** a scale with few sizes, weights with a function, comfortable line height, tabular numbers in tables and values.
- **Space:** only the project's spacing tokens; consistent rhythm; alignment to a grid.
- **Color:** only the tokens; contrast of 4.5:1 for text and 3:1 for controls; color is never the only signal of state.
- **States:** loading in the shape of the content; empty with a next step; an error that says what to do; hover, focus, active and disabled on every control.
- **Motion:** feedback in under 100 ms; the rest belongs to the `review-motion` skill, which audits timing, tokens, layout jumps and `prefers-reduced-motion`.
- **Accessibility:** everything reachable by keyboard, in the right order; visible focus; labels on fields and icons; targets at least 24 px (44 px on touch).
- **Text:** buttons start with a verb; no technical jargon for the user; the same term for the same thing across the screen.
- **Narrow screen:** no horizontal scrolling; nothing cut off or overlapping; primary actions within reach.

## 3. How to deliver

Group by severity:

- **Blocks:** breaks use, accessibility or trust (missing state, failed contrast, broken layout).
- **Important:** pulls it away from the bar (confusing hierarchy, a fixed value outside the tokens, template look).
- **Polish:** a detail that separates good from excellent.

Each item says where it is (`arquivo:linha` or the capture), what is wrong, and how to fix it. End with the verdict: **approved** or **needs adjustment**. Only make the fixes if asked.
