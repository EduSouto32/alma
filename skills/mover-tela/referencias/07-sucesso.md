# Sucesso: confirmação de ação concluída

## Quando usar

Quando uma ação terminou e merece um instante curto de confirmação: pagamento processado, arquivo enviado, alteração salva. É a transição de "processando" para "pronto", não uma celebração que fica na tela. Terminado o momento, a tela volta ao repouso e o resultado permanece legível — o texto e o estado dizem "concluído"; a animação só reforça a mudança. Se a ação é trivial e o retorno já fica visível (um campo que aparece, uma linha que some), não adicione check animado por cima.

## Gatilhos (HTML e estado)

Um contêiner com `data-estado="processando|sucesso|erro"` concentra a máquina de estados; o CSS reage ao atributo, não a classes avulsas. O texto do resultado vai num elemento com `role="status"` e `aria-live="polite"`, para que a mudança seja anunciada sem interromper. O check é um SVG com um `<path>` de traço único; a animação usa `stroke-dasharray` igual ao comprimento do caminho e `stroke-dashoffset` indo de cheio a zero. Um contêiner pai com posição relativa hospeda o anel de destaque opcional.

```html
<div class="resultado" data-estado="processando">
  <span class="anel" aria-hidden="true"></span>
  <svg class="check" viewBox="0 0 24 24" aria-hidden="true">
    <path class="traco" d="M4 12.5 10 18 20 6" pathLength="100" />
  </svg>
  <p role="status" aria-live="polite">Salvando...</p>
</div>
```

## Como (com os tokens)

A entrada do bloco é um fade mais uma leve escala: `opacity` de 0 a 1 e `transform: scale(var(--mov-escala-abertura))` a `1`, com `--mov-ease-suave` em `--mov-duracao-base`. O traço do check se desenha depois da entrada, com `stroke-dashoffset` de `100` a `0` em `--mov-duracao-enfase` (ou `--mov-duracao-base` em telas mais contidas), mesma curva suave. O anel de destaque cresce e some só uma vez: escala até `var(--mov-escala-abertura)` no pico e opacidade a zero, curto, sem bounce grande. O texto troca de "processando" para o resultado no instante em que o estado muda, não ao fim da animação, para o leitor de tela não esperar.

```css
.resultado { transition: opacity var(--mov-duracao-base) var(--mov-ease-suave),
                         transform var(--mov-duracao-base) var(--mov-ease-suave); }
.resultado[data-estado="processando"] { opacity: 0.6; }

.resultado[data-estado="sucesso"] .traco,
.resultado[data-estado="erro"] .traco {
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  transition: stroke-dashoffset var(--mov-duracao-enfase) var(--mov-ease-suave);
}
.resultado[data-estado="sucesso"] .traco { stroke-dashoffset: 0; }

.resultado[data-estado="sucesso"] .anel {
  animation: anel-uma-vez var(--mov-duracao-enfase) var(--mov-ease-suave) forwards;
}
@keyframes anel-uma-vez {
  from { transform: scale(1); opacity: 0.45; }
  to   { transform: scale(var(--mov-escala-abertura)); opacity: 0; }
}
```

## Não faça

- Confete, explosão de partículas ou fogos em toda ação concluída; em ação pequena isso vira ruído.
- Repetir a animação a cada re-render ou a cada mudança de estado não relacionada; dispare só na transição real para `sucesso`/`erro`.
- Bloquear a tela ou desabilitar a interface enquanto o check se desenha; o momento é decorativo e não deve segurar o usuário.
- Bounce ou quique decorativo no check; confirmação séria, não brinquedo.
- Deixar o estado `sucesso` piscando em loop; ele repousa no resultado até o próximo estado.

## Acessibilidade

Anuncie o resultado pela região `role="status"` com `aria-live="polite"`, sem roubar o foco de onde o usuário está. Não use só a cor (verde/vermelho) para comunicar: o texto carrega o resultado. Sob `prefers-reduced-motion: reduce`, o check aparece estático, sem traço animado e sem anel, restando apenas um fade curto ou nenhum movimento; a confirmação continua clara pelo texto e pelo ícone já desenhado.

```css
@media (prefers-reduced-motion: reduce) {
  .resultado, .traco {
    transition-duration: 1ms;
  }
  .resultado .anel { animation: none; }
  .resultado[data-estado="sucesso"] .traco { stroke-dashoffset: 0; }
}
```
