# Notificação

Aviso curto que surge, cumpre o recado e some sozinho, sem parar o que a pessoa está fazendo.

## Quando usar

- Confirmar ou negar uma ação que acabou de acontecer: "Copiado", "Salvo", "Não foi possível enviar".
- Informação passageira que não exige decisão; se exigir, é outro componente (alerta persistente, modal).
- Nunca como única confirmação de algo crítico; o estado da tela também precisa refletir o resultado.
- Uma por vez por região, empilhadas com limite, para não competir com o conteúdo.

## Gatilhos (HTML e estado)

- Região viva: `aria-live="polite"` para sucesso e informação; `role="alert"` no próprio aviso (assertive) apenas para erro que precisa de ação imediata. O aviso comum não leva `role="status"`: a região já anuncia, e os dois juntos leem em dobro.
- Cada aviso tem `data-estado="entrando|visivel|saindo"`; o JS insere o nó em `entrando`, força o primeiro quadro (`void aviso.offsetWidth`), passa a `visivel` e, depois de `saindo`, remove o nó no `transitionend`. Sem esse quadro não há entrada.
- Fila: avisos empilham na ordem de chegada, com teto de 3 e espaçamento; o mais antigo sai primeiro.
- Timer por item, pausado no `hover` e no foco do teclado (`data-pausado="true"`); retomado ao sair.
- O botão de fechar existe quando a mensagem tem ação ("Desfazer") ou texto longo.

```html
<section class="notificacoes" aria-live="polite" aria-relevant="additions">
  <article class="notificacao" data-estado="entrando">
    <p>Link copiado.</p>
    <button type="button">Fechar</button>
  </article>
</section>
```

## Como (com os tokens)

Entrada de baixo para cima com fade e blur leve; saída mais curta, sem suavizar demais.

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

- Entrada com `--mov-duracao-lenta` e `--mov-ease-suave`; a chegada é macia, mas termina.
- Saída com `--mov-duracao-rapida`: o aviso já cumpriu o papel e não deve segurar a tela.
- `--mov-blur` é leve (2px); mais que isso vira borrão e chama atenção demais.
- Blur e opacidade são pintados na GPU; nada de animar altura da pilha a cada item.
- A pausa do timer no `hover`/foco é regra de comportamento, não de CSS.

## Não faça

- Fazer o toast aparecer por cima da ação principal, escondendo o que a pessoa ia clicar.
- Usar mola grande ou escala: é aviso, não celebração.
- Empilhar sem espaçamento nem limite; três no mesmo canto já é teto.
- Auto-fechar em menos de ~4s ou antes de dar tempo de ler a frase inteira.
- Animar o toast que já está visível quando outro entra; só o novo se move.

## Acessibilidade

- `aria-live="polite"` para o normal; `role="alert"` só para erro urgente, sem despejar tudo em assertivo.
- Não roubar o foco: o aviso é anunciado, não interrompe o teclado.
- Tempo suficiente para ler ou pausável no `hover` e no foco; mensagem com ação fica até ser fechada.
- Com `prefers-reduced-motion`, só fade, sem deslocamento nem blur:

```css
@media (prefers-reduced-motion: reduce) {
  .notificacao[data-estado] {
    transform: none;
    filter: none;
    transition: opacity var(--mov-duracao-rapida) linear;
  }
}
```
