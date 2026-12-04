# Hábitos com meta semanal ("X vezes por semana")

Data: 2026-12-04 · Tamanho: médio (um campo novo, lógica de semana em quatro telas) · Depende de: redesenho das
estatísticas (`docs/superpowers/specs/2026-12-04-estatisticas-habitos-design.md`), que entra antes.

## Intenção

Hoje todo hábito é diário: a linha conta "dias seguidos", pinta de vermelho todo dia passado sem marca, a Início
cobra todos os hábitos todo dia e as estatísticas dividem dias feitos por dias possíveis. Para "Correr 3× por
semana", tudo isso mente: quem corre seg, qua e sex vê quatro dias vermelhos, sequência zerada e 43% nas
estatísticas, mesmo cumprindo o que quis.

O dono do produto decidiu: hábitos não diários são **"X vezes por semana", em qualquer dia**. Hábitos diários
continuam exatamente como estão, com o mesmo texto e o mesmo comportamento.

## Metas, não metas e anti-metas

- **Metas:** escolher a frequência ao criar e no menu do hábito; a linha mostra o progresso da semana sem dias
  vermelhos; sequência em semanas; a Início e as estatísticas tratam a meta semanal de forma justa e coerente com
  os hábitos diários.
- **Não metas:** dias fixos da semana (ex.: "seg, qua, sex"); metas mensais ou por período arbitrário; mais de uma
  vez por dia (ex.: "8 copos de água"); histórico de mudanças de frequência; lembretes por hábito; escolher em que
  dia a semana começa; mudar a nota do diário (`dailyBody` em `lib/notes.ts`) e os hábitos de exemplo do modelo.
- **Anti-metas:** qualquer mudança visível em hábito diário; migração de banco ou de espaço de trabalho; cor como
  único sinal (o progresso semanal sempre tem texto); tela mais pesada no celular.

## O que já existe (verificado no código)

- `Habit` (`frontend/src/lib/types.ts`): `id, name, icon, order?, created?`. O log é
  `ws.habitLog: Record<"YYYY-MM-DD", habitId[]>` — no máximo uma marca por hábito por dia.
- Nuvem: cada hábito é uma linha `kind = 'habit'` com o objeto inteiro em `data jsonb`
  (`backend/supabase/migrations/001_init.sql`); `toEntities` grava `{ ...h, order }` e `applyRecords` lê
  `r.data as Habit` (`lib/records.ts`). Um campo opcional novo vai e volta **sem migração**.
- `normalizeWorkspace` (`lib/migrate.ts`) só garante `habits ??= []`, `habitLog ??= {}` e junta duplicados; não
  preenche campos de hábito. Backup (`lib/backup.ts`) passa por ele. Logo, espaço antigo = hábitos sem o campo =
  diários, sem passo de migração.
- Semana no app: segunda a domingo. `weekOf(day, weekStart = 1)` em `lib/events.ts` (usado pelo Calendário) e o
  histórico do hábito (`History` em `Habits.tsx`, grade "seg … dom") já começam na segunda. Não há configuração.
- Pontos que supõem hábito diário: `streakOf` / `firstDoneOf` (`lib/model.ts`); `toggleHabit` e a comemoração
  (`store.ts`); `HabitRow`, `DayDot`, `HabitLegend`, `History` e o cabeçalho "Hoje: X de Y feitos"
  (`components/Habits.tsx`); `HabitsBlock` "X de Y hoje" (`components/Home.tsx`); `getHabitStatistics`
  (`lib/habitStatistics.ts`) e `HabitStatistics.tsx`; textos do tour (`components/companion/tour.ts`).

## Decisões

Cada item: proposta, motivo, custo.

### 1. Modelo de dados

**Proposta:** `weeklyTarget?: number` em `Habit`, inteiro de 1 a 6. Ausente = diário. Nunca gravamos 7: "Todos os
dias" apaga o campo. Toda leitura passa por um único `weeklyTargetOf(habit): number | null`, que devolve `null`
(diário) para qualquer valor fora de 1–6 ou não inteiro.

- **Motivo:** um diário é o caso "7" e já tem comportamento próprio (dias vermelhos, "dias seguidos"); manter uma
  só representação evita dois jeitos de dizer "diário". Validar na leitura, e não em `normalizeWorkspace`, cobre
  também o que chega pela sincronização, que não passa pela migração.
- **Compatibilidade:** versões antigas do app (PWA em cache, Capacitor sem atualizar) ignoram o campo e mostram o
  hábito como diário; ao renomear, o objeto é editado no lugar e o campo é preservado. Nada se perde.
- **Custo:** mudar a frequência recalcula o passado (sequência e estatísticas usam a meta atual). Ver perguntas.

### 2. O que é "semana"

**Proposta:** segunda a domingo, sempre, pela mesma conta do Calendário (`weekOf(day)[0]`).

