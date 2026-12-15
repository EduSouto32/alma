# Notification badge: a badge over an icon

## When to use

A small indicator lands on a trigger to say there is something new there: an unread count, a pending item, a status. It is **secondary** information about the button; the button is still what gets clicked, and the badge only qualifies it. If the badge carries the main information, it is not a badge — it is the content, and it goes somewhere else.

The badge appears when the count goes from zero to one (or from one state to another) and disappears when it reaches zero. It is not a permanent decoration: with no value, there is no badge.

## Triggers (HTML and state)

- The count or state goes in the **trigger's accessible label**: `aria-label="Mensagens, 3 não lidas"`. The visual badge is `aria-hidden="true"`, because repeating the number in two places confuses screen readers.
- `data-badge="entrando|visivel|vazio"` (entering|visible|empty) on the badge drives entry, rest and exit. `entrando` is the starting point: force the first frame (`void selo.offsetWidth`) and switch to `visivel`. On the first render with a count, the badge is born `visivel`, still.
- A change of count while the badge is already visible is the frequent-case digit swap from `11-number.md`, with that file's HTML and CSS inside the badge; it is not a new entry.
- Use `font-variant-numeric: tabular-nums` so the badge does not change width when the count grows.

```html
<button class="icone-notificacao" type="button" aria-label="Mensagens, 3 não lidas">
  <svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><!-- envelope --></svg>
  <span class="selo" data-badge="entrando" aria-hidden="true">
    <span class="numero" data-tipo="frequente">
      <span class="digitos"><span class="casa"><span class="digito" data-fase="parado">3</span></span></span>
    </span>
  </span>
</button>
```

## How (with the tokens)

The badge slides in diagonally from outside the corner and gives a contained pop: it starts displaced by `--mov-distancia-curta` on both axes and at a smaller scale, and reaches rest with `--mov-ease-mola` over `--mov-duracao-enfase`. The spring is short; it is a landing, not a jump.

When the count changes with the badge already present, only the number moves, without repeating the pop. When it reaches zero, the badge shrinks and disappears with `--mov-duracao-rapida` and `--mov-ease-suave`, no spring.

```css
.icone-notificacao { position: relative; }

.selo {
  position: absolute;
  inset-block-start: calc(var(--mov-distancia-curta) * -1);
  inset-inline-end: calc(var(--mov-distancia-curta) * -1.5);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.125rem;
  height: 1.125rem;
  padding-inline: 0.25rem;
  border-radius: 999px;
  background: var(--cor-acento);
  color: var(--cor-sobre-acento);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  opacity: 0;
  transform: translate(var(--mov-distancia-curta), calc(var(--mov-distancia-curta) * -1)) scale(0.7);
  transition: transform var(--mov-duracao-rapida) var(--mov-ease-suave),
              opacity var(--mov-duracao-rapida) var(--mov-ease-suave);
}

.selo[data-badge="visivel"] {
  opacity: 1;
  transform: none;
  transition: transform var(--mov-duracao-enfase) var(--mov-ease-mola),
              opacity var(--mov-duracao-rapida) var(--mov-ease-suave);
}
.selo[data-badge="vazio"]   { opacity: 0; transform: scale(0.6); }
```

Counts above 99 become "99+" as text, so the badge does not grow without limit.

## Don't

- A badge pulsing in a loop; perpetual motion distracts from what matters.
- Re-animating the entry on every data revalidation, even when the count is unchanged.
- A decorative badge with no meaning, matching no system state.
- A number with weak contrast on the badge's background; it must be read, not just seen.
- Repeating the count in the button's `aria-label` and in the badge's accessible content at the same time.

## Accessibility

- The count and state live in the button's accessible text, not only in the visual badge; the badge is `aria-hidden="true"`.
- Update the `aria-label` when the count changes, but without turning the button into a live region that announces every change.
- "3 unread" is better than "3": the label says what the number means.
- With `prefers-reduced-motion`, the badge enters with a fade, no slide or pop:

```css
@media (prefers-reduced-motion: reduce) {
  .selo[data-badge] {
    transform: none;
    transition: opacity var(--mov-duracao-rapida) linear;
  }
}
```
