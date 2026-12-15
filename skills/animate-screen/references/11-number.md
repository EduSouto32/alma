# Number: value change

## When to use

A numeric value updates and the transition exists so the reader notices it changed. There are two cases, and treating them the same is the most common mistake:

- **Event** — the number is a milestone and deserves to be noticed at the moment it changes: points earned, level reached, a calculation result, balance after an operation. It happens rarely and can have presence.
- **Frequent** — the number follows live data: dashboard, stopwatch, market ticker, a count that climbs by itself. The change is discreet, almost silent; the motion only avoids the abrupt jump of the digit.

If the number changes neither from an action nor from new data, do not animate it. The first render enters static.

## Triggers (HTML and state)

- `data-type="event|frequent"` (type) picks the choreography; `data-trend="goesUp|goesDown"` (trend: up|down) sets the direction of the motion and an optional color, never color alone.
- `font-variant-numeric: tabular-nums` on the value, so every digit takes the same width and the layout does not jump when 9 becomes 10.
- In the frequent case, each digit has its own slot (`.home`), where the outgoing and incoming digits overlap: only the digit that changed animates, the rest stays still.
- The loose digits are `aria-hidden`; the whole value goes in a single text for the screen reader (`.sr-only`), updated together.
- `data-changed` (changed) marks the change in the event case: it is set by JS, never on the first render, and removed when the animation ends.
- `aria-live` only in the event case, and only when the value matters and does not change every second.

```html
<!-- event: the whole value enters -->
<span class="number" data-type="event" data-trend="goesUp" role="status" aria-live="polite">
  <span class="valor">1.240</span>
</span>

<!-- frequent: no live region; 88 has just become 87 -->
<span class="number" data-type="frequent" data-trend="goesDown">
  <span class="sr-only">87</span>
  <span class="digits" aria-hidden="true">
    <span class="home"><span class="digit" data-phase="stopped">8</span></span>
    <span class="home">
      <span class="digit" data-phase="leaving">8</span>
      <span class="digit" data-phase="entering">7</span>
    </span>
  </span>
</span>
```

## How (with the tokens)

Event: the value enters displaced and grows with a slight overshoot. `--mov-ease-spring` gives the contained bounce; the distance is `--mov-distance-base`, the duration `--mov-duration-emphasis`. The sign comes from `data-trend`.

Frequent: the digit that changed exits one way and the new one enters from the other, with `--mov-duration-fast` and `--mov-distance-short`, curve `--mov-ease-soft`, no spring. It is a short cross-fade, not a casino reel.

```css
.number { --signal: 1; font-variant-numeric: tabular-nums; }
.number .valor,
.number .digit { display: inline-block; }
.number[data-trend="goesDown"] { --signal: -1; }

/* event */
.number[data-type="event"] .valor[data-changed] {
  animation: event-number var(--mov-duration-emphasis) var(--mov-ease-spring);
}
@keyframes event-number {
  from { opacity: 0; transform: translateY(calc(var(--mov-distance-base) * var(--signal))) scale(0.92); }
  to   { opacity: 1; transform: none; }
}

/* frequent: only the swapped digit moves */
.number .digits { display: inline-flex; } /* no HTML whitespace between the digits */
.number .home { display: inline-grid; }
.number .home > .digit { grid-area: 1 / 1; }
.number[data-type="frequent"] .digit[data-phase="leaving"] {
  animation: digit-exit var(--mov-duration-fast) var(--mov-ease-soft) forwards;
}
.number[data-type="frequent"] .digit[data-phase="entering"] {
  animation: digit-enter var(--mov-duration-fast) var(--mov-ease-soft);
}
@keyframes digit-exit {
  from { opacity: 1; transform: none; }
  to   { opacity: 0; transform: translateY(calc(var(--mov-distance-short) * var(--signal) * -1)); }
}
@keyframes digit-enter {
  from { opacity: 0; transform: translateY(calc(var(--mov-distance-short) * var(--signal))); }
  to   { opacity: 1; transform: none; }
}
```

In the frequent case, JS marks the old digit as `leaving` (leaving), puts the new one as `entering` (entering) in the same slot, and removes the old one on `animationend`. In the event case, changing the text does not restart the animation; the attribute does:

```js
function markChange(valor, text) {
  valor.textContent = text;
  valor.removeAttribute('data-changed');
  void valor.offsetWidth; // without this, the second change does not animate
  valor.setAttribute('data-changed', '');
  valor.addEventListener('animationend', () => valor.removeAttribute('data-changed'), { once: true });
}
```

## Don't

- A 3D drum, roulette or column spinning on the dashboard; on a frequent number this is noise and hurts reading.
- Re-animating on every fast tick; above ~1 change per second the motion turns into flicker.
- Letting the number's width vary without `tabular-nums`; the neighboring text jumps with it.
- Using the event pop on a live counter, or the discreet fade on a milestone that should be noticed.
- Animating the first render; the first value appears still.

## Accessibility

- `tabular-nums` keeps the value stable and readable while it changes.
- `aria-live="polite"` only on the event, so it does not chatter on every frequent update; a live counter stays outside the live region and is read when the person wants it.
- The final value must be readable at the end of the animation; do not hide the number behind low opacity for too long.
- With `prefers-reduced-motion`, replace scrolling and overshoot with a short fade, no displacement:

```css
@media (prefers-reduced-motion: reduce) {
  .number[data-type="event"] .valor[data-changed],
  .number[data-type="frequent"] .digit[data-phase="entering"] {
    animation: number-appear var(--mov-duration-fast) linear;
  }
  .number[data-type="frequent"] .digit[data-phase="leaving"] {
    animation: number-vanish var(--mov-duration-fast) linear forwards;
  }
  @keyframes number-appear { from { opacity: 0; } to { opacity: 1; } }
  @keyframes number-vanish { from { opacity: 1; } to { opacity: 0; } }
}
```
