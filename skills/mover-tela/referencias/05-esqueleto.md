# Esqueleto e revelação

## Quando usar

Quando o conteúdo ainda está carregando e você já sabe o formato dele: reserve o espaço exato que o conteúdo vai ocupar e mostre um placeholder com a mesma grade, para que a chegada do dado não empurre a tela (zero salto de layout). Depois, revele o conteúdo no mesmo lugar, sem o layout mudar. Não use quando o formato do resultado é imprevisível ou quando a espera passa de alguns segundos e o dado pode nunca chegar sem uma ação do usuário — aí o certo é um estado de erro ou vazio, não um esqueleto eterno.

## Gatilhos (HTML e estado)

O estado mora no container que representa a região carregável, não no esqueleto:

```html
<section data-estado="carregando" aria-busy="true" aria-live="polite">
  <ul class="lista-esqueleto" aria-hidden="true">
    <li class="item-esqueleto"><span class="linha" style="width: 60%"></span></li>
    <li class="item-esqueleto"><span class="linha" style="width: 45%"></span></li>
  </ul>
</section>
```

- `data-estado` vale `carregando`, `pronto`, `vazio` ou `erro`; é a fonte única do que renderizar.
- `aria-busy="true"` só enquanto `data-estado="carregando"`; ao virar `pronto`, remova.
- O esqueleto é `aria-hidden="true"`: ele é decoração, o leitor de tela ouve o anúncio, não cada bloco.
- O esqueleto espelha a grade do conteúdo real: mesmas alturas de linha, mesmas larguras de coluna, mesmo `gap`. Se o conteúdo tem três cartões de 180px, o esqueleto tem três blocos de 180px no mesmo grid.
- Use `grid-template-columns` idêntico ao do conteúdo final; o esqueleto herda a classe de grade, não a reinventa.

## Como (com os tokens)

O pulso é suave e contínuo, nunca piscante:

```css
.item-esqueleto {
  animation: esqueleto-pulso var(--mov-duracao-lenta) var(--mov-ease-linear) infinite alternate;
}
@keyframes esqueleto-pulso {
  from { opacity: 0.55; }
  to   { opacity: 1; }
}
```

- Pulso por opacidade, no ritmo `--mov-duracao-lenta`; nada de barra de brilho deslizando se o produto não pede isso.
- A revelação é cross-fade com um leve blur de saída, sobre um container de posição relativa que não muda de altura:

```css
.regiao[data-estado="carregando"] .conteudo { opacity: 0; visibility: hidden; }
.regiao[data-estado="pronto"] .conteudo {
  opacity: 1;
  visibility: visible;
  filter: blur(0);
  transition: opacity var(--mov-duracao-lenta) var(--mov-ease-padrao),
              filter var(--mov-duracao-lenta) var(--mov-ease-padrao);
}
.regiao[data-estado="pronto"] .esqueleto {
  opacity: 0;
  filter: blur(var(--mov-blur));
  transition: opacity var(--mov-duracao-lenta) var(--mov-ease-padrao),
              filter var(--mov-duracao-lenta) var(--mov-ease-padrao);
}
```

- Esqueleto e conteúdo ocupam o mesmo box (empilhados ou alternados sem reflow). A troca é opacidade/blur, jamais altura.
- O deslocamento óptico da entrada, se houver, é no máximo `--mov-distancia-curta`, e só dentro do box reservado.
- Quando o dado chega e a altura real é maior que a reservada, aceite o crescimento uma vez, de forma contida; o esqueleto deve ter sido dimensionado para errar para cima, não para baixo.
- Em `erro`, esconda o esqueleto e revele o estado de erro; o esqueleto nunca sobrevive ao erro.

## Não faça

- Esqueleto com altura diferente do conteúdo: garante o salto de layout que ele deveria evitar.
- Spinner no lugar do esqueleto quando o formato do conteúdo já é conhecido: desperdiça a chance de reservar o espaço.
- Pulso rápido, piscante ou com brilho forte: distrai e cansa; o pulso é discreto e lento.
- Manter o esqueleto pulsando depois de um erro ou de um vazio: ele sinaliza "vai chegar", o que é mentira nesses estados.
- Animar cada bloco do esqueleto em cascata infinita: vira ruído; o pulso é da peça toda, único.
- Transicionar altura, `margin` ou `gap` na troca para "acomodar" o conteúdo: isso é o salto, disfarçado.

## Acessibilidade

- `aria-busy="true"` no container enquanto carrega e o `aria-live="polite"` anunciando a mudança de estado: o leitor de tela ouve "carregando" e depois o resultado, não o esqueleto.
- Nunca anuncie o esqueleto: `aria-hidden="true"` nele, e o texto de status vindo de um nó separado e curto.
- Em `prefers-reduced-motion: reduce`, sem pulso (esqueleto estático) e revelação só por opacidade, sem blur e sem deslocamento:

```css
@media (prefers-reduced-motion: reduce) {
  .item-esqueleto { animation: none; opacity: 0.7; }
  .regiao .conteudo,
  .regiao .esqueleto { transition: opacity var(--mov-duracao-rapida) var(--mov-ease-linear);
                       filter: none; }
}
```

- Foque no que importa: se a região é um diálogo ou uma troca de rota, mova o foco ao que ficou pronto, sem prender o foco no placeholder.
- Garanta contraste do esqueleto contra o fundo (ele não pode sumir), e que o estado de erro seja lido e alcançável por teclado.
