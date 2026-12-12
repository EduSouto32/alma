# Sucesso: confirmação de ação concluída

## Quando usar

Quando uma ação terminou e merece um instante curto de confirmação: pagamento processado, arquivo enviado, alteração salva. É a transição de "processando" para "pronto", não uma celebração que fica na tela. Terminado o momento, a tela volta ao repouso e o resultado permanece legível — o texto e o estado dizem "concluído"; a animação só reforça a mudança. Se a ação é trivial e o retorno já fica visível (um campo que aparece, uma linha que some), não adicione check animado por cima.

## Gatilhos (HTML e estado)

Um contêiner com `data-estado="processando|sucesso|erro"` concentra a máquina de estados; o CSS reage ao atributo, não a classes avulsas. O texto do resultado vai num elemento com `role="status"` e `aria-live="polite"`, para que a mudança seja anunciada sem interromper. O SVG tem um traço para cada resultado, o check e o X, e só o do estado atual aparece; `pathLength` normaliza o comprimento para 100 por risco (o X tem dois, daí 200), então `stroke-dasharray` e `stroke-dashoffset` valem 100 em qualquer desenho. O ícone, com posição relativa, hospeda o anel de destaque opcional; numa tela que já abre em `sucesso`, renderize sem o anel.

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

## Como (com os tokens)

A entrada do bloco é um fade mais uma leve escala: `opacity` de 0 a 1 e `transform: scale(var(--mov-escala-abertura))` a `1`, com `--mov-ease-suave` em `--mov-duracao-base`. O traço se desenha junto, com `stroke-dashoffset` de `100` a `0` em `--mov-duracao-enfase` (ou `--mov-duracao-base` em telas mais contidas), mesma curva suave. O anel de destaque, só no sucesso, parte do tamanho do ícone, cresce e some uma única vez, sem quique. O texto troca de "processando" para o resultado no instante em que o estado muda, não ao fim da animação, para o leitor de tela não esperar.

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

## Não faça

- Confete, explosão de partículas ou fogos em toda ação concluída; em ação pequena isso vira ruído.
- Repetir a animação a cada re-render ou a cada mudança de estado não relacionada; dispare só na transição real para `sucesso`/`erro`.
- Bloquear a tela ou desabilitar a interface enquanto o check se desenha; o momento é decorativo e não deve segurar o usuário.
- Bounce ou quique decorativo no check; confirmação séria, não brinquedo.
- Deixar o estado `sucesso` piscando em loop; ele repousa no resultado até o próximo estado.

## Acessibilidade

Anuncie o resultado pela região `role="status"` com `aria-live="polite"`, sem roubar o foco de onde o usuário está. Não use só a cor (verde/vermelho) para comunicar: o texto carrega o resultado. Sob `prefers-reduced-motion: reduce`, o check aparece estático, sem traço animado e sem anel, sem movimento nenhum; a confirmação continua clara pelo texto e pelo ícone já desenhado.

```css
@media (prefers-reduced-motion: reduce) {
  .resultado[data-estado] { transform: none; transition: none; }
  .resultado[data-estado] .traco { transition: none; }
  .resultado[data-estado] .anel { animation: none; }
}
```
