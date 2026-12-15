# Troca de texto: rótulo que muda no lugar

## Quando usar

Quando o texto de um controle muda no mesmo lugar para representar um estado: "Salvar" vira "Salvando" e depois "Salvo", ou o valor de um seletor troca sem sair do lugar. O elemento continua o mesmo; só o conteúdo interno muda, e a troca precisa ser lida como uma passagem de estado, não como um salto seco.

Não use para navegação entre telas nem para itens que entram e saem de uma lista — isso é entrada/saída, não troca de rótulo. Também não use quando os dois textos dizem coisas diferentes e a pessoa precisa reler o controle: aí a mudança deve ser explícita, sem disfarçar a troca. O gatilho é sempre um estado conhecido, nunca uma digitação contínua.

## Gatilhos (HTML e estado)

O controle carrega o estado atual em `data-estado`; cada texto visível é um filho com `data-fase="saindo|entrando"`. O controle mantém a largura do maior rótulo, para não pular.

```html
<button class="controle" type="button" data-estado="salvando" aria-live="polite">
  <span class="texto" data-fase="saindo" aria-hidden="true">Salvar</span>
  <span class="texto" data-fase="entrando">Salvando</span>
</button>
```

- `data-estado` identifica a transição (`salvar` → `salvando` → `salvo`).
- O texto que sai recebe `data-fase="saindo"` e `aria-hidden`; o que entra recebe `data-fase="entrando"`.
- `aria-live="polite"` só entra quando o estado precisa ser anunciado. Um rótulo puramente visual dispensa.
- Em repouso há um texto só, sem `data-fase`: o primeiro render não anima.
- A largura estável vem do container, com `min-inline-size` ou um sizer invisível de mesma métrica.

## Como (com os tokens)

O texto que sai sobe e desfoca; o que entra vem de baixo. Os dois ocupam a mesma célula do grid, e o antigo é removido ao fim da animação.

```css
.controle {
  display: inline-grid;
  align-items: center;
  justify-items: center;
  min-inline-size: var(--largura-controle, 10ch);
  overflow: hidden;
}
.controle .texto { grid-area: 1 / 1; white-space: nowrap; }

.controle .texto[data-fase="saindo"] {
  animation: texto-sai var(--mov-duracao-rapida) var(--mov-ease-padrao) both;
}
.controle .texto[data-fase="entrando"] {
  animation: texto-entra var(--mov-duracao-rapida) var(--mov-ease-padrao) both;
}

@keyframes texto-sai {
  from { opacity: 1; transform: none; filter: blur(0); }
  to   { opacity: 0; transform: translateY(calc(var(--mov-distancia-curta) * -1)); filter: blur(var(--mov-blur)); }
}
@keyframes texto-entra {
  from { opacity: 0; transform: translateY(var(--mov-distancia-curta)); filter: blur(var(--mov-blur)); }
  to   { opacity: 1; transform: none; filter: blur(0); }
}
```

O JS troca `data-estado`, marca o texto antigo como `saindo` e monta o novo como `entrando` no mesmo quadro; no `animationend`, remove o antigo e tira o `data-fase` do novo. A troca é curta porque o controle precisa responder ao toque.

## Não faça

- Deixar a largura do botão seguir o texto. A cada troca o controle pula e o layout vizinho se mexe.
- Usar transição longa (`--mov-duracao-base` ou mais) num controle que precisa responder de imediato.
- Trocar o texto dentro de `aria-live` a cada tecla; isso transforma um seletor em metralhadora de anúncios.
- Sobrepor os dois textos parados, sem um saindo enquanto o outro entra: vira borrão ilegível.
- Animar com deslocamento grande; a troca é micro e o olho não deve perseguir o rótulo.

## Acessibilidade

- Preserve o foco no próprio controle, trocando só o texto interno; nunca recrie o botão inteiro.
- Anuncie o estado relevante uma vez por transição, com `aria-live="polite"`; o texto que sai fica `aria-hidden`.
- O nome acessível acompanha o texto visível; se o rótulo muda, o anúncio muda junto e na mesma hora.
- Com `prefers-reduced-motion`, troque o deslocamento e o blur por cross-fade curto, mantendo a largura estável:

```css
@media (prefers-reduced-motion: reduce) {
  .controle .texto[data-fase="saindo"] {
    animation: texto-fade-sai var(--mov-duracao-rapida) linear both;
  }
  .controle .texto[data-fase="entrando"] {
    animation: texto-fade-entra var(--mov-duracao-rapida) linear both;
  }
  @keyframes texto-fade-sai { from { opacity: 1; } to { opacity: 0; } }
  @keyframes texto-fade-entra { from { opacity: 0; } to { opacity: 1; } }
}
```
