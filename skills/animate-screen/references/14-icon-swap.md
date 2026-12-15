# Icon swap in the same slot

## When to use

For a button (or a fixed slot) whose icon represents the current state and changes when the state changes: play↔pause, menu↔close, eye open↔eye closed, sound↔mute. The two icons are the same information at opposite points, and the space is one — the swap happens inside it, without the surrounding content moving. Do not use it to swap icons between different screens (that is navigation), nor when the icons are not the same control toggling; if they are distinct actions, they are distinct buttons. If the swap carries text too, the text follows the text-swap reference, not this one.

## Triggers (HTML and state)

The two icons are stacked in the same box, occupying exactly the same space; only one is visible at a time. The state lives on the button, and the accessible label follows it:

```html
<button class="troca" type="button" aria-pressed="false" aria-label="Reproduzir" data-estado="parado">
  <span class="troca__camada troca__camada--play" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>
  <span class="troca__camada troca__camada--pause" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></span>
</button>
```

- The button is a grid and both layers sit in the same cell (`grid-area: 1 / 1`), centered.
- `data-estado` on the button (or the slot) drives the CSS; do not hand-swap a class in two places.
- The button's accessible text describes the next action or the current state, consistently across the product: with `aria-pressed`, the label names the control ("Reproduzir", i.e. Play) and `aria-pressed` says whether it is active; without it, `aria-label` changes to the action ("Pausar", i.e. Pause, while playing).
- The icons are decoration (`aria-hidden`); the meaning lives in the label.

## How (with the tokens)

A short cross-fade with a light scale and blur: the outgoing icon shrinks and blurs, the incoming one grows from slightly under full size and comes into focus. Both leave/arrive at the center of the same box, so nothing shifts.

```css
.troca {
  display: inline-grid;
  width: 44px; height: 44px;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.troca__camada {
  grid-area: 1 / 1;
  place-self: center;
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao),
              transform var(--mov-duracao-rapida) var(--mov-ease-padrao),
              filter var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.troca__camada--pause {
  opacity: 0;
  transform: scale(0.9);
  filter: blur(var(--mov-blur));
}
.troca[data-estado="tocando"] .troca__camada--play {
  opacity: 0;
  transform: scale(0.9);
  filter: blur(var(--mov-blur));
}
.troca[data-estado="tocando"] .troca__camada--pause {
  opacity: 1;
  transform: scale(1);
  filter: blur(0);
}
```

- Scale of 0.9, smaller than `--mov-escala-abertura` because on a 20px icon 0.96 is not visible; never above 1: without overshoot, the control feels firm.
- `--mov-duracao-rapida` is the ceiling: it is a control that responds to a click, and the swap must feel immediate. Blur and scale fit in that short time.
- Everything by `opacity`, `transform` and `filter` — properties the compositor animates without reflow.

## Don't

- Swap the icon glyph in the DOM (removing/inserting) without updating the accessible label: the screen reader announces the wrong control.
- Animate `width`, `height` or the button's size: the icons have different sizes and the button "jumps", pushing the layout beside it.
- Leave both icons side by side or in flow, one pushing the other; they share the same slot, overlapping.
- A long cross-fade (`--mov-duracao-base` or more) on an action button: it feels stuck and the click response disappears.
- Animating with a spring or bounce; here the motion is a state change, not a celebration.
- Rotating, bouncing or a "3D flip" between icons without reason — noise that communicates nothing beyond what the swap already says.

## Accessibility

- The button's label always reflects the real state: with `aria-pressed`, flip the boolean value; without it, change the `aria-label` ("Reproduzir" ↔ "Pausar"). The visual and the label change in the same commit.
- Keep focus on the button during the swap; do not recreate the element or move focus elsewhere.
- Visible focus (`:focus-visible`) over the icon, not clipped by `overflow: hidden`.
- Decorative icons with `aria-hidden="true"`; never duplicate the accessible name in both the SVG and the button.
- Contrast of the icon against the button background and of the focus against the surface, in both states; touch target at least 44×44px, even if the icon is smaller.
- Under `prefers-reduced-motion: reduce`, the swap is only a cross-fade, no scale or blur, and no noticeable delay:

```css
@media (prefers-reduced-motion: reduce) {
  .troca[data-estado] .troca__camada {
    transition: opacity var(--mov-duracao-rapida) linear;
    transform: none;
    filter: none;
  }
}
```
