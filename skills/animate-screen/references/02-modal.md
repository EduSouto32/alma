# Modal (central dialog)

A centered surface over an overlay that darkens the rest. It has no anchor: it appears from the center and captures focus. Motion here is about arrival — the screen changes mode and the eye goes to the dialog without ambiguity.

## When to use

- A decision or a form is needed before proceeding: destructive confirmation, a focused edit, a notice that blocks the flow.
- The content is larger than a menu or needs sustained focus; it cannot be done in an anchored popover.
- The background context still matters but is secondary — hence the overlay animates along with it.
- If the content is only informational and needs no decision, prefer a banner or toast: too many modals wear people out.

## Triggers (HTML and state)

- `role="dialog"` and `aria-modal="true"` on the dialog container.
- `aria-labelledby` pointing to the required title; `aria-describedby` for supporting text when present.
- `data-open="true|false"` on the `.modal` container is the source of truth for open; the overlay and the dialog, its children, read the same state.
- Overlay click-to-close only when closing is safe; for a destructive action, the outside click may be ignored.
- Focus trap active while open: `Tab` cycles only inside the dialog. Initial focus goes to the first field or the primary button.
- On close (`Esc`, cancel, confirm), the state becomes `false` and focus returns to the element that opened it.

```html
<div class="modal" data-open="false">
  <div class="modal-overlay"></div>
  <div class="modal-dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-excluir" aria-describedby="apoio-excluir">
    <h2 id="titulo-excluir">Excluir o pedido?</h2>
    <p id="apoio-excluir">Esta ação não pode ser desfeita.</p>
    <button type="button">Cancelar</button>
    <button type="button">Excluir pedido</button>
  </div>
</div>
```

## How (with the tokens)

- Open in `--mov-duracao-base` with `--mov-ease-suave`: scale from `--mov-escala-abertura` (`0.96`) up to `1`, and opacity from `0` to `1` over the same time.
- Close faster, in `--mov-duracao-rapida` with `--mov-ease-padrao`, because the exit is already decided and the response must be immediate.
- The overlay animates along, opacity only, from transparent to the background tone, in the same window as the dialog. An instant overlay with an animated dialog looks like a bug.
- Lock background scroll on open (`overflow: hidden` on `html`/`body` or the root container) and unlock on close; never mid-animation, so the screen does not reflow under the dialog.
- Center with layout (grid/flex), not with a position `translate`, so the scale starts from the true center.
- Keep the node mounted while closing and apply `visibility: hidden` only at the end, on the container: the overlay and dialog inherit it, and nothing closed receives focus or clicks.

```css
.modal {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  visibility: hidden;
  transition: visibility 0s var(--mov-duracao-rapida);
}
.modal[data-open="true"] {
  visibility: visible;
  transition: visibility 0s;
}
.modal-overlay {
  position: absolute;
  inset: 0;
  background: var(--cor-fundo-escurecido);
  opacity: 0;
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.modal-dialogo {
  position: relative;
  background: var(--cor-superficie);
  opacity: 0;
  transform: scale(var(--mov-escala-abertura));
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao),
    transform var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.modal[data-open="true"] .modal-overlay {
  opacity: 1;
  transition: opacity var(--mov-duracao-base) var(--mov-ease-suave);
}
.modal[data-open="true"] .modal-dialogo {
  opacity: 1;
  transform: scale(1);
  transition: opacity var(--mov-duracao-base) var(--mov-ease-suave),
    transform var(--mov-duracao-base) var(--mov-ease-suave);
}
@media (prefers-reduced-motion: reduce) {
  .modal[data-open="false"] { transition: visibility 0s var(--mov-duracao-micro); }
  .modal[data-open] .modal-overlay,
  .modal[data-open] .modal-dialogo {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear;
  }
}
```

## Don't

- Make the modal "jump" from a corner or slide in from an edge: with no anchor, it belongs to the center. Any lateral path suggests an origin that does not exist.
- Add decorative bounce, scale above `1`, or elastic motion: a dialog is a decision, not a toy. The motion ends where the content stays.
- Forget the animated overlay: a background that appears dry while the dialog grows reveals two speeds.
- Close without returning focus to the trigger: keyboard users get lost in the document.
- Unlock scroll before the exit ends, reflowing the page under the still-visible overlay.
- Stack two modals with competing animations. If a dialog sits on a dialog, the second is a rare case and deserves its own handling.

## Accessibility

- `aria-modal="true"` and `role="dialog"`, with `aria-labelledby` always filled by a visible title.
- Real focus trap: `Tab` and `Shift+Tab` do not escape the dialog; items outside are unreachable while open.
- Initial focus inside the dialog (first field or primary action). `Esc` closes and focus returns to the trigger that opened it.
- Outside click closes only when that does not lose data; otherwise, offer an explicit cancel.
- With `prefers-reduced-motion: reduce`, no scale: only a fade of `--mov-duracao-micro`. The mode change stays readable without the motion.
- The overlay darkens the background enough for the dialog's contrast, regardless of the animation.
