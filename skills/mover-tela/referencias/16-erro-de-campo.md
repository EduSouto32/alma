# Erro de campo: campo inválido e validação

## Quando usar

Quando o campo é inválido ao sair dele (`blur`) ou ao submeter o formulário. O erro precisa ser claro, mas não pode punir enquanto a pessoa ainda digita: validar a cada tecla e sacudir o campo a cada caractere transforma o formulário em adversário.

Sinalize uma vez por tentativa. A borda e a mensagem permanecem até a correção; o movimento é só o instante em que o erro aparece. Se o campo já estava marcado e a pessoa continua tentando, não repita o shake — o estado de erro já está visível.

## Gatilhos (HTML e estado)

O campo carrega `aria-invalid="true"` e `aria-describedby` apontando para a mensagem. A mensagem tem `role="alert"` e é montada uma vez, quando o erro aparece — não reescrita a cada tecla.

```html
<label for="email">E-mail</label>
<input id="email" name="email" class="campo" type="email"
       aria-invalid="true" aria-describedby="erro-email" data-erro>
<p id="erro-email" class="mensagem-erro" role="alert">
  Informe um e-mail válido.
</p>
```

- `data-erro` no campo mantém a borda de erro enquanto o valor for inválido.
- `aria-invalid="true"` só existe em erro; ao corrigir, volta a `false` e a mensagem sai.
- `role="alert"` anuncia a mensagem uma vez, no momento em que ela entra.
- Uma classe efêmera `esta-sacudindo` dispara o movimento e é removida em `animationend`; `data-erro` fica.

## Como (com os tokens)

O shake é curto, de poucos pixels, e acontece uma única vez junto com a borda de erro. A mensagem entra com fade. A borda de erro persiste até a correção.

```css
.campo {
  border: 1px solid var(--cor-borda, #3a3a3a);
  transition: border-color var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.campo[data-erro] { border-color: var(--cor-erro, #e5484d); }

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

O JS adiciona `esta-sacudindo` apenas na tentativa que falhou, remove a classe em `animationend` e mantém `data-erro`. Ao corrigir, remove `data-erro`, `aria-invalid` e a mensagem. A duração fica entre `--mov-duracao-rapida` e `--mov-duracao-base`; acima disso o shake vira teatro.

## Não faça

- Sacudir a tela toda ou o formulário inteiro; o movimento pertence ao campo que falhou.
- Shake em loop ou reanimado a cada tecla; uma tentativa, um movimento.
- Usar só a cor como sinal do erro; texto e ícone carregam o significado.
- Anunciar erro a cada tecla durante a digitação; valide na saída e no envio.
- Remover a mensagem antes de a pessoa corrigir, deixando o campo vermelho sem explicação.
- Shake longo ou com deslocamento grande; poucos pixels bastam para o olho notar.

## Acessibilidade

- Ligue o campo à mensagem com `aria-describedby` e marque `aria-invalid="true"`; os dois andam juntos.
- Ao submeter com vários erros, leve o foco ao primeiro campo inválido e deixe a mensagem dele legível.
- O erro nunca depende só de cor: a mensagem textual e o ícone dizem o que houve.
- O `role="alert"` anuncia uma vez; não reescreva o texto da mensagem enquanto a pessoa digita.
- Com `prefers-reduced-motion`, remova o shake e o fade, mantendo a borda de erro e a mensagem como sinal:

```css
@media (prefers-reduced-motion: reduce) {
  .campo.esta-sacudindo { animation: none; }
  .mensagem-erro { animation: none; }
}
```
