# Número: mudança de valor

## Quando usar

Um valor numérico atualiza e a transição existe para o leitor perceber que ele mudou. Há dois casos, e tratá-los igual é o erro mais comum:

- **Evento** — o número é um marco e merece ser notado no instante da mudança: pontos ganhos, nível alcançado, resultado de um cálculo, saldo após uma operação. Acontece raramente e pode ter presença.
- **Frequente** — o número acompanha dados ao vivo: dashboard, cronômetro, ticker de mercado, contagem que sobe sozinha. A mudança é discreta, quase silenciosa; o movimento só evita o salto seco do dígito.

Se o número não muda por ação nem por dado novo, não anine. Primeira renderização entra estática.

## Gatilhos (HTML e estado)

- `data-tipo="evento|frequente"` escolhe a coreografia; `data-tendencia="sobe|desce"` define a direção do movimento e a cor opcional, nunca só a cor.
- `font-variant-numeric: tabular-nums` no valor, para todo dígito ocupar a mesma largura e o layout não pular quando 9 vira 10.
- No caso frequente, cada dígito é um elemento próprio: só o dígito que mudou anima, o resto fica parado.
- `aria-live` só no caso evento, e só quando o valor importa e não muda a cada segundo.

```html
<!-- evento: o valor inteiro entra -->
<span class="numero" data-tipo="evento" data-tendencia="sobe" role="status" aria-live="polite">
  <span class="valor">1.240</span>
</span>

<!-- frequente: sem live; cada dígito é um slot -->
<span class="numero" data-tipo="frequente" data-tendencia="desce" aria-hidden="true">
  <span class="digito" data-fase="parado">8</span>
  <span class="digito" data-fase="entrando">7</span>
</span>
```

## Como (com os tokens)

Evento: o valor entra deslocado e cresce com leve overshoot. `--mov-ease-mola` dá o quique contido; a distância é `--mov-distancia-base`, a duração `--mov-duracao-enfase`. O sinal vem de `data-tendencia`.

Frequente: o dígito que mudou sai por um lado e o novo entra pelo outro, com `--mov-duracao-rapida` e `--mov-distancia-curta`, curva `--mov-ease-suave`, sem mola. É um cross-fade curto, não um rolo de cassino.

```css
.numero { font-variant-numeric: tabular-nums; }
.numero .valor,
.numero .digito { display: inline-block; }
.numero[data-tendencia="sobe"]  { --sinal: 1; }
.numero[data-tendencia="desce"] { --sinal: -1; }

/* evento */
.numero[data-tipo="evento"] .valor {
  animation: numero-evento var(--mov-duracao-enfase) var(--mov-ease-mola);
}
@keyframes numero-evento {
  from { opacity: 0; transform: translateY(calc(var(--mov-distancia-base) * var(--sinal))) scale(0.92); }
  to   { opacity: 1; transform: none; }
}

/* frequente: só o dígito trocado se move */
.numero[data-tipo="frequente"] .digito {
  transition: opacity var(--mov-duracao-rapida) var(--mov-ease-suave),
              transform var(--mov-duracao-rapida) var(--mov-ease-suave);
}
.numero[data-tipo="frequente"] .digito[data-fase="saindo"] {
  opacity: 0;
  transform: translateY(calc(var(--mov-distancia-curta) * var(--sinal) * -1));
}
.numero[data-tipo="frequente"] .digito[data-fase="entrando"] {
  animation: digito-entra var(--mov-duracao-rapida) var(--mov-ease-suave);
}
@keyframes digito-entra {
  from { opacity: 0; transform: translateY(calc(var(--mov-distancia-curta) * var(--sinal))); }
  to   { opacity: 1; transform: none; }
}
```

O JS troca o texto e o `data-fase` no mesmo quadro, e remove o nó antigo ao fim da transição (leia a duração do token). Sob `reduce`, ele pode trocar direto.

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
  .numero[data-tipo="evento"] .valor,
  .numero[data-tipo="frequente"] .digito[data-fase="entrando"] {
    animation: numero-fade var(--mov-duracao-rapida) linear;
  }
  .numero[data-tipo="frequente"] .digito { transform: none; }
  @keyframes numero-fade { from { opacity: 0; } to { opacity: 1; } }
}
```
