# Dropdown menu

A surface anchored to the control that opened it. It grows from its origin — the trigger itself — and moves outward from it, never appearing in the middle of the screen. The motion says "this came from here", so the eye does not have to search for what appeared.

## When to use

- A trigger opens a surface attached to it: action menu, value picker, short option list, account popover.
- The content is small and quick to read; if it grows large or needs a long form, it is a modal, not a menu.
- There is a visible, stable anchor (button, icon, field). Without a clear trigger there is nothing to grow from: use a modal.
- The position can be computed from the trigger and, when space runs out, flipped to the opposite side without losing the origin.

## Triggers (HTML and state)

- `data-open="true|false"` on the surface container is the only source of truth for open. CSS does not guess state from a loose class.
- `data-origin="top|bottom|left|right"` says which edge of the surface touches the trigger; CSS turns it into `transform-origin`. For an anchor outside the flow (context menu), write the point to `--menu-origem` on the element itself.
- On the trigger: `aria-expanded` reflects the state, `aria-controls` points to the surface's id, and `aria-haspopup="menu"` when it is an action menu.
- On the surface: `role="menu"`, items with `role="menuitem"`, `tabindex="-1"` for arrow-key navigation.
- Closing: click outside (a listener on the document, not on the page background), `Esc`, and selecting an item. When closing, the state goes to `false` before the visual hide.

```html
<div class="ancora">
  <button type="button" id="abrir-acoes" aria-haspopup="menu" aria-expanded="false" aria-controls="menu-acoes">Ações</button>
  <div class="menu-suspenso" id="menu-acoes" role="menu" aria-labelledby="abrir-acoes" data-open="false" data-origin="top">
    <button type="button" role="menuitem" tabindex="-1">Renomear</button>
    <button type="button" role="menuitem" tabindex="-1">Duplicar</button>
  </div>
</div>
```

## How (with the tokens)

- Open in `--mov-duracao-base`, close in `--mov-duracao-rapida`.
- A scale `transform` from `--mov-escala-abertura` up to `1`, with `transform-origin` set to the edge of the trigger matching `data-origin`. A menu that opens downward grows from the top, along the button's axis.
- Opacity rises with it, from `0` to `1`, over the same time. Never opacity alone: without scale, the menu "blinks".
- `--mov-ease-suave` on open: starts fast and settles, as if it leaves the trigger.
- Closing uses `--mov-ease-padrao`. The exit is less watched; speed gives control back.
- When closing, wait for the transition to end before applying `visibility: hidden` and `pointer-events: none`, keeping the node mounted. Without this, an invisible menu is left catching clicks.

```css
.ancora { position: relative; display: inline-block; }
.menu-suspenso {
  position: absolute;
  inset-block-start: 100%;
  inset-inline-start: 0;
  z-index: 40;
  transform-origin: var(--menu-origem, top);
  opacity: 0;
  transform: scale(var(--mov-escala-abertura));
  visibility: hidden;
  pointer-events: none;
  transition:
    opacity var(--mov-duracao-rapida) var(--mov-ease-padrao),
    transform var(--mov-duracao-rapida) var(--mov-ease-padrao),
    visibility 0s var(--mov-duracao-rapida);
}
.menu-suspenso[data-origin="bottom"] { --menu-origem: bottom; inset-block: auto 100%; }
.menu-suspenso[data-origin="left"] { --menu-origem: left; inset-block-start: 0; inset-inline-start: 100%; }
.menu-suspenso[data-origin="right"] { --menu-origem: right; inset-block-start: 0; inset-inline: auto 100%; }
.menu-suspenso[data-open="true"] {
  opacity: 1;
  transform: scale(1);
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--mov-duracao-base) var(--mov-ease-suave),
    transform var(--mov-duracao-base) var(--mov-ease-suave),
    visibility 0s;
}
@media (prefers-reduced-motion: reduce) {
  .menu-suspenso {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear, visibility 0s var(--mov-duracao-micro);
  }
  .menu-suspenso[data-open="true"] {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear, visibility 0s;
  }
}
```

## Don't

- Animate the page container, the screen wrapper or the `body`. The motion belongs to the surface, never to the background.
- Grow from the center when the menu is anchored: it looks like a disguised modal and breaks the reading of origin.
- Leave the menu in the DOM without `visibility: hidden` and `pointer-events: none` when closed — it becomes a click trap.
- Animate the `height` of variable-size content: the height jumps and the text reflows mid-motion. Scale and opacity are enough.
- Shift the menu with a large `translateY`: it looks like it falls from far away and loses its anchor. At most a short displacement (up to `--mov-distancia-base`).
- Close more slowly than you open. A dragged-out exit kills the feeling of responsiveness.

## Accessibility

- On open, move focus to the menu's first item. On close by `Esc` or click outside, return focus to the trigger.
- `Esc` closes and returns focus; arrows move between items; `Home` and `End` go to the first and last.
- `aria-expanded` on the trigger tracks the state. `aria-controls` links the trigger to the surface for screen readers.
- With `prefers-reduced-motion: reduce`, no scale and no displacement: only a short fade of `--mov-duracao-micro`. The menu appears in place.
- Contrast and visible focus on the active item do not depend on the animation; reduced motion must not hide the navigation cursor.
