---
name: review-motion
description: Audits the motion of an existing project against the motion-token scale and the rules of the animate-screen skill, and points out what to fix, per file, without editing. Use when asked to "review the animations", "the timing feels off", "align to the motion tokens", "audit transitions", or before delivering a screen with motion.
---

# Review motion

The yardstick is the `animate-screen` skill: the token scale (§2), timing rules (§3), gestures (§4), choreography (§5) and accessibility (§6). Open it before you start; this file covers only how to audit. If the project has its own tokens, those apply. This skill **does not edit**: the implementation applies the fixes, using `animate-screen`. Whole-screen review belongs to `review-screen`.

## 1. Match by use, never by the nearest number

A value is not wrong because it is 20 ms away from a token. It is wrong when it **does not fit what the motion does**. Find the use from the selector, the component and the state (closing a modal, tooltip, badge, shake, hover), and only then pick the token whose documented use matches. A 300 ms modal close becomes `--mov-duracao-rapida` (150 ms) because both are "closing a modal", even with different numbers. If the use matches no token, leave it as is and record "no matching use".

## 2. What to sweep

Go beyond the stylesheet: inline `style=`, CSS-in-JS, `<style>` inside components, Tailwind utilities (`duration-300`, `ease-[…]`), and JS animation (`element.animate`, `startViewTransition`, animation libraries, `setTimeout` that waits for a transition). Look for duration, easing, distance, scale and blur; read the `@keyframes` through the `animation` that triggers them.

For each motion, check:

- **Timing:** each rule in §3 of `animate-screen`, not just whether the value is on the scale.
- **Token exists:** `var(--…)` with no definition invalidates the whole declaration silently, and the animation disappears.
- **Selector matches:** every class and attribute in the CSS exists in the HTML, and something changes that attribute. `data-checked` on a native input, for example, never changes.
- **Gesture:** 1:1 while dragging, interruptible, with the decision made by speed and distance.
- **Choreography:** the direction matches the navigation, and the return is the reverse of the outbound.

## 3. Defects that fail the review

- `transition: all`: declare the properties.
- Animating `width`, `height`, `top`, `left`, `margin` or `box-shadow` when `transform` and `opacity` solve it. Accepted: the accordion's grid line and the small, isolated tab indicator.
- Layout jump, or animation on first render.
- `will-change` spread everywhere.
- A closed surface that still receives focus or clicks: missing `visibility: hidden` or `inert`.
- Reduced motion missing, or losing specificity to the state rule.
- Content that only appears if JS runs.
- A value or state hidden from screen readers by the animation's `aria-hidden`.
- An animation that does not work the second time: the attribute was not removed before returning.

## 4. See it running

Reading the CSS does not reveal lost specificity, trapped focus or a stroke that never draws. Run the screen and, for each interaction: open, close, interrupt mid-way, repeat, trigger the error, use only the keyboard, and turn on `prefers-reduced-motion` (in DevTools, under Rendering). If you cannot run it, say at the top that the audit was read-only.

## 5. How to deliver

A numbered list, grouped by file, with the §3 defects first and only what must change:

```
1. caminho/Painel.css:88 — closed, the panel still receives Tab — visibility: hidden at the end of the exit
2. caminho/Modal.css:42 — close modal: 300ms → var(--mov-duracao-rapida) — closing is faster than opening (250ms)
3. caminho/Lista.css:20 — stagger: 120ms → var(--mov-stagger) — 8 items × 120ms = 960ms, the last one looks late
```

Each line gives the location, what is wrong **and why** (the use, not the number), and the fix. "No matching use" items go on a separate line. At the end, how many items change, and the verdict: **aligned** or **needs adjustment**. Close by offering to apply the fixes.

## 6. Done when

You swept the CSS, inline styles, CSS-in-JS, utilities and JS; matched each value by its use; checked the timing rules and the §3 defects; saw it running, or said you did not; and the list carries only what changes, with the reason.
