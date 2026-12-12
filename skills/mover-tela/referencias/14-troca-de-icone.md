# Troca de ícone no mesmo slot

## Quando usar

Para um botão (ou um slot fixo) cujo ícone representa o estado atual e troca quando o estado muda: play↔pause, menu↔fechar, olho aberto↔olho fechado, som↔mudo. Os dois ícones são a mesma informação em pontos opostos, e o espaço é um só — a troca acontece dentro dele, sem o conteúdo ao redor se mexer. Não use para trocar de ícone entre telas diferentes (isso é navegação), nem quando os ícones não são o mesmo controle alternando; se são ações distintas, são botões distintos. Se a troca carrega um texto junto, o texto entra pela referência de troca de texto, não aqui.

## Gatilhos (HTML e estado)

Os dois ícones ficam empilhados no mesmo box, ocupando exatamente o mesmo espaço; só um é visível por vez. O estado mora no botão, e o rótulo acessível acompanha:

```html
<button class="troca" type="button" aria-pressed="false" aria-label="Reproduzir" data-estado="parado">
  <span class="troca__camada troca__camada--play" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>
  <span class="troca__camada troca__camada--pause" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></span>
</button>
```

- O botão é um grid e as duas camadas ficam na mesma célula (`grid-area: 1 / 1`), centralizadas.
- `data-estado` no botão (ou no slot) dirige o CSS; não use classe trocada à mão em dois lugares.
- O texto acessível do botão descreve a próxima ação ou o estado atual, de forma consistente no produto: com `aria-pressed`, o rótulo nomeia o controle ("Reproduzir") e o `aria-pressed` diz se está ativo; sem ele, `aria-label` muda para a ação ("Pausar" quando tocando).
- Os ícones são decoração (`aria-hidden`), o significado está no rótulo.

## Como (com os tokens)

Cross-fade curto com leve escala e desfoque: o ícone que sai encolhe e desfoca, o que entra cresce de um pouco menos que o tamanho cheio e vem a nítido. Ambos partem/chegam no centro do mesmo box, então nada desloca.

```css
.troca {
  display: inline-grid;
  width: 44px; height: 44px;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.troca__camada {
  grid-area: 1 / 1;
  place-self: center;
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao),
              transform var(--mov-duracao-rapida) var(--mov-ease-padrao),
              filter var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.troca__camada--pause {
  opacity: 0;
  transform: scale(0.9);
  filter: blur(var(--mov-blur));
}
.troca[data-estado="tocando"] .troca__camada--play {
  opacity: 0;
  transform: scale(0.9);
  filter: blur(var(--mov-blur));
}
.troca[data-estado="tocando"] .troca__camada--pause {
  opacity: 1;
  transform: scale(1);
  filter: blur(0);
}
```

- Escala de 0.9, menor que `--mov-escala-abertura` porque num ícone de 20px 0.96 não se vê; nunca acima de 1: sem overshoot, o controle parece firme.
- `--mov-duracao-rapida` é o teto: é um controle que responde a clique, e a troca tem que parecer imediata. Desfoque e escala cabem nesse tempo curto.
- Tudo por `opacity`, `transform` e `filter` — propriedades que o compositor anima sem reflow.

## Não faça

- Trocar o glifo do ícone no DOM (remover/inserir) sem atualizar o rótulo acessível: o leitor de tela anuncia o controle errado.
- Animar `width`, `height` ou o tamanho do botão: os ícones têm tamanhos diferentes e o botão "pula", empurrando o layout ao lado.
- Deixar os dois ícones lado a lado ou em fluxo, um empurrando o outro; eles dividem o mesmo slot, sobrepostos.
- Cross-fade longo (>= `--mov-duracao-base`) para um botão de ação: parece travado e some a resposta ao clique.
- Animar com a mola ou bounce; aqui o movimento é troca de estado, não celebração.
- Girar, quicar ou "flip 3D" entre os ícones sem motivo — ruído que não comunica nada além do que a troca já diz.

## Acessibilidade

- O rótulo do botão sempre reflete o estado real: com `aria-pressed`, troque o valor booleano; sem ele, troque o `aria-label` ("Reproduzir" ↔ "Pausar"). O visual e o rótulo mudam no mesmo commit.
- Mantenha o foco no botão durante a troca; não recrie o elemento nem mova o foco para outro lugar.
- Foco visível (`:focus-visible`) por cima do ícone, sem cortar por `overflow: hidden`.
- Ícones decorativos com `aria-hidden="true"`; nunca duplique o nome acessível no SVG e no botão.
- Contraste do ícone contra o fundo do botão e do foco contra a superfície, nos dois estados; alvo de toque de pelo menos 44×44px, mesmo que o ícone seja menor.
- Sob `prefers-reduced-motion: reduce`, troca só por cross-fade, sem escala nem desfoque, e sem atraso perceptível:

```css
@media (prefers-reduced-motion: reduce) {
  .troca[data-estado] .troca__camada {
    transition: opacity var(--mov-duracao-rapida) linear;
    transform: none;
    filter: none;
  }
}
```
