# Tooltip (floating label)

A short label that answers "what does this control do?" when it has no visible text. It appears near the trigger and returns to it, without taking more attention than the control itself.

## When to use

- A control with no visible label — an icon button, a toolbar button — that needs to explain itself on mouse hover or keyboard focus.
- One line of supporting information: the action's name, the keyboard shortcut, a short hint that helps but is not required.
- Never as the only place for essential information. If the person needs the text to act, it belongs on the screen, not in a bubble that depends on hover.
- Only when there is a stable anchor (the trigger) to position the bubble from. Without an anchor, it is not a tooltip.

## Triggers (HTML and state)

The trigger announces the text, and the bubble identifies itself as its description:

```html
<span class="com-dica">
  <button type="button" aria-describedby="dica-salvar" aria-label="Salvar">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">...</svg>
  </button>
  <span class="tooltip" role="tooltip" id="dica-salvar" data-open="false">Salvar (Ctrl+S)</span>
</span>
```

- `role="tooltip"` and an `id` on the bubble; `aria-describedby` on the trigger points to that `id`. Keep the node mounted and toggle `data-open="true|false"`; do not recreate the element on every open.
- Opens on `pointerenter` of `.com-dica` and on focus of the trigger (keyboard); the short delay is in the CSS.
- Closes on `pointerleave` of `.com-dica`, on `blur` and on `Esc`, immediately. The container wraps trigger and bubble, and the `::after` covers the gap between them: the pointer crosses without closing it.
- Do not depend on the native `title` as the only route — it does not animate, cannot be styled and disappears without control.

## How (with the tokens)

A fade with a minimal scale and a short displacement, leaving from the trigger.

```css
.com-dica { position: relative; display: inline-block; }
.tooltip {
  position: absolute;
  inset-block-end: calc(100% + var(--mov-distancia-base));
  inset-inline-start: 0;
  z-index: 80;
  width: max-content;
  max-width: 24ch;
  visibility: hidden;
  opacity: 0;
  transform: scale(0.98) translateY(var(--mov-distancia-curta));
  transform-origin: var(--tooltip-origem, bottom);
  pointer-events: none;
  transition:
    opacity 0s linear,
    transform 0s linear,
    visibility 0s linear;
}
.tooltip::after {
  content: "";
  position: absolute;
  inset: 100% 0 auto;
  height: var(--mov-distancia-base);
}
.tooltip[data-open="true"] {
  visibility: visible;
  pointer-events: auto;
  opacity: 1;
  transform: scale(1) translateY(0);
  transition:
    opacity var(--mov-duracao-rapida) var(--mov-ease-saida) var(--mov-duracao-micro),
    transform var(--mov-duracao-rapida) var(--mov-ease-saida) var(--mov-duracao-micro);
}
```

- Opens in `--mov-duracao-rapida` with `--mov-ease-saida`, preceded by the `--mov-duracao-micro` delay: the bubble waits for the pointer to settle before appearing.
- Scale from `0.98` to `1` and a displacement of `--mov-distancia-curta`: enough to show where it came from, far from a "pop".
- `transform-origin` and position are computed from the trigger's origin, so the bubble grows from the right side.
- Instant exit (`0s` transitions): in the closed state there is no animation; the bubble simply goes.

## Don't

- Use a tooltip for text that should be visible on screen — the information vanishes for anyone not using a mouse.
- Show only on hover: keyboard users need the same label on focus.
- A slow exit or a long fade: the bubble should disappear as soon as the person leaves.
- Cut the text on one line without wrapping: set `max-width` and allow line breaks instead of hiding the end.
- Let the bubble disappear while the pointer crosses the gap to it; keep the hover bridge between trigger and bubble.
- Animate a large scale, a spring or a long displacement: it is a label, not a highlight.

## Accessibility

- Also appears on keyboard focus, not only on hover; the trigger has `aria-describedby` tied to the bubble.
- `Esc` closes without moving focus; when open, the bubble accepts the pointer over it (WCAG 1.4.13), and when closed it captures nothing.
- It is not the only place for information: screen reader and keyboard users reach the same text another way when it matters.
- With `prefers-reduced-motion: reduce`, only a fade, no scale or displacement:

```css
@media (prefers-reduced-motion: reduce) {
  .tooltip,
  .tooltip[data-open="true"] {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear;
  }
}
```
