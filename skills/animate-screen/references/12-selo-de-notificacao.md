# Selo de notificação: badge sobre ícone

## Quando usar

Um indicador pequeno pousa sobre um trigger para dizer que há algo novo ali: contagem de não lidas, item pendente, status. É informação **acessória** sobre o botão; o botão continua sendo o que se clica, e o selo só qualifica. Se o selo carrega a informação principal, ele não é selo — é o conteúdo, e vai para outro lugar.

O selo aparece quando passa de zero para um (ou de um estado para outro) e some quando zera. Não é enfeite permanente: sem valor, não há selo.

## Gatilhos (HTML e estado)

- A contagem ou o estado vai no **rótulo acessível do trigger**: `aria-label="Mensagens, 3 não lidas"`. O selo visual é `aria-hidden="true"`, porque repetir o número em dois lugares confunde o leitor de tela.
- `data-badge="entrando|visivel|vazio"` no selo dirige a entrada, o repouso e a saída. `entrando` é o ponto de partida: force o primeiro quadro (`void selo.offsetWidth`) e passe a `visivel`. No primeiro render com contagem, o selo já nasce `visivel`, parado.
- A mudança de contagem com o selo já visível é a troca de dígito do caso frequente de `11-numero.md`, com o HTML e o CSS de lá dentro do selo; não é uma nova entrada.
- Use `font-variant-numeric: tabular-nums` para o selo não mudar de largura quando a contagem cresce.

```html
<button class="icone-notificacao" type="button" aria-label="Mensagens, 3 não lidas">
  <svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><!-- envelope --></svg>
  <span class="selo" data-badge="entrando" aria-hidden="true">
    <span class="numero" data-tipo="frequente">
      <span class="digitos"><span class="casa"><span class="digito" data-fase="parado">3</span></span></span>
    </span>
  </span>
</button>
```

## Como (com os tokens)

O selo entra deslizando na diagonal de fora do canto e dá um pop contido: começa deslocado em `--mov-distancia-curta` nos dois eixos e em escala menor, e chega ao repouso com `--mov-ease-mola` em `--mov-duracao-enfase`. A mola é curta; é um pouso, não um salto.

Quando a contagem muda com o selo já presente, só o número se move, sem repetir o pop. Ao zerar, o selo encolhe e some com `--mov-duracao-rapida` e `--mov-ease-suave`, sem mola.

```css
.icone-notificacao { position: relative; }

.selo {
  position: absolute;
  inset-block-start: calc(var(--mov-distancia-curta) * -1);
  inset-inline-end: calc(var(--mov-distancia-curta) * -1.5);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.125rem;
  height: 1.125rem;
  padding-inline: 0.25rem;
  border-radius: 999px;
  background: var(--cor-acento);
  color: var(--cor-sobre-acento);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  opacity: 0;
  transform: translate(var(--mov-distancia-curta), calc(var(--mov-distancia-curta) * -1)) scale(0.7);
  transition: transform var(--mov-duracao-rapida) var(--mov-ease-suave),
              opacity var(--mov-duracao-rapida) var(--mov-ease-suave);
}

.selo[data-badge="visivel"] {
  opacity: 1;
  transform: none;
  transition: transform var(--mov-duracao-enfase) var(--mov-ease-mola),
              opacity var(--mov-duracao-rapida) var(--mov-ease-suave);
}
.selo[data-badge="vazio"]   { opacity: 0; transform: scale(0.6); }
```

A contagem acima de 99 vira "99+" em texto, para o selo não crescer sem limite.

## Não faça

- Badge pulsando em loop; movimento perpétuo distrai do que importa.
- Reanimar a entrada a cada revalidação de dado, mesmo com a contagem igual.
- Selo decorativo sem significado, que não corresponde a nenhum estado do sistema.
- Número com contraste fraco sobre o fundo do selo; ele precisa ser lido, não só visto.
- Repetir a contagem no `aria-label` do botão e no conteúdo acessível do selo ao mesmo tempo.

## Acessibilidade

- A contagem e o estado vivem no texto acessível do botão, não só no selo visual; o selo é `aria-hidden="true"`.
- Atualize o `aria-label` quando a contagem mudar, mas sem transformar o botão em região viva que anuncia cada mudança.
- "3 não lidas" é melhor que "3": o rótulo diz o que o número significa.
- Com `prefers-reduced-motion`, o selo entra com fade, sem slide nem pop:

```css
@media (prefers-reduced-motion: reduce) {
  .selo[data-badge] {
    transform: none;
    transition: opacity var(--mov-duracao-rapida) linear;
  }
}
```
