# Text swap: a label that changes in place

## When to use

When a control's text changes in place to represent a state: "Save" becomes "Saving" and then "Saved", or a selector's value changes without leaving its spot. The element stays the same; only the inner content changes, and the swap must read as a state passing, not as an abrupt jump.

Do not use it for navigation between screens, nor for items that enter and leave a list — that is enter/exit, not a label swap. Also avoid it when the two texts say different things and the person needs to reread the control: then the change must be explicit, not disguised as a swap. The trigger is always a known state, never continuous typing.

## Triggers (HTML and state)

The control carries the current state in `data-state`; each visible text is a child with `data-phase="leaving|entering"` (leaving|entering). The control keeps the width of the longest label, so it does not jump.

```html
<button class="control" type="button" data-state="saving" aria-live="polite">
  <span class="text" data-phase="leaving" aria-hidden="true">Save</span>
  <span class="text" data-phase="entering">Saving</span>
</button>
```

- `data-state` identifies the transition (`save` → `saving` → `saved`, i.e. save → saving → saved).
- The outgoing text gets `data-phase="leaving"` and `aria-hidden`; the incoming one gets `data-phase="entering"`.
- `aria-live="polite"` is added only when the state must be announced. A purely visual label does not need it.
- At rest there is a single text, with no `data-phase`: the first render does not animate.
- The stable width comes from the container, with `min-inline-size` or an invisible sizer with the same metrics.

## How (with the tokens)

The outgoing text rises and blurs; the incoming one comes from below. Both occupy the same grid cell, and the old one is removed when its animation ends.

```css
.control {
  display: inline-grid;
  align-items: center;
  justify-items: center;
  min-inline-size: var(--control-width, 10ch);
  overflow: hidden;
}
.control .text { grid-area: 1 / 1; white-space: nowrap; }

.control .text[data-phase="leaving"] {
  animation: text-exit var(--mov-duration-fast) var(--mov-ease-standard) both;
}
.control .text[data-phase="entering"] {
  animation: text-enter var(--mov-duration-fast) var(--mov-ease-standard) both;
}

@keyframes text-exit {
  from { opacity: 1; transform: none; filter: blur(0); }
  to   { opacity: 0; transform: translateY(calc(var(--mov-distance-short) * -1)); filter: blur(var(--mov-blur)); }
}
@keyframes text-enter {
  from { opacity: 0; transform: translateY(var(--mov-distance-short)); filter: blur(var(--mov-blur)); }
  to   { opacity: 1; transform: none; filter: blur(0); }
}
```

The JS switches `data-state`, marks the old text as `leaving`, and mounts the new one as `entering` in the same frame; on `animationend`, it removes the old one and strips `data-phase` from the new one. The swap is short because the control must respond to a touch.

## Don't

- Let the button's width follow the text. On each swap the control jumps and the neighboring layout moves.
- Use a long transition (`--mov-duration-base` or more) on a control that must respond immediately.
- Change the text inside `aria-live` on every keystroke; that turns a selector into a machine gun of announcements.
- Overlap the two still texts, with no outgoing one while the other enters: it becomes an illegible blur.
- Animate with a large displacement; the swap is micro and the eye should not chase the label.

## Accessibility

- Keep focus on the control itself, swapping only the inner text; never recreate the whole button.
- Announce the relevant state once per transition, with `aria-live="polite"`; the outgoing text stays `aria-hidden`.
- The accessible name follows the visible text; if the label changes, the announcement changes with it at the same moment.
- With `prefers-reduced-motion`, replace the displacement and blur with a short cross-fade, keeping the width stable:

```css
@media (prefers-reduced-motion: reduce) {
  .control .text[data-phase="leaving"] {
    animation: text-fade-exit var(--mov-duration-fast) linear both;
  }
  .control .text[data-phase="entering"] {
    animation: text-fade-enter var(--mov-duration-fast) linear both;
  }
  @keyframes text-fade-exit { from { opacity: 1; } to { opacity: 0; } }
  @keyframes text-fade-enter { from { opacity: 0; } to { opacity: 1; } }
}
```
