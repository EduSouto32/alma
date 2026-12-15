# Acordeão (expandir e recolher)

Uma seção que abre e fecha no lugar, empurrando o conteúdo abaixo sem trocar de tela. O movimento diz "isto estava aqui escondido e agora aparece", preservando o resto da página.

## Quando usar

- Seções empilhadas que abrem e fecham no próprio lugar: perguntas frequentes, grupos de configuração, detalhes de um item.
- Quando a pessoa precisa comparar títulos e decidir o que abrir, sem perder o contexto da página.
- Poucas seções alternativas abertas por vez quando são escolhas concorrentes; várias quando são independentes e podem ficar abertas juntas.
- Não use para conteúdo que precisa estar sempre visível ou para navegação entre telas — isso não é acordeão.

## Gatilhos (HTML e estado)

O cabeçalho é um botão que controla uma região rotulada por ele:
```html
<div class="acordeao__item" data-open="false">
  <h2>
    <button type="button" class="acordeao__gatilho"
            aria-expanded="false" aria-controls="painel-frete"
            id="titulo-frete">
      Frete e prazo
      <svg class="acordeao__chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">...</svg>
    </button>
  </h2>
  <div class="acordeao__trilho">
    <div class="acordeao__regiao" role="region"
         id="painel-frete" aria-labelledby="titulo-frete" inert>
      <div class="acordeao__conteudo">...</div>
    </div>
  </div>
</div>
```

- `data-open="true|false"` no item é a fonte de verdade; o CSS não adivinha estado por classe solta.
- O botão carrega `aria-expanded` (espelha o estado) e `aria-controls` (aponta o `id` da região).
- A região tem `role="region"` e `aria-labelledby` do `id` do botão.
- Conteúdo recolhido sai do fluxo de foco: `inert` na região fechada, não apenas `overflow: hidden`. O JS muda `data-open`, `aria-expanded` e `inert` juntos. `hidden` não serve aqui: corta a animação.
- O chevron é decorativo (`aria-hidden`): o estado é do `aria-expanded`, não do ícone.

## Como (com os tokens)

Anime a linha do grid, não uma altura em pixels. O grid é o trilho, que tem a região como único filho; no item, o título ocuparia a linha animada e a região nunca recolheria:

```css
.acordeao__trilho {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--mov-duracao-base) var(--mov-ease-suave);
}
.acordeao__item[data-open="true"] .acordeao__trilho {
  grid-template-rows: 1fr;
}
.acordeao__regiao {
  overflow: hidden;
  min-height: 0;
}
.acordeao__conteudo {
  opacity: 0;
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.acordeao__item[data-open="true"] .acordeao__conteudo {
  opacity: 1;
}
.acordeao__chevron {
  transition: transform var(--mov-duracao-base) var(--mov-ease-suave);
}
.acordeao__item[data-open="true"] .acordeao__chevron {
  transform: rotate(180deg);
}
```

- `grid-template-rows` de `0fr` para `1fr`, com o filho em `overflow: hidden` e `min-height: 0`: a altura acompanha o conteúdo real sem medi-lo em JS.
- Respiro interno (`padding`) vai em `.acordeao__conteudo`; na região, ele sobraria à vista com a seção fechada.
- `--mov-duracao-base` com `--mov-ease-suave`: a seção cresce e assenta, sem estufar.
- O chevron gira 180° no mesmo tempo, funcionando como indicador de estado.
- O conteúdo interno pode entrar com fade curto (`--mov-duracao-rapida`) por cima da abertura, para não aparecer seco.

## Não faça

- Animar `height` em pixels calculado: em conteúdo variável a altura salta e o texto reflui no meio do movimento.
- Deixar o conteúdo recolhido focável ou tabável — use `inert`, não só o recolhimento visual.
- Abrir várias seções competindo pela atenção ao mesmo tempo quando são escolhas exclusivas.
- Chevron que não muda para indicar o estado, ou que gira sem relação com o `aria-expanded`.
- Animar o contêiner da página em vez da seção; o movimento pertence ao item que abre.
- Transição longa demais: a abertura explica, mas precisa terminar.

## Acessibilidade

- `aria-expanded` e `aria-controls` sempre coerentes com o estado visual e a região real.
- A região é rotulada por `aria-labelledby` do cabeçalho; leitores de tela anunciam o título antes do conteúdo.
- Teclado: `Enter` e `Espaço` no botão abrem e fecham; em acordeão de grupo, `setas` movem entre cabeçalhos, conforme o padrão do grupo.
- Conteúdo recolhido sai do fluxo de foco; nenhum link ou campo escondido recebe Tab.
- Com `prefers-reduced-motion: reduce`, abre e fecha sem animação de altura — a troca é instantânea:

```css
@media (prefers-reduced-motion: reduce) {
  .acordeao__trilho,
  .acordeao__conteudo,
  .acordeao__chevron {
    transition: none;
  }
}
```
