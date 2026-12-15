# Número: mudança de valor

## Quando usar

Um valor numérico atualiza e a transição existe para o leitor perceber que ele mudou. Há dois casos, e tratá-los igual é o erro mais comum:

- **Evento** — o número é um marco e merece ser notado no instante da mudança: pontos ganhos, nível alcançado, resultado de um cálculo, saldo após uma operação. Acontece raramente e pode ter presença.
- **Frequente** — o número acompanha dados ao vivo: dashboard, cronômetro, ticker de mercado, contagem que sobe sozinha. A mudança é discreta, quase silenciosa; o movimento só evita o salto seco do dígito.

Se o número não muda por ação nem por dado novo, não anime. Primeira renderização entra estática.

## Gatilhos (HTML e estado)

- `data-tipo="evento|frequente"` escolhe a coreografia; `data-tendencia="sobe|desce"` define a direção do movimento e a cor opcional, nunca só a cor.
- `font-variant-numeric: tabular-nums` no valor, para todo dígito ocupar a mesma largura e o layout não pular quando 9 vira 10.
- No caso frequente, cada dígito tem a sua casa (`.casa`), onde o que sai e o que entra se sobrepõem: só o dígito que mudou anima, o resto fica parado.
- Os dígitos soltos são `aria-hidden`; o valor inteiro vai num texto só para o leitor de tela (`.so-leitor`), atualizado junto.
- `data-mudou` marca a mudança do caso evento: entra pelo JS, nunca no primeiro render, e sai no fim da animação.
- `aria-live` só no caso evento, e só quando o valor importa e não muda a cada segundo.

```html
<!-- evento: o valor inteiro entra -->
<span class="numero" data-tipo="evento" data-tendencia="sobe" role="status" aria-live="polite">
  <span class="valor">1.240</span>
</span>

<!-- frequente: sem live; 88 acabou de virar 87 -->
<span class="numero" data-tipo="frequente" data-tendencia="desce">
  <span class="so-leitor">87</span>
  <span class="digitos" aria-hidden="true">
    <span class="casa"><span class="digito" data-fase="parado">8</span></span>
    <span class="casa">
      <span class="digito" data-fase="saindo">8</span>
      <span class="digito" data-fase="entrando">7</span>
    </span>
  </span>
</span>
```

## Como (com os tokens)

Evento: o valor entra deslocado e cresce com leve overshoot. `--mov-ease-mola` dá o quique contido; a distância é `--mov-distancia-base`, a duração `--mov-duracao-enfase`. O sinal vem de `data-tendencia`.

Frequente: o dígito que mudou sai por um lado e o novo entra pelo outro, com `--mov-duracao-rapida` e `--mov-distancia-curta`, curva `--mov-ease-suave`, sem mola. É um cross-fade curto, não um rolo de cassino.

```css
.numero { --sinal: 1; font-variant-numeric: tabular-nums; }
.numero .valor,
.numero .digito { display: inline-block; }
.numero[data-tendencia="desce"] { --sinal: -1; }

/* evento */
.numero[data-tipo="evento"] .valor[data-mudou] {
  animation: numero-evento var(--mov-duracao-enfase) var(--mov-ease-mola);
}
@keyframes numero-evento {
  from { opacity: 0; transform: translateY(calc(var(--mov-distancia-base) * var(--sinal))) scale(0.92); }
  to   { opacity: 1; transform: none; }
}

/* frequente: só o dígito trocado se move */
.numero .digitos { display: inline-flex; } /* sem o espaço do HTML entre os dígitos */
.numero .casa { display: inline-grid; }
.numero .casa > .digito { grid-area: 1 / 1; }
.numero[data-tipo="frequente"] .digito[data-fase="saindo"] {
  animation: digito-sai var(--mov-duracao-rapida) var(--mov-ease-suave) forwards;
}
.numero[data-tipo="frequente"] .digito[data-fase="entrando"] {
  animation: digito-entra var(--mov-duracao-rapida) var(--mov-ease-suave);
}
@keyframes digito-sai {
  from { opacity: 1; transform: none; }
  to   { opacity: 0; transform: translateY(calc(var(--mov-distancia-curta) * var(--sinal) * -1)); }
}
@keyframes digito-entra {
  from { opacity: 0; transform: translateY(calc(var(--mov-distancia-curta) * var(--sinal))); }
  to   { opacity: 1; transform: none; }
}
```

No frequente, o JS marca o dígito antigo como `saindo`, põe o novo como `entrando` na mesma casa e remove o antigo no `animationend`. No evento, mudar o texto não recomeça a animação; quem recomeça é o atributo:

```js
function marcarMudanca(valor, texto) {
  valor.textContent = texto;
  valor.removeAttribute('data-mudou');
  void valor.offsetWidth; // sem isto, a segunda mudança não anima
  valor.setAttribute('data-mudou', '');
  valor.addEventListener('animationend', () => valor.removeAttribute('data-mudou'), { once: true });
}
```

## Não faça

- Tambor 3D, roleta ou coluna girando no dashboard; em número frequente isso é ruído e atrapalha a leitura.
- Reanimar a cada tick rápido; acima de ~1 mudança por segundo o movimento vira pisca-pisca.
- Deixar a largura do número variar sem `tabular-nums`; o texto vizinho pula junto.
- Usar o pop de evento em contador ao vivo, ou o fade discreto num marco que deveria ser notado.
- Animar a primeira renderização; o primeiro valor aparece parado.

## Acessibilidade

- `tabular-nums` mantém o valor estável e legível enquanto muda.
- `aria-live="polite"` só no evento, para não tagarelar em cada atualização frequente; um contador ao vivo fica fora da região viva e é lido quando a pessoa quiser.
- O valor final precisa estar legível no fim da animação; não esconda o número atrás de opacidade baixa por tempo demais.
- Com `prefers-reduced-motion`, troque rolagem e overshoot por um fade curto, sem deslocamento:

```css
@media (prefers-reduced-motion: reduce) {
  .numero[data-tipo="evento"] .valor[data-mudou],
  .numero[data-tipo="frequente"] .digito[data-fase="entrando"] {
    animation: numero-aparece var(--mov-duracao-rapida) linear;
  }
  .numero[data-tipo="frequente"] .digito[data-fase="saindo"] {
    animation: numero-some var(--mov-duracao-rapida) linear forwards;
  }
  @keyframes numero-aparece { from { opacity: 0; } to { opacity: 1; } }
  @keyframes numero-some { from { opacity: 1; } to { opacity: 0; } }
}
```
