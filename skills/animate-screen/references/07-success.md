# Success: confirming a completed action

## When to use

When an action has finished and deserves a short moment of confirmation: payment processed, file sent, change saved. It is the transition from "processing" to "done", not a celebration that stays on screen. Once the moment passes, the screen returns to rest and the result stays readable — the text and the state say "done"; the animation only reinforces the change. If the action is trivial and the feedback is already visible (a field appears, a row disappears), do not add an animated check on top.

## Triggers (HTML and state)

A container with `data-estado="processando|sucesso|erro"` (processing|success|error) holds the state machine; CSS reacts to the attribute, not to loose classes. The result text goes in an element with `role="status"` and `aria-live="polite"`, so the change is announced without interrupting. The SVG has one stroke per result, the check and the X, and only the current state's one shows; `pathLength` normalizes the length to 100 per stroke (the X has two, hence 200), so `stroke-dasharray` and `stroke-dashoffset` work as 100 in any drawing. The icon, with relative positioning, hosts the optional highlight ring; on a screen that already opens in `sucesso`, render it without the ring.

```html
<div class="resultado" data-estado="processando">
  <span class="resultado__icone" aria-hidden="true">
    <span class="anel"></span>
    <svg class="check" viewBox="0 0 24 24">
      <path class="traco traco--certo" d="M4 12.5 10 18 20 6" pathLength="100" />
      <path class="traco traco--errado" d="M6 6 18 18M18 6 6 18" pathLength="200" />
    </svg>
  </span>
  <p role="status" aria-live="polite">Salvando...</p>
</div>
```

## How (with the tokens)

The block enters with a fade plus a light scale: `opacity` from 0 to 1 and `transform: scale(var(--mov-escala-abertura))` to `1`, with `--mov-ease-suave` over `--mov-duracao-base`. The stroke draws along with it, with `stroke-dashoffset` from `100` to `0` over `--mov-duracao-enfase` (or `--mov-duracao-base` on more restrained screens), same soft curve. The highlight ring, success only, starts at the icon's size, grows and fades once, without bounce. The text changes from "processing" to the result at the moment the state changes, not at the end of the animation, so the screen reader does not wait.

```css
.resultado { transition: opacity var(--mov-duracao-base) var(--mov-ease-suave),
                         transform var(--mov-duracao-base) var(--mov-ease-suave); }
.resultado[data-estado="processando"] { opacity: 0.6; transform: scale(var(--mov-escala-abertura)); }

.resultado__icone { position: relative; display: inline-block; width: 48px; height: 48px; }
.check { width: 100%; height: 100%; }

.traco {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 100 101;
  stroke-dashoffset: 100;
  opacity: 0;
}
.resultado[data-estado="sucesso"] .traco--certo,
.resultado[data-estado="erro"] .traco--errado {
  opacity: 1;
  stroke-dashoffset: 0;
  transition: stroke-dashoffset var(--mov-duracao-enfase) var(--mov-ease-suave);
}

.anel {
  position: absolute;
  inset: 0;
  border: 2px solid currentColor;
  border-radius: 50%;
  opacity: 0;
}
.resultado[data-estado="sucesso"] .anel {
  animation: anel-uma-vez var(--mov-duracao-enfase) var(--mov-ease-suave);
}
@keyframes anel-uma-vez {
  from { transform: scale(1); opacity: 0.45; }
  to   { transform: scale(1.4); opacity: 0; }
}
```

## Don't

- Confetti, particle bursts or fireworks on every completed action; on a small action this is noise.
- Replay the animation on every re-render or on unrelated state changes; trigger only on the real transition to `sucesso`/`erro`.
- Block the screen or disable the interface while the check draws; the moment is decorative and must not hold the person.
- Bounce or decorative wobble on the check; confirmation is serious, not a toy.
- Leave the `sucesso` state blinking in a loop; it rests on the result until the next state.

## Accessibility

Announce the result through the `role="status"` region with `aria-live="polite"`, without stealing focus from where the person is. Do not rely on color alone (green/red) to communicate: the text carries the result. Under `prefers-reduced-motion: reduce`, the check appears static, with no animated stroke and no ring, no motion at all; the confirmation stays clear through the text and the icon already drawn.

```css
@media (prefers-reduced-motion: reduce) {
  .resultado[data-estado] { transform: none; transition: none; }
  .resultado[data-estado] .traco { transition: none; }
  .resultado[data-estado] .anel { animation: none; }
}
```
