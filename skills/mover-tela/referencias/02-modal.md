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
- `data-open="true|false"` é a fonte de verdade do aberto; overlay e diálogo leem o mesmo estado.
- Overlay com clique-para-fechar apenas quando fechar for seguro; em ação destrutiva, o clique fora pode ser ignorado.
- Focus trap ativo enquanto aberto: `Tab` circula só dentro do diálogo. O foco inicial vai para o primeiro campo ou o botão principal.
- Ao fechar (`Esc`, cancelar, confirmar), o estado vira `false` e o foco volta ao elemento que abriu.

## Como (com os tokens)

- Abrir em `--mov-duracao-base` com `--mov-ease-suave`: escala de `--mov-escala-abertura` (`0.96`) até `1`, e opacidade de `0` a `1` no mesmo tempo.
- Fechar mais rápido — `--mov-duracao-rapida` a `--mov-duracao-micro` — porque a saída já foi decidida e a resposta precisa ser imediata.
- O overlay anima junto, só opacidade, de transparente ao tom de fundo, na mesma janela do diálogo. Overlay instantâneo com diálogo animado parece bug.
- Trave o scroll do fundo ao abrir (`overflow: hidden` no `html`/`body` ou no container raiz) e destrave ao fechar; nunca no meio da animação, para não reflowar a tela sob o diálogo.
- Centralize com o layout (grid/flex), não com `translate` de posição, para que a escala parta do centro real.
- Mantenha o nó montado enquanto fecha e só aplique `visibility: hidden` ao fim, igual ao menu — evita flash e clique fantasma.

```css
.modal-overlay {
  opacity: 0;
  visibility: hidden;
  transition: opacity var(--mov-duracao-base) var(--mov-ease-padrao),
    visibility 0s var(--mov-duracao-base);
}
.modal-dialogo {
  opacity: 0;
  transform: scale(var(--mov-escala-abertura));
  transition: opacity var(--mov-duracao-base) var(--mov-ease-padrao),
    transform var(--mov-duracao-base) var(--mov-ease-padrao);
}
[data-open="true"] .modal-overlay {
  opacity: 1;
  visibility: visible;
  transition: opacity var(--mov-duracao-base) var(--mov-ease-suave), visibility 0s;
}
[data-open="true"] .modal-dialogo {
  opacity: 1;
  transform: scale(1);
  transition: opacity var(--mov-duracao-base) var(--mov-ease-suave),
    transform var(--mov-duracao-base) var(--mov-ease-suave);
}
@media (prefers-reduced-motion: reduce) {
  .modal-overlay,
  .modal-dialogo,
  [data-open="true"] .modal-overlay,
  [data-open="true"] .modal-dialogo {
    transition: opacity var(--mov-duracao-micro) linear;
    transform: none;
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
