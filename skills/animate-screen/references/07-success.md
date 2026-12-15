# Success: confirming a completed action

## When to use

When an action has finished and deserves a short moment of confirmation: payment processed, file sent, change saved. It is the transition from "processing" to "done", not a celebration that stays on screen. Once the moment passes, the screen returns to rest and the result stays readable — the text and the state say "done"; the animation only reinforces the change. If the action is trivial and the feedback is already visible (a field appears, a row disappears), do not add an animated check on top.

## Triggers (HTML and state)

A container with `data-state="processing|success|error"` (processing|success|error) holds the state machine; CSS reacts to the attribute, not to loose classes. The result text goes in an element with `role="status"` and `aria-live="polite"`, so the change is announced without interrupting. The SVG has one stroke per result, the check and the X, and only the current state's one shows; `pathLength` normalizes the length to 100 per stroke (the X has two, hence 200), so `stroke-dasharray` and `stroke-dashoffset` work as 100 in any drawing. The icon, with relative positioning, hosts the optional highlight ring; on a screen that already opens in `success`, render it without the ring.

```html
<div class="result" data-state="processing">
  <span class="result__icon" aria-hidden="true">
    <span class="ring"></span>
    <svg class="check" viewBox="0 0 24 24">
      <path class="stroke stroke--check" d="M4 12.5 10 18 20 6" pathLength="100" />
      <path class="stroke stroke--cross" d="M6 6 18 18M18 6 6 18" pathLength="200" />
    </svg>
  </span>
  <p role="status" aria-live="polite">Saving...</p>
</div>
```

## How (with the tokens)

The block enters with a fade plus a light scale: `opacity` from 0 to 1 and `transform: scale(var(--mov-scale-open))` to `1`, with `--mov-ease-soft` over `--mov-duration-base`. The stroke draws along with it, with `stroke-dashoffset` from `100` to `0` over `--mov-duration-emphasis` (or `--mov-duration-base` on more restrained screens), same soft curve. The highlight ring, success only, starts at the icon's size, grows and fades once, without bounce. The text changes from "processing" to the result at the moment the state changes, not at the end of the animation, so the screen reader does not wait.

```css
.result { transition: opacity var(--mov-duration-base) var(--mov-ease-soft),
                         transform var(--mov-duration-base) var(--mov-ease-soft); }
.result[data-state="processing"] { opacity: 0.6; transform: scale(var(--mov-scale-open)); }

.result__icon { position: relative; display: inline-block; width: 48px; height: 48px; }
.check { width: 100%; height: 100%; }

.stroke {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 100 101;
  stroke-dashoffset: 100;
  opacity: 0;
}
.result[data-state="success"] .stroke--check,
.result[data-state="error"] .stroke--cross {
  opacity: 1;
  stroke-dashoffset: 0;
  transition: stroke-dashoffset var(--mov-duration-emphasis) var(--mov-ease-soft);
}

.ring {
  position: absolute;
  inset: 0;
  border: 2px solid currentColor;
  border-radius: 50%;
  opacity: 0;
}
.result[data-state="success"] .ring {
  animation: ring-once var(--mov-duration-emphasis) var(--mov-ease-soft);
}
@keyframes ring-once {
  from { transform: scale(1); opacity: 0.45; }
  to   { transform: scale(1.4); opacity: 0; }
}
```

## Don't

- Confetti, particle bursts or fireworks on every completed action; on a small action this is noise.
- Replay the animation on every re-render or on unrelated state changes; trigger only on the real transition to `success`/`error`.
- Block the screen or disable the interface while the check draws; the moment is decorative and must not hold the person.
- Bounce or decorative wobble on the check; confirmation is serious, not a toy.
- Leave the `success` state blinking in a loop; it rests on the result until the next state.

## Accessibility

Announce the result through the `role="status"` region with `aria-live="polite"`, without stealing focus from where the person is. Do not rely on color alone (green/red) to communicate: the text carries the result. Under `prefers-reduced-motion: reduce`, the check appears static, with no animated stroke and no ring, no motion at all; the confirmation stays clear through the text and the icon already drawn.

```css
@media (prefers-reduced-motion: reduce) {
  .result[data-state] { transform: none; transition: none; }
  .result[data-state] .stroke { transition: none; }
  .result[data-state] .ring { animation: none; }
}
```
