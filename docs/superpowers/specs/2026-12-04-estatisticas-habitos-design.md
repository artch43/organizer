# Estatísticas de hábitos: leitura de relance

Data: 2026-12-04 · Tamanho: mudança pequena (uma tela, dados já calculados)

## Intenção

A aba de estatísticas de hábitos (`frontend/src/components/HabitStatistics.tsx`) hoje é uma lista de frações
("12 de 30 dias · 40% de conclusão") ordenada pela menor taxa. Para entender, a pessoa precisa ler e comparar
números de cabeça, e nada diz se ela está indo bem ou mal. O objetivo é que qualquer pessoa bata o olho e
entenda, sem esforço, o que os dados dizem: como está no geral, se melhorou, e onde precisa agir.

## Metas, não metas e anti-metas

- **Metas:** um resumo no topo que responde "como estou indo?"; cada hábito com barra de progresso e comparação
  com o período anterior visível na linha; hábitos agrupados por situação para mostrar onde agir.
- **Não metas:** mudar o cálculo de `getHabitStatistics`; hábitos não diários (projeto separado, ver abaixo);
  novos períodos ou filtros.
- **Anti-metas:** informação transmitida só por cor (WCAG AA, leitores de tela); números que exigem conta
  para entender (ex.: "▲ 10" sem contexto); tela mais pesada no celular do que a atual.

## Abordagens consideradas

1. **Resumo em uma frase + barras e tendência por linha** — escolhida. Entende-se em segundos, usa dados que já
   existem, cabe no celular.
2. **Grade de consistência (um quadrado por dia)** — revela padrões, mas não cabe em 90 dias ou períodos
   personalizados longos no celular. Descartada para a tela principal.
3. **Agrupar por situação** — escolhida como complemento da 1, no lugar da ordenação "menor taxa primeiro".

Decisão da pessoa: abordagem 1 com a 3 abaixo do resumo.

## Desenho

```
┌──────────────────────────────────────────────┐
│  72% dos hábitos cumpridos nos últimos 30 dias│
│  ▲ antes 63%                                  │
└──────────────────────────────────────────────┘

 PRECISA DE FOCO · abaixo de 50%
 💧 Água     ███░░░░░░░  30%   = antes 30%

 ATENÇÃO · 50% a 79%
 🏃 Correr   █████░░░░░  50%   ▼ antes 65%

 EM DIA · 80% ou mais
 📖 Ler      ████████░░  80%   ▲ antes 70%   🔥 6 dias
```

- **Resumo:** taxa geral do período (`stats.rate`) em destaque, frase com o período ("nos últimos 30 dias" ou
  as datas do período personalizado; neste caso a frase diz "no período escolhido", pois as datas já aparecem na
  linha de cabeçalho acima dela) e a tendência contra `stats.previousRate`. Substitui o rodapé
  "Total no período".
- **Tendência:** seta (▲ subiu, ▼ caiu, = igual, comparando em pontos percentuais arredondados) + "antes X%".
  Sem período anterior com dados: "sem comparação". O texto acessível diz por extenso
  ("subiu de 70% para 80%").
- **Grupos:** "Precisa de foco" (< 50%), "Atenção" (50% a 79%), "Em dia" (≥ 80%), nessa ordem; grupos vazios
  não aparecem; dentro do grupo, menor taxa primeiro. Hábitos sem dados no período vão para um grupo discreto
  no fim, "Sem dados no período". O título escrito do grupo sempre aparece (a cor nunca é o único sinal).
- **Linha:** ícone, nome, barra de progresso com a cor do grupo, porcentagem, tendência e sequência atual
  (quando > 0). A fração "X de Y dias" continua disponível na linha expandida.
- **Linha expandida:** "Últimos dias concluídos" e a fração de dias; "Período anterior" sai de lá (já está na linha).

## Decisões deixadas ao construtor

- Tokens de cor exatos dos grupos, dentro da paleta do app (`success`, `warning`, `destructive` ou equivalentes)
  e com contraste AA nos temas claro e escuro.
- Onde vive a função de agrupamento (sugestão: `frontend/src/lib/habitStatistics.ts`, testada em
  `habitStatistics.test.ts`).

## Relação com hábitos não diários

Projeto separado, feito depois. Este desenho continua válido: a taxa passa a ser "dias cumpridos / dias
previstos", e só o cálculo em `habitStatistics.ts` muda.
