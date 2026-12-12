# Alternar: toggle e switch

## Quando usar

Para um estado ligado/desligado que persiste: configuração, preferência, uma opção que fica valendo depois do clique. É um controle, não uma ação momentânea, e por isso o polegar permanece na nova posição. Não use switch para disparar uma ação única ("enviar", "sincronizar agora"); isso é botão. Se a mudança só faz efeito depois de um "Salvar" separado, deixe isso explícito no rótulo ou na tela.

## Gatilhos (HTML e estado)

O controle é um `<button>` com `role="switch"` e `aria-checked="true|false"`, ligado ao rótulo por `aria-labelledby` ou dentro de um `<label>`. O estado visual vem de `data-checked="true|false"` no próprio controle, para o CSS reagir sem depender da classe. Espaço e Enter alternam; o estado real mora no `aria-checked`, que é a fonte da verdade para o leitor de tela e para o CSS. O polegar é um elemento interno posicionado; o trilho é o fundo do botão.

```html
<label class="linha">
  <span id="rotulo-tema">Modo escuro</span>
  <button role="switch" aria-checked="false" aria-labelledby="rotulo-tema"
          data-checked="false" class="chave">
    <span class="polegar" aria-hidden="true"></span>
  </button>
</label>
```

## Como (com os tokens)

O polegar viaja com `transform: translateX(...)` — nunca com `left` — em `--mov-duracao-rapida` e `--mov-ease-mola`, e a cor do trilho acompanha no mesmo tempo e curva, para os dois moverem juntos. Em produto sóbrio, troque a mola por `--mov-ease-padrao` e o movimento fica puro deslocamento, sem overshoot. O overshoot da mola, quando usado, é discreto: o suficiente para o polegar parecer físico, não para balançar. A distância do `translateX` é a largura do trilho menos o polegar menos as folgas, calculada uma vez e guardada.

```css
.chave {
  position: relative;
  width: 44px; height: 24px;
  padding: 2px;
  border: none; border-radius: 999px;
  background: var(--cor-trilho-desligado);
  transition: background-color var(--mov-duracao-rapida) var(--mov-ease-mola);
  cursor: pointer;
}
.chave[data-checked="true"] { background: var(--cor-trilho-ligado); }

.polegar {
  display: block;
  width: 20px; height: 20px;
  border-radius: 50%;
  background: var(--cor-polegar);
  transform: translateX(0);
  transition: transform var(--mov-duracao-rapida) var(--mov-ease-mola);
}
.chave[data-checked="true"] .polegar { transform: translateX(20px); }
```

## Não faça

- Animar `left`, `margin` ou a largura do polegar; isso provoca reflow e trava em listas longas. Use `transform`.
- Overshoot exagerado que faz o controle parecer brinquedo; mola sutil ou nenhuma.
- Comunicar o estado só pela cor; o polegar precisa mudar de lado, para quem não distingue as cores.
- Trocar o texto do rótulo a cada clique ("Ativar"/"Desativar") mudando a largura do controle e empurrando o layout; o rótulo descreve a opção, o estado mora no switch.
- Fazer o switch parecer um botão de ação momentânea; polegar que volta sozinho confunde o que é estado.

## Acessibilidade

`role="switch"` com `aria-checked` correto é o que garante a leitura do estado; sem ele, o leitor de tela não sabe se está ligado. Operável por teclado (Tab alcança, Espaço/Enter alternam) e com foco visível, sem remover o outline sem substituto. Garanta contraste do polegar contra o trilho e do trilho contra o fundo, nos dois estados. Sob `prefers-reduced-motion: reduce`, mantenha o deslocamento essencial, curto, para o polegar ainda mudar de lado, e remova a mola: mesma curva padrão, sem overshoot.

```css
@media (prefers-reduced-motion: reduce) {
  .chave, .polegar {
    transition: transform var(--mov-duracao-micro) ease-out;
  }
  .chave { transition: background-color var(--mov-duracao-micro) ease-out; }
}
```
