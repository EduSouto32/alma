# Number: value change

## When to use

A numeric value updates and the transition exists so the reader notices it changed. There are two cases, and treating them the same is the most common mistake:

- **Event** — the number is a milestone and deserves to be noticed at the moment it changes: points earned, level reached, a calculation result, balance after an operation. It happens rarely and can have presence.
- **Frequent** — the number follows live data: dashboard, stopwatch, market ticker, a count that climbs by itself. The change is discreet, almost silent; the motion only avoids the abrupt jump of the digit.

If the number changes neither from an action nor from new data, do not animate it. The first render enters static.

## Triggers (HTML and state)

- `data-tipo="evento|frequente"` (type) picks the choreography; `data-tendencia="sobe|desce"` (trend: up|down) sets the direction of the motion and an optional color, never color alone.
- `font-variant-numeric: tabular-nums` on the value, so every digit takes the same width and the layout does not jump when 9 becomes 10.
- In the frequent case, each digit has its own slot (`.casa`), where the outgoing and incoming digits overlap: only the digit that changed animates, the rest stays still.
- The loose digits are `aria-hidden`; the whole value goes in a single text for the screen reader (`.so-leitor`), updated together.
- `data-mudou` (changed) marks the change in the event case: it is set by JS, never on the first render, and removed when the animation ends.
- `aria-live` only in the event case, and only when the value matters and does not change every second.

```html
<!-- event: the whole value enters -->
<span class="numero" data-tipo="evento" data-tendencia="sobe" role="status" aria-live="polite">
  <span class="valor">1.240</span>
</span>

<!-- frequent: no live region; 88 has just become 87 -->
<span class="numero" data-tipo="frequente" data-tendencia="desce">
  <span class="so-leitor">87</span>
  <span class="digitos" aria-hidden="true">
    <span class="casa"><span class="digito" data-fase="parado">8</span></span>
    <span class="casa">
      <span class="digito" data-fase="saindo">8</span>
      <span class="digito" data-fase="entrando">7</span>
    </span>
  </span>
</span>
```

## How (with the tokens)

Event: the value enters displaced and grows with a slight overshoot. `--mov-ease-mola` gives the contained bounce; the distance is `--mov-distancia-base`, the duration `--mov-duracao-enfase`. The sign comes from `data-tendencia`.

Frequent: the digit that changed exits one way and the new one enters from the other, with `--mov-duracao-rapida` and `--mov-distancia-curta`, curve `--mov-ease-suave`, no spring. It is a short cross-fade, not a casino reel.

```css
.numero { --sinal: 1; font-variant-numeric: tabular-nums; }
.numero .valor,
.numero .digito { display: inline-block; }
.numero[data-tendencia="desce"] { --sinal: -1; }

/* event */
.numero[data-tipo="evento"] .valor[data-mudou] {
  animation: numero-evento var(--mov-duracao-enfase) var(--mov-ease-mola);
}
@keyframes numero-evento {
  from { opacity: 0; transform: translateY(calc(var(--mov-distancia-base) * var(--sinal))) scale(0.92); }
  to   { opacity: 1; transform: none; }
}

/* frequent: only the swapped digit moves */
.numero .digitos { display: inline-flex; } /* no HTML whitespace between the digits */
.numero .casa { display: inline-grid; }
.numero .casa > .digito { grid-area: 1 / 1; }
.numero[data-tipo="frequente"] .digito[data-fase="saindo"] {
  animation: digito-sai var(--mov-duracao-rapida) var(--mov-ease-suave) forwards;
}
.numero[data-tipo="frequente"] .digito[data-fase="entrando"] {
  animation: digito-entra var(--mov-duracao-rapida) var(--mov-ease-suave);
}
@keyframes digito-sai {
  from { opacity: 1; transform: none; }
  to   { opacity: 0; transform: translateY(calc(var(--mov-distancia-curta) * var(--sinal) * -1)); }
}
@keyframes digito-entra {
  from { opacity: 0; transform: translateY(calc(var(--mov-distancia-curta) * var(--sinal))); }
  to   { opacity: 1; transform: none; }
}
```

In the frequent case, JS marks the old digit as `saindo` (leaving), puts the new one as `entrando` (entering) in the same slot, and removes the old one on `animationend`. In the event case, changing the text does not restart the animation; the attribute does:

```js
function marcarMudanca(valor, texto) {
  valor.textContent = texto;
  valor.removeAttribute('data-mudou');
  void valor.offsetWidth; // without this, the second change does not animate
  valor.setAttribute('data-mudou', '');
  valor.addEventListener('animationend', () => valor.removeAttribute('data-mudou'), { once: true });
}
```

## Don't

- A 3D drum, roulette or column spinning on the dashboard; on a frequent number this is noise and hurts reading.
- Re-animating on every fast tick; above ~1 change per second the motion turns into flicker.
- Letting the number's width vary without `tabular-nums`; the neighboring text jumps with it.
- Using the event pop on a live counter, or the discreet fade on a milestone that should be noticed.
- Animating the first render; the first value appears still.

## Accessibility

- `tabular-nums` keeps the value stable and readable while it changes.
- `aria-live="polite"` only on the event, so it does not chatter on every frequent update; a live counter stays outside the live region and is read when the person wants it.
- The final value must be readable at the end of the animation; do not hide the number behind low opacity for too long.
- With `prefers-reduced-motion`, replace scrolling and overshoot with a short fade, no displacement:

```css
@media (prefers-reduced-motion: reduce) {
  .numero[data-tipo="evento"] .valor[data-mudou],
  .numero[data-tipo="frequente"] .digito[data-fase="entrando"] {
    animation: numero-aparece var(--mov-duracao-rapida) linear;
  }
  .numero[data-tipo="frequente"] .digito[data-fase="saindo"] {
    animation: numero-some var(--mov-duracao-rapida) linear forwards;
  }
  @keyframes numero-aparece { from { opacity: 0; } to { opacity: 1; } }
  @keyframes numero-some { from { opacity: 1; } to { opacity: 0; } }
}
```
