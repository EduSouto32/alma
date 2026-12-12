# Transição de página (irmã)

## Quando usar

Na navegação entre duas telas **irmãs e relacionadas**, em que a direção do movimento comunica o fluxo: lista → detalhe, passo 1 → passo 2, categoria → subcategoria. A pergunta que a animação responde é "de onde vim e para onde fui dentro da mesma jornada". Não é para toda navegação: troca entre áreas não relacionadas (conta → relatórios), entrada pela primeira vez, ou qualquer clique que precisa ser instantâneo. Se o usuário não consegue dizer qual era a tela anterior, a transição mente e vira enfeite. Uma transição por par de telas relacionadas, não um efeito global de rota.

## Gatilhos (HTML e estado)

O container da região que troca carrega a direção do movimento, derivada do histórico — não do gosto:

```html
<main id="conteudo" data-direcao="frente">...</main>
```

- `data-direcao="frente"` quando o usuário avança no fluxo (lista → detalhe, passo → passo); `data-direcao="volta"` quando recua (botão voltar, breadcrumb, gesto de voltar).
- A direção é **estado**, não classe solta: calcule-a comparando a profundidade/posição da rota nova com a atual antes de renderizar. Rota mais profunda = frente; mais rasa = volta; mesma profundidade = sem deslize (cross-fade).
- Se o framework tiver a **View Transitions API** (`document.startViewTransition`), use-a: ela preserva o snapshot das duas telas e você só define as animações por `::view-transition-old`/`::view-transition-new`. Sem suporte, o mesmo `data-direcao` alimenta uma classe de entrada/saída na troca de rota.
- O container fixo (cabeçalho, navegação persistente) fica **fora** de `#conteudo`; só a região que troca anima.

## Como (com os tokens)

Deslize lateral **curto** com fade: a tela nova entra da lateral coerente com a direção, a antiga sai para o lado oposto, ambas no mesmo eixo e distância pequena.

```css
/* Fallback por estado, quando não há View Transitions */
#conteudo[data-direcao="frente"] {
  animation: entrar-frente var(--mov-duracao-base) var(--mov-ease-suave);
}
#conteudo[data-direcao="volta"] {
  animation: entrar-volta var(--mov-duracao-base) var(--mov-ease-suave);
}

@keyframes entrar-frente {
  from { opacity: 0; transform: translateX(var(--mov-distancia-media)); }
  to   { opacity: 1; transform: translateX(0); }
}
@keyframes entrar-volta {
  from { opacity: 0; transform: translateX(calc(var(--mov-distancia-media) * -1)); }
  to   { opacity: 1; transform: translateX(0); }
}
```

- `--mov-ease-suave` e `--mov-duracao-base`: a tela assenta, não quica. Nada de `--mov-duracao-lenta` aqui — atrasa a leitura do conteúdo novo.
- `--mov-distancia-media` é o teto do deslocamento; deslocar uma tela inteira na largura do viewport parece um carrossel e cansa. O eixo x é suficiente para dizer a direção.
- Com View Transitions, aplique a mesma distância e curva aos pseudo-elementos, sempre com `mix-blend-mode: normal` e sem animar `width`/`height` do snapshot:

```css
::view-transition-old(conteudo) { animation: sair var(--mov-duracao-base) var(--mov-ease-suave); }
::view-transition-new(conteudo) { animation: entrar-frente var(--mov-duracao-base) var(--mov-ease-suave); }
```

- Se o deslize não couber (telas largas lado a lado, conteúdo que não tem relação direcional), troque por **cross-fade** puro com `--mov-duracao-rapida`: só opacidade, sem `transform`.
- A tela antiga e a nova nunca animam **por cima** do conteúdo fixo: o cabeçalho e a navegação ficam parados; se cruzar com eles, o snapshots da View Transition precisa recortar só a região que troca.

## Não faça

- Deslizar em **toda** navegação: quando tudo se move, nada comunica; o movimento perde o valor de sinalizar fluxo e o produto fica lento e cansativo.
- Animar sem distinguir frente e voltar: mesma direção para os dois sentidos quebra o modelo mental do histórico — o usuário não sabe se avançou ou recuou.
- Bloquear a interação durante a animação: a tela nova precisa aceitar clique/foco assim que aparece, não depois do último frame.
- Animar a tela toda com zoom, escala ou rotação: distort o layout, some com a hierarquia e dá enjoo. Escala só em superfície pequena (modal), nunca em página.
- Animar duas telas independentes ao mesmo tempo, ou animar a troca com o usuário já interagindo na nova.

## Acessibilidade

- Ao trocar de tela, **mova o foco** para o título principal (`h1`) ou o primeiro elemento focável da nova tela, com `tabindex="-1"` no título para recebê-lo. O foco não pode ficar no link/botão que sumiu.
- Anuncie a mudança de contexto: um `aria-live="polite"` com o nome da tela nova, ou deixe o `h1` receber o foco — leitor de tela lê o cabeçalho e confirma onde está.
- Gerencie o histórico de verdade (`pushState`/`popstate`); a direção da animação é consequência do histórico, não um parâmetro inventado na tela. Voltar pelo navegador tem que ser igual ao gesto de voltar.
- Em `prefers-reduced-motion: reduce`, o deslize vira **cross-fade rápido** — sem `transform`, sem deslocamento:

```css
@media (prefers-reduced-motion: reduce) {
  #conteudo[data-direcao] { animation: aparecer var(--mov-duracao-rapida) var(--mov-ease-padrao); }
  @keyframes aparecer { from { opacity: 0; } to { opacity: 1; } }
  ::view-transition-old(conteudo),
  ::view-transition-new(conteudo) { animation-duration: var(--mov-duracao-rapida); }
}
```

- O foco e o anúncio acontecem **independentemente** do movimento: mesmo sem animação, a nova tela recebe foco e é anunciada.
