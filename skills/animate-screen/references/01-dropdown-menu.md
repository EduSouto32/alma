# Dropdown menu

A surface anchored to the control that opened it. It grows from its origin — the trigger itself — and moves outward from it, never appearing in the middle of the screen. The motion says "this came from here", so the eye does not have to search for what appeared.

## When to use

- A trigger opens a surface attached to it: action menu, value picker, short option list, account popover.
- The content is small and quick to read; if it grows large or needs a long form, it is a modal, not a menu.
- There is a visible, stable anchor (button, icon, field). Without a clear trigger there is nothing to grow from: use a modal.
- The position can be computed from the trigger and, when space runs out, flipped to the opposite side without losing the origin.

## Triggers (HTML and state)

- `data-open="true|false"` on the surface container is the only source of truth for open. CSS does not guess state from a loose class.
- `data-origin="top|bottom|left|right"` says which edge of the surface touches the trigger; CSS turns it into `transform-origin`. For an anchor outside the flow (context menu), write the point to `--menu-origin` on the element itself.
- On the trigger: `aria-expanded` reflects the state, `aria-controls` points to the surface's id, and `aria-haspopup="menu"` when it is an action menu.
- On the surface: `role="menu"`, items with `role="menuitem"`, `tabindex="-1"` for arrow-key navigation.
- Closing: click outside (a listener on the document, not on the page background), `Esc`, and selecting an item. When closing, the state goes to `false` before the visual hide.

```html
<div class="anchor">
  <button type="button" id="open-actions" aria-haspopup="menu" aria-expanded="false" aria-controls="actions-menu">Actions</button>
  <div class="dropdown-menu" id="actions-menu" role="menu" aria-labelledby="open-actions" data-open="false" data-origin="top">
    <button type="button" role="menuitem" tabindex="-1">Rename</button>
    <button type="button" role="menuitem" tabindex="-1">Duplicate</button>
  </div>
</div>
```

## How (with the tokens)

- Open in `--mov-duration-base`, close in `--mov-duration-fast`.
- A scale `transform` from `--mov-scale-open` up to `1`, with `transform-origin` set to the edge of the trigger matching `data-origin`. A menu that opens downward grows from the top, along the button's axis.
- Opacity rises with it, from `0` to `1`, over the same time. Never opacity alone: without scale, the menu "blinks".
- `--mov-ease-soft` on open: starts fast and settles, as if it leaves the trigger.
- Closing uses `--mov-ease-standard`. The exit is less watched; speed gives control back.
- When closing, wait for the transition to end before applying `visibility: hidden` and `pointer-events: none`, keeping the node mounted. Without this, an invisible menu is left catching clicks.

```css
.anchor { position: relative; display: inline-block; }
.dropdown-menu {
  position: absolute;
  inset-block-start: 100%;
  inset-inline-start: 0;
  z-index: 40;
  transform-origin: var(--menu-origin, top);
  opacity: 0;
  transform: scale(var(--mov-scale-open));
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity var(--mov-duration-fast) var(--mov-ease-standard),
    transform var(--mov-duration-fast) var(--mov-ease-standard),
    visibility 0s var(--mov-duration-fast);
}
.dropdown-menu[data-origin="bottom"] { --menu-origin: bottom; inset-block: auto 100%; }
.dropdown-menu[data-origin="left"] { --menu-origin: left; inset-block-start: 0; inset-inline-start: 100%; }
.dropdown-menu[data-origin="right"] { --menu-origin: right; inset-block-start: 0; inset-inline: auto 100%; }
.dropdown-menu[data-open="true"] {
  opacity: 1;
  transform: scale(1);
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--mov-duration-base) var(--mov-ease-soft),
    transform var(--mov-duration-base) var(--mov-ease-soft),
    visibility 0s;
}
@media (prefers-reduced-motion: reduce) {
  .dropdown-menu {
    transform: none;
    transition: opacity var(--mov-duration-micro) linear, visibility 0s var(--mov-duration-micro);
  }
  .dropdown-menu[data-open="true"] {
    transform: none;
    transition: opacity var(--mov-duration-micro) linear, visibility 0s;
  }
}
```

## Don't

- Animate the page container, the screen wrapper or the `body`. The motion belongs to the surface, never to the background.
- Grow from the center when the menu is anchored: it looks like a disguised modal and breaks the reading of origin.
- Leave the menu in the DOM without `visibility: hidden` and `pointer-events: none` when closed — it becomes a click trap.
- Animate the `height` of variable-size content: the height jumps and the text reflows mid-motion. Scale and opacity are enough.
- Shift the menu with a large `translateY`: it looks like it falls from far away and loses its anchor. At most a short displacement (up to `--mov-distance-base`).
- Close more slowly than you open. A dragged-out exit kills the feeling of responsiveness.

## Accessibility

- On open, move focus to the menu's first item. On close by `Esc` or click outside, return focus to the trigger.
- `Esc` closes and returns focus; arrows move between items; `Home` and `End` go to the first and last.
- `aria-expanded` on the trigger tracks the state. `aria-controls` links the trigger to the surface for screen readers.
- With `prefers-reduced-motion: reduce`, no scale and no displacement: only a short fade of `--mov-duration-micro`. The menu appears in place.
- Contrast and visible focus on the active item do not depend on the animation; reduced motion must not hide the navigation cursor.
