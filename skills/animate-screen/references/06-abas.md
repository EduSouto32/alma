# Abas e controle segmentado (pill deslizante)

## Quando usar

Quando a mesma tela troca entre visões pequenas e irmãs — filtros, períodos, subseções de um mesmo painel — e o controle é um segmentado em que o indicador ativo (o pill) desliza até a aba escolhida. Use quando a troca é local e rápida e o usuário precisa enxergar qual das poucas opções está ativa. Não use para navegação entre telas distintas (isso é rota) nem para mais de um punhado de opções (vira menu ou select). O pill só faz sentido se as abas são visíveis ao mesmo tempo num trilho contínuo.

## Gatilhos (HTML e estado)

A semântica é de abas, não de botões avulsos:

```html
<div role="tablist" aria-label="Período" class="segmentado">
  <span class="pill" aria-hidden="true"></span>
  <button type="button" role="tab" id="aba-dia" aria-selected="true" aria-controls="painel-dia" tabindex="0">Dia</button>
  <button type="button" role="tab" id="aba-semana" aria-selected="false" aria-controls="painel-semana" tabindex="-1">Semana</button>
  <button type="button" role="tab" id="aba-mes" aria-selected="false" aria-controls="painel-mes" tabindex="-1">Mês</button>
</div>
<section class="painel" role="tabpanel" id="painel-dia" aria-labelledby="aba-dia" tabindex="0">...</section>
<section class="painel" role="tabpanel" id="painel-semana" aria-labelledby="aba-semana" tabindex="0" hidden>...</section>
<section class="painel" role="tabpanel" id="painel-mes" aria-labelledby="aba-mes" tabindex="0" hidden>...</section>
```

- `role="tablist"`, `role="tab"`, `role="tabpanel"`; cada aba tem `aria-controls` para o seu painel, e o painel tem `aria-labelledby` da aba.
- `aria-selected="true"` só na ativa; as demais `false`.
- Roving tabindex: a aba ativa é `tabindex="0"`, as outras `tabindex="-1"`, para o Tab entrar no grupo uma vez só.
- O pill é decoração do estado (`aria-hidden="true"`): quem carrega o estado é `aria-selected`, nunca a posição do pill.
- O painel da aba ativa nasce visível e os outros com `hidden`: sem JS, a primeira aba é lida normalmente. `data-entrando` entra só na troca, pelo JS.
- O trilho é `position: relative` e isola o empilhamento; o pill fica atrás do texto das abas, posicionado por medida da aba ativa, não por largura fixa no CSS.

## Como (com os tokens)

O pill mede a aba ativa em tempo de execução e desliza até ela:

```css
.segmentado { position: relative; isolation: isolate; display: flex; gap: var(--mov-distancia-curta); }
.segmentado [role="tab"] { border: 0; background: none; color: inherit; }
.segmentado [role="tab"][aria-selected="true"] { color: var(--cor-sobre-acento); }
.pill {
  position: absolute;
  z-index: -1;
  inset-block: 0;
  left: 0;
  width: var(--pill-largura, 0);
  border-radius: 6px;
  background: var(--cor-acento);
  transform: translateX(var(--pill-x, 0));
}
.segmentado[data-medido] .pill {
  transition: transform var(--mov-duracao-base) var(--mov-ease-suave),
              width var(--mov-duracao-base) var(--mov-ease-suave);
}
```

- Meça `offsetLeft` e `offsetWidth` da aba ativa e grave em `--pill-x` e `--pill-largura`. A primeira medida entra sem transição (`data-medido` só depois dela); meça de novo quando o trilho mudar de tamanho:

```js
function moverPill(trilho) {
  const ativa = trilho.querySelector('[aria-selected="true"]');
  trilho.style.setProperty('--pill-x', `${ativa.offsetLeft}px`);
  trilho.style.setProperty('--pill-largura', `${ativa.offsetWidth}px`);
  void trilho.offsetWidth; // aplica a medida antes de ligar a transição
  trilho.dataset.medido = 'true';
}
```

- Movimento no eixo x com `--mov-ease-suave` e `--mov-duracao-base`: desliza, não pulsa.
- A largura do pill acompanha o texto da aba quando as abas têm larguras diferentes; animar `width` a partir da medida é aceitável aqui porque é a peça pequena e isolada. Evite animar a largura do conteúdo do painel.
- A troca de painel entra com fade curto, sem arrastar o layout:

```css
.painel[hidden] { display: none; }
.painel[data-entrando] {
  animation: painel-entra var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
@keyframes painel-entra {
  from { opacity: 0; }
  to   { opacity: 1; }
}
```

- Em abas de largura igual, prefira `transform: translateX` puro a animar `width`; o pill mantém a largura e só viaja.
- `data-entrando` vai no painel que aparece; como `hidden` o tira da renderização, o fade recomeça sozinho a cada troca.
- O foco nunca sai do trilho ao trocar: o pill se move, o foco vai para a nova aba.

## Não faça

- Pill que salta instantâneo de uma aba para outra: some a continuidade que justifica o componente; o deslize é curto e suave.
- Pill de largura fixa que ignora o texto da aba: cobre ou sobra, e mente sobre a seleção.
- Depender de hover para indicar a aba ativa: precisa de foco e teclado; hover é enfeite, `aria-selected` é o estado.
- Animar o painel inteiro (deslizar para o lado, escalar) a cada troca: é conteúdo demais em movimento; o painel entra por opacidade curta, nada mais.
- Reparentar ou recriar as abas a cada clique, perdendo o foco; só mude estado e medida.
- Usar `div`/`span` clicáveis sem `role` e sem teclado no lugar de `button role="tab"`.

## Acessibilidade

- Teclado: setas Esquerda/Direita movem a seleção entre abas (com wrapping), Home/End vão à primeira e à última; a ativação pode seguir o foco ou esperar Enter/Espaço — escolha uma e seja consistente.
- `aria-selected` e o foco visível sempre coerentes com o pill; o anel de foco não pode ser cortado: nada de `overflow: hidden` no trilho.
- Cada painel aponta de volta para a sua aba por `aria-labelledby`; o painel recebe `tabindex="0"` quando não tem foco próprio, para o Tab chegar ao conteúdo.
- Em `prefers-reduced-motion: reduce`, o pill troca sem deslizar e o painel troca na hora:

```css
@media (prefers-reduced-motion: reduce) {
  .segmentado[data-medido] .pill { transition: none; }
  .painel[data-entrando] { animation: none; }
}
```

- Contraste do pill contra o trilho e do texto da aba ativa contra o pill: a seleção precisa ser legível, não só perceptível pelo movimento.
