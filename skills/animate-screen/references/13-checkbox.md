# Checkbox: check and uncheck

## When to use

For a multiple choice made with a click that counts only there: ticking options in a list, accepting a term ("I agree"), filtering items. The state is the result of a one-off action, not a preference that stays in effect afterward — that is why it differs from the toggle: a switch turns on something that persists, while a checkbox marks the choice of the moment and is read as such. A lone checkbox does not represent a configuration's on/off; if that is the case, use `08-toggle.md`. Progress markers or single choice ("pick one of these") are not checkboxes either: the first is the whole flow, the second is a radio.

## Triggers (HTML and state)

Start with the native `input type="checkbox"` inside a `<label>`; the browser already provides focus, keyboard and screen reader support. Customize only if the design demands it, keeping the real input in the DOM and accessible (not `display: none`). The CSS reads `:checked` from the input itself, so checking works without JS:

```html
<label class="box">
  <input type="checkbox" class="box__input" checked>
  <span class="box__mark" aria-hidden="true">
    <svg viewBox="0 0 16 16"><path class="box__check" d="M3 8.5l3.5 3.5L13 5" pathLength="100"/></svg>
  </span>
  <span class="box__text">I agree to the terms</span>
</label>
```

- The visual state comes from `:checked` through a sibling selector: `.box__mark` comes right after the input. Do not mirror the state in an attribute or class, which fall behind when the user clicks.
- The check is an SVG with `stroke-dasharray`/`stroke-dashoffset`; `pathLength="100"` normalizes the stroke length.
- The native input stays focusable and operable; the visual is the layer on top, not a substitute.

## How (with the tokens)

When checked, the box fills first (background color, border) and only then the stroke draws, in sequence — not at the same time. When unchecked, be faster and simpler: the box empties and the stroke can vanish by opacity, without retracing the path backwards.

```css
.box {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  cursor: pointer;
}
.box__input {
  position: absolute;
  width: 18px; height: 18px;
  margin: 0;
  opacity: 0;
}
.box__input:focus-visible + .box__mark {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.box__mark {
  display: grid; place-items: center;
  width: 18px; height: 18px;
  border: 1.5px solid var(--color-border);
  border-radius: 4px;
  background: transparent;
  transition: background-color var(--mov-duration-fast) var(--mov-ease-standard),
              border-color var(--mov-duration-fast) var(--mov-ease-standard);
}
.box__input:checked + .box__mark {
  background: var(--color-accent);
  border-color: var(--color-accent);
}

.box__check {
  fill: none;
  stroke: var(--color-on-accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  opacity: 0;
  transition: opacity var(--mov-duration-micro) var(--mov-ease-standard),
              stroke-dashoffset 0s var(--mov-duration-micro);
}
.box__input:checked + .box__mark .box__check {
  opacity: 1;
  stroke-dashoffset: 0;
  transition: opacity 0s var(--mov-duration-micro),
              stroke-dashoffset var(--mov-duration-fast) var(--mov-ease-standard)
              var(--mov-duration-micro);
}
```

- The fill must start before the stroke; the short delay (`--mov-duration-micro`) on `stroke-dashoffset` ensures the check appears over the already-colored box, not over the empty one.
- When unchecking, the stroke vanishes by opacity in `--mov-duration-micro` and only then returns to its start, invisible; the color goes with it. Do not redraw the path in reverse.

## Don't

- Use a clickable `div`/`span` as a checkbox without `role="checkbox"`, `aria-checked` and keyboard support; it looks like a checkbox and is not one.
- Hide the input with `display: none` or `visibility: hidden` and lose focus and keyboard with it; for a custom look, keep it accessible (visually hidden, not removed).
- Animate the box's `width`, `height`, `margin` or `padding`: it changes the surrounding layout and stutters in long lists; the box has a fixed size, and what changes is color and stroke.
- A stroke that "draws" slowly for an instant action: checking must feel immediate; if the check drawing exceeds `--mov-duration-fast`, it is too slow.
- Drawing the check in a loop, pulsing it or bouncing it on check; a check that appears settles it, the rest is noise.
- Communicating state by background color alone; the stroke's presence or absence is the difference left for people who cannot see color.

## Accessibility

- The native input with an associated `label` is the base: clicking the text checks it, Tab reaches it, Space toggles. The custom visual is `aria-hidden`; the real state lives in the input.
- Visible focus on the box (ring on `:focus-visible`), never removed without a substitute; if the border is the only focus indicator, it changes shape beyond color.
- Contrast of the checked box against the background and of the stroke against the fill, in both states; touch target at least 44×44px, with the clickable area covering the text when there is one.
- The `aria-label`/`label` text describes the choice ("Receive news by email"), not "tick here".
- Under `prefers-reduced-motion: reduce`, checking applies instantly, with no animated stroke: box and check appear in their final state immediately.

```css
@media (prefers-reduced-motion: reduce) {
  .box__mark, .box__check,
  .box__input:checked + .box__mark .box__check {
    transition: none;
  }
}
```
