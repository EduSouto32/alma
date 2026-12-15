# Drawer

A surface that slides from an edge and shows content without hiding the context: an item's detail, filters, the cart. The rest of the screen stays in view.

## When to use

- Secondary content the person consults while the main screen stays in sight.
- A contextual action: opening a list's filters, viewing a row's detail, reviewing the cart.
- When there is width for the panel to coexist with the content; on a narrow screen it may take nearly the full width, but it still slides from an edge.
- A modal is for exclusive, blocking decisions. If the person can keep looking at the screen, it is a drawer.

## Triggers (HTML and state)

- `data-open="false|true"` on the container: the state drives the visuals; CSS does not animate from a loose class.
- `data-lado="esquerda|direita|baixo"` (left|right|bottom) sets where it comes from; one attribute, all three sides in the same CSS.
- The trigger carries `aria-controls` and `aria-expanded`; on open, `aria-expanded="true"`.
- While closed, the container is `inert`, so it receives no focus or reading; JS removes the attribute on open, before moving focus.
- On open, focus goes to the title or the first field; on close, it returns to the trigger.
- Esc closes, and so does a click on the darkened background when it exists; the close button is another explicit trigger.

```html
<button type="button" aria-controls="gaveta-filtros" aria-expanded="false" aria-haspopup="dialog">Filtros</button>

<aside id="gaveta-filtros" class="gaveta" role="dialog" aria-labelledby="titulo-filtros"
       data-lado="direita" data-open="false" inert>
  <h2 id="titulo-filtros" class="gaveta__titulo" tabindex="-1">Filtros</h2>
  ...
</aside>
```

## How (with the tokens)

Slide in from the edge with `transform`, close the same way, without animating layout.

```css
.gaveta {
  position: fixed;
  inset-block: 0;
  z-index: 50;
  width: min(420px, 92vw);
  background: var(--cor-superficie);
  opacity: 0;
  visibility: hidden;
  transition:
    transform var(--mov-duracao-base) var(--mov-ease-suave),
    opacity var(--mov-duracao-base) var(--mov-ease-suave),
    visibility 0s linear var(--mov-duracao-base);
}

.gaveta[data-lado="direita"] { inset-inline-end: 0; transform: translateX(100%); }
.gaveta[data-lado="esquerda"] { inset-inline-start: 0; transform: translateX(-100%); }
.gaveta[data-lado="baixo"] { inset-block: auto 0; inset-inline: 0; width: auto; transform: translateY(100%); }

.gaveta[data-open="true"] {
  opacity: 1;
  visibility: visible;
  transform: translate(0, 0);
  transition:
    transform var(--mov-duracao-lenta) var(--mov-ease-suave),
    opacity var(--mov-duracao-lenta) var(--mov-ease-suave),
    visibility 0s;
}
```

- The 100% movement is relative to the drawer itself: it does not need to know the screen width.
- Open in `--mov-duracao-lenta` (400ms), close in `--mov-duracao-base` (250ms); a shorter exit feels more agile.
- `visibility` delayed by the same duration truly closes the state, including for keyboard and screen readers.
- The background, when it blocks the screen, darkens with a short opacity, without sliding along; only the surface slides.
- `--mov-distancia-media` serves inner content that enters later, never the whole drawer.

## Don't

- Animate `width`, `left` or `inset` to open: it reflows the page and causes a jump. Use `transform`.
- Cover the whole screen with the drawer for no reason; if it must, it is a modal.
- Leave the background light and clickable when the drawer is blocking.
- Forget the closed state: without `visibility`/`inert`, the closed drawer still receives tab and reading.
- Stack two drawers competing for the same edge.

## Accessibility

- `role="dialog"` with `aria-labelledby` pointing to the title; `aria-modal="true"` only when there is a blocking background.
- Focus enters the drawer on open and is contained while the background is blocked; Esc closes.
- On close, return focus exactly to the trigger that opened it.
- Visible title at the top; the panel is not a nameless mystery.
- In `@media (prefers-reduced-motion: reduce)`, replace the slide with a short fade:

```css
@media (prefers-reduced-motion: reduce) {
  .gaveta[data-lado] {
    transform: none;
    transition: opacity var(--mov-duracao-rapida) linear, visibility 0s var(--mov-duracao-rapida);
  }
  .gaveta[data-lado][data-open="true"] {
    transition: opacity var(--mov-duracao-rapida) linear, visibility 0s;
  }
}
```
