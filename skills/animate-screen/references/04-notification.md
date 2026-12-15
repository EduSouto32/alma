# Notification

A short notice that appears, delivers its message and disappears on its own, without stopping what the person is doing.

## When to use

- Confirming or denying an action that just happened: "Copied", "Saved", "Could not send".
- Passing information that needs no decision; if it does, use another component (persistent alert, modal).
- Never as the only confirmation of something critical; the screen state must also reflect the result.
- One at a time per region, stacked with a limit, so it does not compete with the content.

## Triggers (HTML and state)

- Live region: `aria-live="polite"` for success and information; `role="alert"` on the notice itself (assertive) only for an error that needs immediate action. A common notice does not carry `role="status"`: the region already announces it, and both together are read twice.
- Each notice has `data-estado="entrando|visivel|saindo"` (entering|visible|leaving); JS inserts the node as `entrando`, forces the first frame (`void aviso.offsetWidth`), switches to `visivel`, and after `saindo`, removes the node on `transitionend`. Without that frame there is no entry.
- Queue: notices stack in arrival order, capped at 3 with spacing; the oldest leaves first.
- Per-item timer, paused on `hover` and keyboard focus (`data-pausado="true"`); resumed on leave.
- The close button exists when the message has an action ("Undo") or long text.

```html
<section class="notificacoes" aria-live="polite" aria-relevant="additions">
  <article class="notificacao" data-estado="entrando">
    <p>Link copiado.</p>
    <button type="button">Fechar</button>
  </article>
</section>
```

## How (with the tokens)

Entry from bottom to top with a fade and light blur; a shorter exit, without over-softening.

```css
.notificacoes {
  position: fixed;
  inset-block-end: 24px;
  inset-inline-end: 24px;
  display: flex;
  flex-direction: column;
  gap: var(--mov-distancia-base);
  z-index: 70;
}

.notificacao {
  opacity: 0;
  transform: translateY(var(--mov-distancia-media));
  filter: blur(var(--mov-blur));
  transition:
    opacity var(--mov-duracao-lenta) var(--mov-ease-suave),
    transform var(--mov-duracao-lenta) var(--mov-ease-suave),
    filter var(--mov-duracao-lenta) var(--mov-ease-suave);
}

.notificacao[data-estado="visivel"] {
  opacity: 1;
  transform: none;
  filter: none;
}

.notificacao[data-estado="saindo"] {
  opacity: 0;
  transform: translateY(calc(var(--mov-distancia-base) * -1));
  filter: blur(var(--mov-blur));
  transition-duration: var(--mov-duracao-rapida);
}
```

- Entry with `--mov-duracao-lenta` and `--mov-ease-suave`; the arrival is soft, but it ends.
- Exit with `--mov-duracao-rapida`: the notice has done its job and must not hold the screen.
- `--mov-blur` is light (2px); more than that becomes a smear and draws too much attention.
- Blur and opacity are painted on the GPU; do not animate the stack's height on every item.
- Pausing the timer on `hover`/focus is a behavior rule, not CSS.

## Don't

- Let the toast appear over the main action, hiding what the person was about to click.
- Use a large spring or scale: it is a notice, not a celebration.
- Stack without spacing or a limit; three in the same corner is already the cap.
- Auto-close in under ~4s or before there is time to read the full sentence.
- Animate a toast that is already visible when another one enters; only the new one moves.

## Accessibility

- `aria-live="polite"` for the normal case; `role="alert"` only for an urgent error, without dumping everything into assertive.
- Do not steal focus: the notice is announced, it does not interrupt the keyboard.
- Enough time to read, or pausable on `hover` and focus; a message with an action stays until closed.
- With `prefers-reduced-motion`, only a fade, no displacement or blur:

```css
@media (prefers-reduced-motion: reduce) {
  .notificacao[data-estado] {
    transform: none;
    filter: none;
    transition: opacity var(--mov-duracao-rapida) linear;
  }
}
```
