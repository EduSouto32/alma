# Modal (diálogo central)

Superfície centralizada sobre um overlay que escurece o resto. Não tem âncora: nasce do centro e captura o foco. O movimento aqui é sobre chegada — a tela troca de modo e o olho vai para o diálogo sem ambiguidade.

## Quando usar

- Precisa de uma decisão ou de um formulário antes de seguir: confirmação destrutiva, edição pontual, aviso que bloqueia o fluxo.
- O conteúdo é maior que um menu ou exige foco sustentado; não dá para fazer em popover ancorado.
- O contexto de fundo continua relevante, mas subordinado — daí o overlay animado junto.
- Se o conteúdo é apenas informativo e não exige decisão, prefira uma faixa ou toast: modal para tudo cansa.

## Gatilhos (HTML e estado)

- `role="dialog"` e `aria-modal="true"` no container do diálogo.
- `aria-labelledby` apontando para o título obrigatório; `aria-describedby` para o texto de apoio quando houver.
- `data-open="true|false"` no contêiner `.modal` é a fonte de verdade do aberto; overlay e diálogo, filhos dele, leem o mesmo estado.
- Overlay com clique-para-fechar apenas quando fechar for seguro; em ação destrutiva, o clique fora pode ser ignorado.
- Focus trap ativo enquanto aberto: `Tab` circula só dentro do diálogo. O foco inicial vai para o primeiro campo ou o botão principal.
- Ao fechar (`Esc`, cancelar, confirmar), o estado vira `false` e o foco volta ao elemento que abriu.

```html
<div class="modal" data-open="false">
  <div class="modal-overlay"></div>
  <div class="modal-dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-excluir" aria-describedby="apoio-excluir">
    <h2 id="titulo-excluir">Excluir o pedido?</h2>
    <p id="apoio-excluir">Esta ação não pode ser desfeita.</p>
    <button type="button">Cancelar</button>
    <button type="button">Excluir pedido</button>
  </div>
</div>
```

## Como (com os tokens)

- Abrir em `--mov-duracao-base` com `--mov-ease-suave`: escala de `--mov-escala-abertura` (`0.96`) até `1`, e opacidade de `0` a `1` no mesmo tempo.
- Fechar mais rápido, em `--mov-duracao-rapida` com `--mov-ease-padrao`, porque a saída já foi decidida e a resposta precisa ser imediata.
- O overlay anima junto, só opacidade, de transparente ao tom de fundo, na mesma janela do diálogo. Overlay instantâneo com diálogo animado parece bug.
- Trave o scroll do fundo ao abrir (`overflow: hidden` no `html`/`body` ou no container raiz) e destrave ao fechar; nunca no meio da animação, para não reflowar a tela sob o diálogo.
- Centralize com o layout (grid/flex), não com `translate` de posição, para que a escala parta do centro real.
- Mantenha o nó montado enquanto fecha e só aplique `visibility: hidden` ao fim, no contêiner: overlay e diálogo herdam, e nada fechado recebe foco nem clique.

```css
.modal {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  visibility: hidden;
  transition: visibility 0s var(--mov-duracao-rapida);
}
.modal[data-open="true"] {
  visibility: visible;
  transition: visibility 0s;
}
.modal-overlay {
  position: absolute;
  inset: 0;
  background: var(--cor-fundo-escurecido);
  opacity: 0;
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.modal-dialogo {
  position: relative;
  background: var(--cor-superficie);
  opacity: 0;
  transform: scale(var(--mov-escala-abertura));
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-padrao),
    transform var(--mov-duracao-rapida) var(--mov-ease-padrao);
}
.modal[data-open="true"] .modal-overlay {
  opacity: 1;
  transition: opacity var(--mov-duracao-base) var(--mov-ease-suave);
}
.modal[data-open="true"] .modal-dialogo {
  opacity: 1;
  transform: scale(1);
  transition: opacity var(--mov-duracao-base) var(--mov-ease-suave),
    transform var(--mov-duracao-base) var(--mov-ease-suave);
}
@media (prefers-reduced-motion: reduce) {
  .modal[data-open="false"] { transition: visibility 0s var(--mov-duracao-micro); }
  .modal[data-open] .modal-overlay,
  .modal[data-open] .modal-dialogo {
    transform: none;
    transition: opacity var(--mov-duracao-micro) linear;
  }
}
```

## Não faça

- Fazer o modal "pular" de um canto ou deslizar da borda: sem âncora, ele pertence ao centro. Qualquer trajetória lateral sugere origem que não existe.
- Bounce decorativo, escala acima de `1` ou elástico: diálogo é decisão, não brinquedo. O movimento termina onde o conteúdo fica.
- Esquecer o overlay animado: fundo que aparece seco enquanto o diálogo cresce denuncia duas velocidades.
- Fechar sem devolver o foco ao gatilho: o usuário de teclado se perde no documento.
- Destravar o scroll antes do fim da saída, reflowando a página sob o overlay ainda visível.
- Empilhar dois modais com animações concorrentes. Se há diálogo sobre diálogo, o segundo é um caso raro e merece tratamento próprio.

## Acessibilidade

- `aria-modal="true"` e `role="dialog"`, com `aria-labelledby` sempre preenchido por um título visível.
- Focus trap real: `Tab` e `Shift+Tab` não escapam do diálogo; itens fora ficam inalcançáveis enquanto aberto.
- Foco inicial dentro do diálogo (primeiro campo ou ação primária). `Esc` fecha e o foco retorna ao trigger que abriu.
- Clique fora fecha apenas quando isso não perde dados; caso contrário, ofereça um cancelar explícito.
- Com `prefers-reduced-motion: reduce`, sem escala: só fade de `--mov-duracao-micro`. A mudança de modo permanece legível sem o movimento.
- O overlay escurece o fundo o suficiente para o contraste do diálogo, independentemente da animação.
