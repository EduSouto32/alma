# Field error: invalid field and validation

## When to use

When the field is invalid on leaving it (`blur`) or on submitting the form. The error must be clear, but it must not punish while the person is still typing: validating on every keystroke and shaking the field on each character turns the form into an adversary.

Signal once per attempt. The border and message stay until the fix; the motion is only the instant the error appears. If the field was already marked and the person keeps trying, do not repeat the shake — the error state is already visible.

## Triggers (HTML and state)

The field carries `aria-invalid="true"` and `aria-describedby` pointing to the message. The message has `role="alert"` and is mounted once, when the error appears — not rewritten on every keystroke.

```html
<label for="email">E-mail</label>
<input id="email" name="email" class="campo" type="email"
       aria-invalid="true" aria-describedby="erro-email" data-erro>
<p id="erro-email" class="mensagem-erro" role="alert">
  Informe um e-mail válido.
</p>
```

- `data-erro` on the field keeps the error border while the value is invalid.
- `aria-invalid="true"` exists only in error; when fixed, the attribute and the message go.
- `role="alert"` announces the message once, at the moment it enters.
- A short-lived `esta-sacudindo` class (is-shaking) triggers the motion and is removed on `animationend`; `data-erro` stays.

## How (with the tokens)

The shake is short, a few pixels, and happens once together with the error border. The message enters with a fade. The error border persists until the fix.

```css
.campo {
  border: 1px solid var(--cor-borda);
  transition: border-color var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.campo[data-erro] { border-color: var(--cor-erro); }

.campo.esta-sacudindo {
  animation: sacudir var(--mov-duracao-rapida) var(--mov-ease-padrao) 1;
}
@keyframes sacudir {
  0%, 100% { transform: translateX(0); }
  25%      { transform: translateX(calc(var(--mov-distancia-curta) * -1)); }
  75%      { transform: translateX(var(--mov-distancia-curta)); }
}

.mensagem-erro {
  animation: erro-entra var(--mov-duracao-rapida) var(--mov-ease-suave) both;
}
@keyframes erro-entra {
  from { opacity: 0; }
  to   { opacity: 1; }
}
```

The JS adds `esta-sacudindo` only on the failed attempt, removes the class on `animationend`, and keeps `data-erro`. On fix, it removes `data-erro`, `aria-invalid` and the message. The duration stays between `--mov-duracao-rapida` and `--mov-duracao-base`; above that the shake becomes theater.

## Don't

- Shake the whole screen or the whole form; the motion belongs to the field that failed.
- Shake in a loop or re-animate on every keystroke; one attempt, one motion.
- Use color alone as the error signal; text and icon carry the meaning.
- Announce the error on every keystroke while typing; validate on blur and on submit.
- Remove the message before the person fixes it, leaving the field red with no explanation.
- A long shake or a large displacement; a few pixels are enough for the eye to notice.

## Accessibility

- Link the field to the message with `aria-describedby` and mark `aria-invalid="true"`; the two travel together.
- When submitting with several errors, move focus to the first invalid field and keep its message readable.
- The error never depends on color alone: the text message and the icon say what happened.
- `role="alert"` announces once; do not rewrite the message text while the person types.
- With `prefers-reduced-motion`, remove the shake and the fade, keeping the error border and the message as the signal:

```css
@media (prefers-reduced-motion: reduce) {
  .campo.esta-sacudindo { animation: none; }
  .mensagem-erro { animation: none; }
}
```