- **Motivo:** é o padrão no Brasil, é o que o Calendário e o histórico já mostram.
- **Custo:** quem pensa em "semana" de domingo a sábado não tem opção (não meta).

### 3. Sequência

**Proposta:** semanas seguidas com a meta cumprida, contadas para trás a partir da semana atual. A semana atual
soma 1 se já cumpriu a meta; se ainda não cumpriu, **não quebra** a sequência (ainda há tempo), só não soma —
igual ao diário, em que "hoje ainda não marcado" não zera. Marcas além da meta não contam a mais. Texto:
"🔥 2 semanas seguidas" (diário continua "dias seguidos").

- **Motivo:** é a unidade da meta; contar dias seguidos num hábito 3×/semana premiaria o que a pessoa não pediu.
- **Custo:** a semana em que o hábito foi criado é tratada como qualquer outra; se a pessoa criou no sábado com
  meta 3, essa semana não entra na sequência. Como ela é o começo, isso só faz a sequência começar uma semana
  depois. Aceito para manter a regra simples.

### 4. "Não feito" nos dias e no histórico

**Proposta:** num hábito semanal, **nenhum dia é "não feito"**. As 7 bolinhas continuam (últimos 7 dias, hoje à
direita, mesmos toques para marcar/desmarcar), mas dia sem marca fica cinza ("sem registro"). O julgamento passa
para a semana:

- na linha, abaixo do nome: "🔥 2 semanas seguidas · 1 de 3 nesta semana" (com "· meta cumprida" quando atinge);
- no histórico do mês, uma 8.ª coluna "meta" ao fim de cada linha (cada linha da grade já é uma semana seg–dom),
  com "2/3" e forma por situação: cumprida (cheia, verde), não cumprida (contorno tracejado vermelho, como o dia
  "não feito"), em andamento (cinza). Texto para leitor de tela: "Semana de 23/11: 2 de 3, meta não cumprida".
  Semanas até a da primeira marca, sem a meta cumprida, ficam sem julgamento (como os dias antes da primeira
  marca no diário);
- o rodapé do histórico troca "X de Y dias neste mês" por "X dias marcados neste mês";
- a legenda "Feito · Não feito · Sem registro" só mostra "Não feito" se houver pelo menos um hábito diário.

- **Motivo:** nenhum dia isolado foi falhado; vermelho em dia é exatamente o que torna o modelo atual injusto.
  Manter as bolinhas como "últimos 7 dias" deixa a lista coerente entre diários e semanais.
- **Alternativa descartada:** mostrar a semana atual (seg–dom) nas bolinhas dos semanais. Casa com a meta, mas a
  lista passaria a ter duas leituras de bolinhas lado a lado.
- **Custo:** coluna extra no histórico (8 × 32 px + espaços cabe em 375 px).

### 5. Início ("X de Y hoje")

**Proposta:** três situações por hábito no dia D, numa função só (`dayStateOf`), usada também pelo cabeçalho da
página de Hábitos:

| Situação | Quando | Aparência | Conta em X? |
|---|---|---|---|
| `done` | marcado em D | como hoje (feito) | sim |
| `weekDone` | semanal, não marcado em D, mas a semana de D já tem marcas ≥ meta | ✓ discreto + "Meta da semana feita"; tocar marca mais uma vez | sim |
| `pending` | o resto | como hoje (a fazer); semanal mostra "1 de 3 nesta semana" | não |

Y continua sendo o número de hábitos. Nenhum hábito some nem muda de lugar.

- **Motivo:** "X de Y hoje" quer dizer "o que falta hoje". Um semanal já cumprido não falta; contá-lo como feito
  deixa a pessoa fechar o dia. Mantê-lo visível evita linhas que aparecem e somem, e deixa marcar um extra.
- **Custo:** um semanal ainda não cumprido aparece pendente todo dia, inclusive nos dias em que a pessoa planeja
  folgar. Alternativas mais "espertas" (cobrar só quando os dias restantes = marcas faltando) são difíceis de
  explicar. Esconder os já cumpridos é a alternativa; ver perguntas.

### 6. Estatísticas

A unidade deixa de ser "dia" e passa a ser **"vez prevista"**: num diário, cada dia é uma vez prevista (cálculo
atual, intocado); num semanal, cada semana prevê `meta` vezes.

**Por semana:** `feitas = min(marcas, meta da semana)`, `previstas = meta da semana`, em que:

- **meta da semana** = `min(meta, dias da semana a partir do início do hábito)` — a semana de criação cobra só o
  que cabe nela (criado no sábado com meta 3 → 2). "Início" é o mesmo de hoje: `created` ou a primeira marca,
  o que vier antes.
- **semana em andamento** (domingo depois de hoje): `previstas = max(feitas, meta da semana − dias que ainda
  restam depois de hoje)`. Só conta como falta o que já não dá mais para recuperar; o que foi feito sempre conta.
  No domingo, a semana conta inteira (como o diário, que conta hoje). Para um diário (meta 7) essa conta dá
  exatamente os dias até hoje — sinal de que a regra é a mesma ideia.

