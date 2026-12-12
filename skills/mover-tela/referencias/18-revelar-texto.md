# Revelar texto em cascata

## Quando usar

Quando um **bloco de texto empilhado** aparece de uma vez e a entrada escalonada ajuda a ler a hierarquia: o título de destaque de uma seção, a lista de títulos de seção de uma página, um conjunto curto de itens que entram juntos. O stagger dá ao olho uma ordem — primeiro o de cima, depois o de baixo — e o leitor entende o que veio primeiro. Não use em **texto longo de leitura** (parágrafos, artigos, corpo de documento): revelar palavra por palavra ou linha por linha atrapalha quem só quer ler e transforma conteúdo em espetáculo. Vale para poucos itens (um título, até cerca de 6–8 linhas curtas), não para uma parede de texto.

## Gatilhos (HTML e estado)

Um container marca o conjunto com `data-revelar`; cada linha é um item filho. A revelação roda **uma vez só**, quando o bloco entra em vista:

```html
<h2 class="titulo" data-revelar>
  <span class="linha" style="--i: 0">Engenharia</span>
  <span class="linha" style="--i: 1">que aguenta</span>
  <span class="linha" style="--i: 2">produção</span>
</h2>
```

- `data-revelar` no container; cada item (linha, ícone, título de seção) recebe `--i` com o seu índice. O atraso é `calc(var(--i) * var(--mov-stagger))` — o índice é dado, o valor do stagger é token.
- Quem esconde é o JS, no mesmo passo em que liga o observador: `data-revelado="false"` esconde, `"true"` revela, e **sem o atributo o texto está à vista**. Se o script falhar ou não vier, ninguém perde o texto.
- Dispare por `IntersectionObserver` quando o container cruza o viewport, e depois pare de observar: revela uma vez, não reanima ao rolar para cima e para baixo.

```js
const observador = new IntersectionObserver((entradas) => {
  for (const { isIntersecting, target } of entradas) {
    if (!isIntersecting) continue;
    target.dataset.revelado = 'true';
    observador.unobserve(target);
  }
});
for (const bloco of document.querySelectorAll('[data-revelar]')) {
  bloco.dataset.revelado = 'false';
  observador.observe(bloco);
}
```

- Rode isso antes da primeira pintura (script comum logo depois do bloco, não `defer` nem módulo; em React, `useLayoutEffect`), senão o texto já visível pisca.
- O estado é do container, não de cada item; o CSS deriva o resto. Sem loop, sem `infinite`.
- O conteúdo **já está no DOM** no primeiro render. A ocultação é só visual (opacidade/deslocamento), nunca `display:none`/remoção.

## Como (com os tokens)

Cada item sobe de `--mov-distancia-media` com fade e um leve blur, no `--mov-ease-padrao` e `--mov-duracao-base`, defasado por `--mov-stagger`:

```css
.titulo .linha { display: block; }

[data-revelar][data-revelado="false"] .linha {
  opacity: 0;
  transform: translateY(var(--mov-distancia-media));
  filter: blur(var(--mov-blur));
}

[data-revelar][data-revelado="true"] .linha {
  transition:
    opacity var(--mov-duracao-base) var(--mov-ease-padrao),
    transform var(--mov-duracao-base) var(--mov-ease-padrao),
    filter var(--mov-duracao-base) var(--mov-ease-padrao);
  transition-delay: calc(min(var(--i), 6) * var(--mov-stagger));
}
```

- Deslocamento **de baixo para cima** (`translateY` positivo no estado inicial), coerente com o texto que sobe para o lugar. `--mov-distancia-media` deixa o movimento perceptível sem parecer que a linha cai de longe.
- `--mov-ease-padrao` (não a mola) porque revelar texto é assentar, não celebrar: nada de overshoot em tipografia.
- O stagger é `--mov-stagger` por item. Se a lista crescer, o **último** item não pode demorar — o atraso total precisa caber em menos que a leitura começar; o `min(var(--i), 6)` segura o total em 240ms.
- O blur é `--mov-blur`, leve; ele some para zero junto com a opacidade. Em telas de baixo desempenho, prefira só opacidade + `translateY` e dispense o `filter`.
- Anima só `opacity`, `transform` e `filter` — propriedades compostas. Não anime `height`, `top` ou `margin` para "empurrar" linha: gera salto e reflow.

## Não faça

- Animar parágrafos longos de leitura, letra a letra ou linha a linha: distrai de ler e transforma conteúdo essencial em animação de vitrine.
- Rodar em loop ou reanimar a cada scroll: revelação é uma porta que abre uma vez; repetir irrita e some com o efeito de hierarquia.
- Stagger tão longo que o último item parece travado esperando a vez: quando o atraso total passa da duração de uma leitura rápida, vira lentidão.
- Esconder conteúdo essencial até a animação acontecer: se o JS falha ou o observer não dispara, o texto tem que estar visível — por isso o CSS nunca esconde por conta própria.
- Animar de cima para baixo, ou de um lado, sem relação com o texto que sobe; deslocamento incoerente confunde a leitura.

## Acessibilidade

- O conteúdo existe no DOM **antes** de animar: opacidade e `transform` iniciais são puramente visuais, nunca `display:none`, `visibility:hidden` que remove do leitor de tela, ou conteúdo injetado pelo JS. Quem tem JS desligado ou leitor de tela lê o texto inteiro.
- A visibilidade para leitores de tela não depende de opacidade: texto em `opacity: 0` continua na árvore de acessibilidade, o que é correto aqui — o conteúdo não some, só chega.
- Não dependa do fade para transmitir que o conteúdo apareceu; a semântica (`h2`, lista de títulos) já carrega a hierarquia.
- Em `prefers-reduced-motion: reduce`, revele **tudo de uma vez**, sem movimento e sem stagger, só com opacidade:

```css
@media (prefers-reduced-motion: reduce) {
  [data-revelar][data-revelado] .linha {
    transform: none;
    filter: none;
    transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao);
  }
  [data-revelar][data-revelado="false"] .linha { transition: none; }
}
```

- Com movimento reduzido, `data-revelado` ainda é aplicado, mas o olho não vê deslocamento nem cascata; a leitura começa imediatamente.
