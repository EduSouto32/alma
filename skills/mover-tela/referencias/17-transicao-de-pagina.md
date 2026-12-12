# Transição de página (irmã)

## Quando usar

Na navegação entre duas telas **irmãs e relacionadas**, em que a direção do movimento comunica o fluxo: lista → detalhe, passo 1 → passo 2, categoria → subcategoria. A pergunta que a animação responde é "de onde vim e para onde fui dentro da mesma jornada". Não é para toda navegação: troca entre áreas não relacionadas (conta → relatórios), entrada pela primeira vez, ou qualquer clique que precisa ser instantâneo. Se o usuário não consegue dizer qual era a tela anterior, a transição mente e vira enfeite. Uma transição por par de telas relacionadas, não um efeito global de rota.

## Gatilhos (HTML e estado)

A direção do movimento, derivada do histórico e não do gosto, fica no `<html>`: os pseudo-elementos da View Transition nascem dele, então o mesmo atributo dirige a API e o fallback.

```html
<html data-direcao="frente">
  ...
  <main id="conteudo">...</main>
```

- `data-direcao="frente"` quando o usuário avança no fluxo (lista → detalhe, passo → passo); `data-direcao="volta"` quando recua (botão voltar, breadcrumb, gesto de voltar).
- A direção é **estado**, não classe solta: calcule-a comparando a profundidade/posição da rota nova com a atual antes de renderizar. Rota mais profunda = frente; mais rasa = volta; mesma profundidade = `data-direcao="nenhuma"`, só cross-fade.
- Se o framework tiver a **View Transitions API** (`document.startViewTransition`), use-a: ela preserva o snapshot das duas telas e você só define as animações por `::view-transition-old`/`::view-transition-new`. `#conteudo` precisa de `view-transition-name`, senão a página inteira vira um snapshot só. Sem suporte, `data-entrando` em `#conteudo` anima a tela nova.
- O atributo precisa sair e voltar para a animação recomeçar; sem isso, a segunda navegação na mesma direção não se move:

```js
function trocarTela(direcao, renderizar) {
  document.documentElement.dataset.direcao = direcao; // frente | volta | nenhuma
  if (document.startViewTransition) return document.startViewTransition(renderizar).updateCallbackDone;
  renderizar();
  const conteudo = document.getElementById('conteudo');
  conteudo.removeAttribute('data-entrando');
  void conteudo.offsetWidth;
  conteudo.setAttribute('data-entrando', '');
}
```

- O container fixo (cabeçalho, navegação persistente) fica **fora** de `#conteudo`; só a região que troca anima.

## Como (com os tokens)

Deslize lateral **curto** com fade: a tela nova entra da lateral coerente com a direção, a antiga sai para o lado oposto, ambas no mesmo eixo e distância pequena.

```css
html { --sentido: 1; }
html[data-direcao="volta"] { --sentido: -1; }
html[data-direcao="nenhuma"] { --sentido: 0; }

:root { view-transition-name: none; } /* só #conteudo é capturado */
#conteudo { view-transition-name: conteudo; }

/* Fallback, quando não há View Transitions */
#conteudo[data-entrando] {
  animation: tela-entra var(--mov-duracao-base) var(--mov-ease-suave);
}

@keyframes tela-entra {
  from { opacity: 0; transform: translateX(calc(var(--mov-distancia-media) * var(--sentido))); }
  to   { opacity: 1; transform: none; }
}
@keyframes tela-sai {
  from { opacity: 1; transform: none; }
  to   { opacity: 0; transform: translateX(calc(var(--mov-distancia-media) * var(--sentido) * -1)); }
}
```

- `--mov-ease-suave` e `--mov-duracao-base`: a tela assenta, não quica. Nada de `--mov-duracao-lenta` aqui — atrasa a leitura do conteúdo novo.
- `--mov-distancia-media` é o teto do deslocamento; deslocar uma tela inteira na largura do viewport parece um carrossel e cansa. O eixo x é suficiente para dizer a direção.
- `--sentido` inverte o eixo na volta e zera o deslize quando não há direção: as duas animações servem aos três casos.
- Com View Transitions, os pseudo-elementos usam as mesmas animações. O grupo não anima, para o snapshot não esticar entre telas de alturas diferentes, e o ponteiro atravessa a camada da transição. Com a raiz fora da captura, o cabeçalho e a navegação ficam parados e clicáveis:

```css
::view-transition { pointer-events: none; }
::view-transition-group(conteudo) { animation: none; }
::view-transition-old(conteudo) { animation: tela-sai var(--mov-duracao-base) var(--mov-ease-suave) both; }
::view-transition-new(conteudo) { animation: tela-entra var(--mov-duracao-base) var(--mov-ease-suave) both; }
```

- Enquanto a API anima, a tela nova já aceita foco e teclado, mas não clique: o navegador não entrega o ponteiro a um elemento capturado. São 250ms; se o clique imediato importa ali, use só o fallback.
- Se o deslize não couber (telas largas lado a lado, conteúdo sem relação direcional), use `data-direcao="nenhuma"`.
- A tela antiga e a nova nunca animam **por cima** do conteúdo fixo: o cabeçalho e a navegação ficam parados; por isso a raiz fica com `view-transition-name: none` e só `#conteudo` tem nome.

## Não faça

- Deslizar em **toda** navegação: quando tudo se move, nada comunica; o movimento perde o valor de sinalizar fluxo e o produto fica lento e cansativo.
- Animar sem distinguir frente e voltar: mesma direção para os dois sentidos quebra o modelo mental do histórico — o usuário não sabe se avançou ou recuou.
- Bloquear a interação durante a animação: foco e teclado valem assim que a tela nova aparece, e nada de `pointer-events: none` em `#conteudo` nem de espera no JS.
- Animar a tela toda com zoom, escala ou rotação: distorce o layout, some com a hierarquia e dá enjoo. Escala só em superfície pequena (modal), nunca em página.
- Animar duas telas independentes ao mesmo tempo, ou animar a troca com o usuário já interagindo na nova.

## Acessibilidade

- Ao trocar de tela, **mova o foco** para o título principal (`h1`) ou o primeiro elemento focável da nova tela, com `tabindex="-1"` no título para recebê-lo. O foco não pode ficar no link/botão que sumiu.
- Anuncie a mudança de contexto: um `aria-live="polite"` com o nome da tela nova, ou deixe o `h1` receber o foco — leitor de tela lê o cabeçalho e confirma onde está.
- Gerencie o histórico de verdade (`pushState`/`popstate`); a direção da animação é consequência do histórico, não um parâmetro inventado na tela. Voltar pelo navegador tem que ser igual ao gesto de voltar.
- Em `prefers-reduced-motion: reduce`, o deslize vira **cross-fade rápido** — sem `transform`, sem deslocamento:

```css
@media (prefers-reduced-motion: reduce) {
  html[data-direcao] { --sentido: 0; }
  #conteudo[data-entrando],
  ::view-transition-old(conteudo),
  ::view-transition-new(conteudo) { animation-duration: var(--mov-duracao-rapida); }
}
```

- O foco e o anúncio acontecem **independentemente** do movimento: mesmo sem animação, a nova tela recebe foco e é anunciada.