**A que período a semana pertence:** cada semana pertence ao período que contém a sua **quinta-feira** (regra da
ISO 8601: onde está a maior parte dela); para a semana em andamento com quinta ainda no futuro, vale hoje. A semana
é avaliada inteira, inclusive marcas fora das datas do período.

- **Motivo:** a meta é da semana; cortar a semana nas bordas exigiria "1,3 vezes previstas" e puniria quem fez as
  3 corridas nos dias que ficaram fora do recorte. Com a quinta-feira, nenhuma semana conta em dois períodos, então
  a comparação com o período anterior não conta nada duas vezes.
- **Custo:** em "7 dias" um semanal tem uma ou duas semanas; no começo da semana pode ficar "Sem dados no período"
  (nada a julgar ainda). Período personalizado usa semanas inteiras, então a fração "X de Y" não bate com as datas
  exatas. Aceitável e explicável ("contamos semanas inteiras").

**Taxa e grupos:** `taxa = Σ feitas / Σ previstas`, igual ao diário. Os grupos do redesenho (< 50% "Precisa de
foco", 50–79% "Atenção", ≥ 80% "Em dia") e a tendência continuam significando "quanto do previsto você fez".

**Resumo geral:** soma de vezes feitas sobre vezes previstas de todos os hábitos, como hoje (o teste "pondera a
consistência pelo número de oportunidades" já fixa isso). Um diário pesa 7 vezes por semana; um 3×/semana pesa 3.
Ver perguntas.

**Linha:** sequência em semanas ("🔥 2 semanas"); detalhes "Vezes cumpridas: 4 de 6 vezes" em vez de "Dias
cumpridos". `days` (por dia) continua só com diários; os totais passam a vir da soma das linhas.

### 7. Criar e editar

**Proposta:**

- **Criar:** no formulário "Nome do novo hábito", um campo "Frequência" (shadcn `Select`, com rótulo visível) com
  "Todos os dias" (padrão), "1 vez por semana", "2 vezes por semana" … "6 vezes por semana".
- **Editar:** no menu "⋯" do hábito, depois de "Trocar ícone", um submenu "Frequência" (`DropdownMenuSub` +
  `DropdownMenuRadioGroup`) com as mesmas sete opções; a atual vem marcada (`aria-checked`). Muda na hora, sem
  confirmação.
- **Comemoração ao marcar hoje:** diário igual a hoje. Semanal: "Correr: feito hoje!" + "1 de 3 nesta semana."; ao
  atingir a meta, "Correr: meta da semana cumprida!" + "2 semanas seguidas. Continue assim!" (ou "Primeira semana
  da sequência."); marca extra: "A meta da semana já estava cumprida."
- **Tour:** "o que quer fazer todo dia" → "o que quer fazer todo dia ou algumas vezes por semana"; "A sequência
  conta os dias seguidos" → "A sequência conta os dias (ou as semanas) seguidos".

- **Motivo:** um seletor com sete opções escritas por extenso é o mínimo que se lê sem explicação, funciona com
  teclado e leitor de tela e não ocupa espaço quando não interessa. Um "chip" por número não cabe no celular.
- **Custo:** o submenu no celular abre por toque e pode virar para o lado; aceitável para algo raro.

## Riscos

- **Regressão nos diários:** todo caminho decide por `weeklyTargetOf(h) === null` e chama o código atual; os testes
  atuais de diário não mudam.
- **Edição em dois aparelhos:** o hábito inteiro é último-a-gravar-vence (já é assim para nome e ícone); mudar a
  frequência num aparelho e renomear no outro ao mesmo tempo perde uma das mudanças.
- **Fuso e horário de verão:** a semana é calculada sobre chaves "YYYY-MM-DD" com `addDays`/`parseD` locais, como o
  resto do app.

## Perguntas abertas (para o dono do produto), mais importante primeiro

1. **Na Início, um semanal com a meta da semana cumprida continua aparecendo?** Recomendo: sim, como "Meta da
   semana feita", contando como feito em "X de Y hoje". Alternativa: esconder até a semana seguinte.
2. **Mudar a frequência reescreve o passado?** Recomendo: sim — sequência e estatísticas usam a meta atual, sem
   guardar histórico de metas. Guardar o histórico (`frequencyHistory`) é mais justo, mas multiplica a lógica.
3. **No resumo geral das estatísticas, cada hábito pesa igual ou pesa pelo número de vezes previstas?** Recomendo:
   pelas vezes previstas (é o cálculo atual e o que os grupos do redesenho já supõem). Peso igual faria um 1×/semana
   valer tanto quanto um diário.
4. **Permitir "7 vezes por semana" como algo diferente de diário** (sem dias vermelhos, sequência em semanas)?
   Recomendo: não — 1 a 6; "Todos os dias" é o 7.
