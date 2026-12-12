# Gaveta

Superfície que desliza de uma borda e mostra conteúdo sem esconder o contexto: detalhe de um item, filtros, carrinho. O resto da tela continua ali.

## Quando usar

- Conteúdo secundário que a pessoa consulta enquanto a tela principal segue à vista.
- Ação de contexto: abrir filtros de uma lista, ver o detalhe de uma linha, revisar o carrinho.
- Quando há largura para o painel conviver com o conteúdo; em tela estreita ele pode tomar quase toda a largura, mas ainda desliza de uma borda.
- Modal é para decisão exclusiva e bloqueante. Se a pessoa pode continuar olhando a tela, é gaveta.

## Gatilhos (HTML e estado)

- `data-open="false|true"` no contêiner: o estado manda no visual, o CSS não anima a partir de classe solta.
- `data-lado="esquerda|direita|baixo"` define de onde vem; um atributo só, os três lados no mesmo CSS.
- O gatilho carrega `aria-controls` e `aria-expanded`; ao abrir, `aria-expanded="true"`.
- Enquanto fechada, o contêiner fica `inert`, para não receber foco nem leitura; o JS tira o atributo ao abrir, antes de mover o foco.
- Ao abrir, o foco vai para o título ou o primeiro campo; ao fechar, volta para o gatilho.
- Esc fecha, e o clique no fundo escurecido também, quando ele existir; o botão de fechar é outro gatilho explícito.

```html
<button type="button" aria-controls="gaveta-filtros" aria-expanded="false" aria-haspopup="dialog">Filtros</button>

<aside id="gaveta-filtros" class="gaveta" role="dialog" aria-labelledby="titulo-filtros"
       data-lado="direita" data-open="false" inert>
  <h2 id="titulo-filtros" class="gaveta__titulo" tabindex="-1">Filtros</h2>
  ...
</aside>
```

## Como (com os tokens)

Deslize pela borda com `transform`, feche pelo mesmo caminho, sem animar layout.

```css
.gaveta {
  position: fixed;
  inset-block: 0;
  z-index: 50;
  width: min(420px, 92vw);
  background: var(--cor-superficie);
  opacity: 0;
  visibility: hidden;
  transition:
    transform var(--mov-duracao-base) var(--mov-ease-suave),
    opacity var(--mov-duracao-base) var(--mov-ease-suave),
    visibility 0s linear var(--mov-duracao-base);
}

.gaveta[data-lado="direita"] { inset-inline-end: 0; transform: translateX(100%); }
.gaveta[data-lado="esquerda"] { inset-inline-start: 0; transform: translateX(-100%); }
.gaveta[data-lado="baixo"] { inset-block: auto 0; inset-inline: 0; width: auto; transform: translateY(100%); }

.gaveta[data-open="true"] {
  opacity: 1;
  visibility: visible;
  transform: translate(0, 0);
  transition:
    transform var(--mov-duracao-lenta) var(--mov-ease-suave),
    opacity var(--mov-duracao-lenta) var(--mov-ease-suave),
    visibility 0s;
}
```

- Movimento de 100% relativo à própria gaveta: ela não precisa saber a largura da tela.
- Abrir em `--mov-duracao-lenta` (400ms), fechar em `--mov-duracao-base` (250ms); a saída mais curta parece mais ágil.
- `visibility` com atraso igual à duração fecha de verdade o estado, inclusive para teclado e leitor de tela.
- O fundo, quando bloqueia a tela, escurece com opacidade curta, sem deslizar junto; o deslize é só da superfície.
- `--mov-distancia-media` serve para conteúdo interno que entra depois, nunca para a gaveta inteira.

## Não faça

- Animar `width`, `left` ou `inset` para abrir: reflui a página e causa salto. Use `transform`.
- Cobrir a tela toda com a gaveta sem motivo; se é para isso, é modal.
- Deixar o fundo claro e clicável quando a gaveta é bloqueante.
- Esquecer o estado fechado: sem `visibility`/`inert`, a gaveta fechada ainda recebe tab e leitura.
- Empilhar duas gavetas disputando a mesma borda.

## Acessibilidade

- `role="dialog"` com `aria-labelledby` no título; `aria-modal="true"` só quando houver fundo bloqueante.
- Foco entra na gaveta ao abrir e é contido enquanto o fundo estiver bloqueado; Esc fecha.
- Ao fechar, devolver o foco exatamente ao gatilho que abriu.
- Título visível e no topo; o painel não é um mistério sem nome.
- Em `@media (prefers-reduced-motion: reduce)`, trocar o deslize por fade curto:

```css
@media (prefers-reduced-motion: reduce) {
  .gaveta[data-lado] {
    transform: none;
    transition: opacity var(--mov-duracao-rapida) linear, visibility 0s var(--mov-duracao-rapida);
  }
  .gaveta[data-lado][data-open="true"] {
    transition: opacity var(--mov-duracao-rapida) linear, visibility 0s;
  }
}
```
