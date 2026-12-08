# Hábitos com várias vezes por dia ("3 vezes por dia")

Data: 2026-12-08 · Tamanho: projeto (formato do registro, linha, histórico, Início, sequência, estatísticas,
seletor) · Depende de: hábitos semanais (`docs/superpowers/specs/2026-12-04-habitos-semanais-design.md`), já no
`main`.

## Intenção

Hoje um hábito recebe no máximo uma marca por dia. "Escovar os dentes 3 vezes por dia" não cabe: ou a pessoa
marca na primeira escovada e o app diz "feito" com 1 de 3, ou espera a terceira e não registra o caminho.

O dono do produto decidiu:

- Um hábito pode pedir **N vezes por dia**. Cada vez é uma marca.
- **O dia só está cumprido com as N marcas.** Com 2 de 3, o hábito não foi feito naquele dia: a bolinha não fica
  verde, a sequência não conta, a Início não dá como feito.
- **As estatísticas dão crédito parcial:** 2 de 3 = 67% de aproveitamento naquele dia.
- **Combina com a meta semanal:** "2 vezes por dia, 3 dias por semana".
- **Marcar é o modelo A:** cada toque soma 1; depois da meta, o próximo toque volta a 0.
- **Guardar repetindo o id no registro do dia** (opção A abaixo).

## Metas, não metas e anti-metas

- **Metas:** escolher "vezes por dia" ao criar e no menu do hábito; ver o progresso do dia ("2 de 3 hoje") na
  linha, nas bolinhas, no histórico e na Início; sequência e "X de Y hoje" só contam dias completos; estatísticas
  contam vezes feitas sobre vezes previstas; funcionar junto com a meta semanal.
- **Não metas:** horário de cada marca; lembretes por marca; botão "−" ou outro jeito de desfazer além do ciclo;
  metas diferentes por dia da semana; mudar a nota do diário (`dailyBody`) e os hábitos de exemplo; histórico de
  mudanças de meta.
- **Anti-metas:** qualquer mudança visível em hábito com 1 vez por dia (diário ou semanal), exceto os rótulos do
  seletor descritos na decisão 7; migração de banco; cor como único sinal do progresso; linha ou histórico que não
  caibam em 375 px.

## O que já existe (verificado no código)

- `Habit` (`frontend/src/lib/types.ts:106`): `id, name, icon, order?, created?, weeklyTarget?` (1–6, ausente =
  diário). Nuvem: cada hábito é uma linha `kind = 'habit'` com o objeto em `data jsonb`; campo opcional novo vai e
  volta sem migração (mesmo argumento do design semanal).
- Registro: `ws.habitLog: Record<"YYYY-MM-DD", habitId[]>` (`types.ts:217`). Sincronizado por mês em linhas
  `kind = 'habitlog'` com `{ days }` (`lib/records.ts:39` grava, `:112` lê com `Object.assign`). O array passa
  intacto, inclusive com ids repetidos.
- `normalizeWorkspace` (`lib/migrate.ts`) só garante `habitLog ??= {}`; a única remoção de repetidos é ao juntar
  hábitos de mesmo nome (`migrate.ts:289`, `new Set(...)`).
- `toggleHabit` (`store.ts:814`): liga/desliga o id no dia; comemora ao ligar hoje (`habitCelebration`).
- Toda a regra de semana mora em `lib/habitWeek.ts` (`weeklyTargetOf`, `weekMarks`, `weeklyStreakOf`,
  `habitStreak`, `dayStateOf`, `dayProgress`, `weekStatus`, `habitCelebration`, `frequencyLabel`). `streakOf` e
  `firstDoneOf` estão em `lib/model.ts:158-173`.
- Pontos que leem "marcado no dia" com `includes`: `streakOf`, `firstDoneOf`, `weekMarks`, `dayStateOf`
  (`habitWeek.ts`), `isOn` em `HabitRow` (`components/Habits.tsx:199`, repassado a `DayDot` e `History`),
  `getHabitStatistics` (`new Set(log[date])`, `lib/habitStatistics.ts`), `toggleHabit` (`store.ts`).
- Seletor de frequência: `FREQUENCIES` (`Habits.tsx:61`), submenu "Frequência" no "⋯" (`Habits.tsx:335`) e no
  formulário de criação (`Habits.tsx:491`); `setHabitFrequency` (`store.ts:828`).
- Início: `HabitsBlock` (`components/Home.tsx:583`), com "X de Y hoje" via `dayProgress` e texto "Meta da semana
  feita" / "1 de 3 nesta semana".

## Abordagens consideradas (escolhida: A)

- **A) Repetir o id no array do dia** (`["h1","h1","h2"]` = h1 duas vezes). Sem migração, sem novo tipo de
  registro; sincronização e backup inalterados. Versões antigas do app tratam qualquer marca como "feito" e, ao
  tocar, removem todas as marcas daquele hábito naquele dia (filtram o id). Não há perda em outros hábitos.
  **Escolhida pelo dono do produto.**
- **B) Mapa `habitCounts[dia][hábito]` dentro da mesma linha do mês.** Mais explícito, mas uma versão antiga que
  grave o mês reescreve a linha só com `days` e apaga as contagens do mês inteiro, em silêncio. Descartada.
- **C) Novo `kind = 'habitcount'` no banco.** Mais limpo, mas exige migração SQL, nova restrição de `kind`, novo
  caminho de sincronização e testes de banco. Custo alto para o mesmo resultado. Descartada.

## Decisões

### 1. Modelo de dados

- `dailyTarget?: number` em `Habit`, inteiro de **2 a 10**. Ausente = 1 vez por dia. Nunca gravamos 1: "1 vez
  por dia" apaga o campo (mesma regra do `weeklyTarget`). Leitura sempre por `dailyTargetOf(habit): number`, que
  devolve 1 para ausente ou qualquer valor fora de 2–10 ou não inteiro.
- Marcas no dia: o número de ocorrências do id em `habitLog[dia]`. Duas funções novas em `habitWeek.ts` (ou num
  `habitDay.ts` ao lado, a critério do builder) passam a ser a única leitura do registro:
  - `marksOn(log, hid, day): number` — ocorrências do id no dia.
  - `doneOn(log, habit, day): boolean` — `marksOn >= dailyTargetOf(habit)`.
- **Marcas acima da meta ficam no registro** (ex.: meta baixou de 3 para 2 com 3 marcas). Contam como dia
  completo e, nas estatísticas, limitadas à meta. Se a meta subir de novo, as marcas voltam a valer. Mudar a meta
  recalcula o passado, como já decidido para a meta semanal.
- **Juntar hábitos de mesmo nome** (`migrate.ts:289`): por dia, cada hábito resultante fica com o **maior** número
  de marcas entre os que foram juntados (equivale ao "ou" de hoje, que deixa feito se qualquer um estava feito).

### 2. Marcar (modelo A)

`toggleHabit(hid, day)`: se `marksOn < dailyTarget`, acrescenta uma ocorrência do id; senão, remove **todas** as
ocorrências. Com meta 1 é exatamente o comportamento de hoje. Vale para qualquer dia que hoje já pode ser marcado
(bolinhas, histórico, Início).

Comemoração ao marcar **hoje** (`habitCelebration`), só para `dailyTarget > 1`:

- marca parcial: "Escovar os dentes: 2 de 3 hoje." (pose `checklist`), sem título de "feito";
- marca que completa o dia: as mensagens atuais (diário: "feito hoje!" + sequência; semanal: progresso/meta da
  semana), contando o dia como uma marca de dia completo;
- toque que zera: sem comemoração.

### 3. O que é "dia feito"

Todo lugar que hoje usa `includes` passa a usar `doneOn`: `streakOf`, `weekMarks` (conta **dias completos** da
semana), `dayStateOf`, `weekStatus`, `isOn` no `HabitRow`/`History`, comemoração. Consequências, todas
desejadas:

- sequência diária: só dias completos; hoje parcial não quebra (igual a hoje sem marca);
- meta semanal: um dia só conta para "X de 3 nesta semana" quando completo;
- "não feito" (vermelho tracejado) em diário: dia passado depois da primeira marca **sem estar completo** — um dia
  passado com 2 de 3 é "não feito".
- **`firstDoneOf` continua com "qualquer marca"** (começo do acompanhamento, não julgamento): quem marcou 1 de 3
  no primeiro dia já começou.

### 4. Bolinhas e histórico

O dia continua com três situações de forma (feito / não feito / sem registro) e ganha o **progresso**:

- **Completo:** como hoje (cheia, verde, ✓ no canto).
- **Parcial** (`0 < marcas < meta`): anel de progresso em volta da bolinha, dividido em `meta` segmentos com
  `marcas` preenchidos, e o canto mostra o número de marcas no lugar do ✓. Num dia passado de hábito diário, soma
  com o contorno "não feito". Desenho fino (espessura, cor do anel) fica com o builder, dentro do tamanho atual
  (`size-8` / `sm:size-9`), sem aumentar a linha.
- **Leitor de tela e `title`:** "8 de dez, 2 de 3" (parcial), "…, feito" (completo), "…, não feito, 2 de 3"
  (passado incompleto). Cor nunca é o único sinal: o número no canto e o texto cobrem.
- Linha do hábito, abaixo do nome, para `dailyTarget > 1`: acrescentar "2 de 3 hoje" (ex.: "🔥 4 dias seguidos ·
  2 de 3 hoje"; semanal: "🔥 2 semanas seguidas · 1 de 3 nesta semana · 2 de 2 hoje"). Some quando hoje está em 0.
- Rodapé do histórico ("X de Y dias neste mês" / "X dias marcados neste mês"): conta só dias completos.

### 5. Início

`dayStateOf` muda só por usar `doneOn`: `done` = dia completo; `weekDone` = semanal com a semana já cumprida por
dias anteriores; `pending` = o resto. "X de Y hoje" (`dayProgress`) conta `done` e `weekDone`, como hoje.
Para `dailyTarget > 1` e estado ≠ `done`, o texto pequeno abaixo do nome mostra "2 de 3 hoje" (somado ao texto
semanal quando houver, ex.: "1 de 3 nesta semana · 2 de 2 hoje"). Tocar segue o modelo A. O ícone só vira ✓
quando o dia completa.

### 6. Estatísticas

A unidade já é "vez prevista"; agora um dia prevê `dailyTarget` vezes.

- **Diário:** por dia elegível, `previstas += meta do dia`, `feitas += min(marcas, meta do dia)` (na linha do
  hábito). Os totais por dia (`days`) e o resumo geral usam o peso em dias (ver abaixo).
- **Semanal com meta do dia D e meta da semana S** (meta da semana já ajustada pela semana de criação, como hoje):
  ordenar os dias da semana (até hoje) por `min(marcas, D)` e somar os **S melhores**; `previstas = S × D`.
  Semana em andamento: `previstas = max(feitas, (S − dias que ainda restam depois de hoje) × D)`.
  Exemplo do dono do produto: 2×/dia, 3 dias/semana; seg 2, qua 1, sex 2, sáb 1 → 2+2+1 = 5 de 6 (83%). Uma
  marca por dia nos 7 dias → 3 de 6 (50%), não 100%.
- Com `D = 1` tudo isso dá exatamente os números de hoje (os testes atuais não mudam).
- Os textos de detalhe usam "Vezes cumpridas: X de Y vezes" quando `D > 1` (hoje "Dias cumpridos" no diário).
- Sequência na linha das estatísticas: `habitStreak`, já com dias completos.
- **Resumo geral, comparação com o período anterior e totais por dia (`days`): cada dia pesa 1** (decisão do dono
  do produto, 2026-12-08). Cada linha contribui com `feitas ÷ D` e `previstas ÷ D` (diário: um dia previsto por
  dia, feito na fração `min(marcas, D) ÷ D`; semanal: `S` dias previstos por semana). Assim um hábito pesa pelos
  **dias** previstos, como em 04/12, e o número de vezes por dia não aumenta o peso. Exemplo: "Ler" 7 de 7 + "Beber
  água 10×/dia" 35 de 70 → (7 + 3,5) ÷ (7 + 7) = 75%. A **linha de cada hábito** continua em vezes ("35 de 70
  vezes", 50%) — a taxa da linha é a mesma nas duas contas. Com `D = 1` nada muda.
- **"Últimos dias concluídos"** no detalhe (`HabitStatistics.tsx:61`, hoje `includes`): lista só dias completos
  (`doneOn`). *Decisão do engenheiro.*
- **`withoutTodayOnlyRows`** (testa `eligible === 1`): passa a ser "só hoje é elegível e nada foi feito ainda", que
  funciona com qualquer meta do dia. *Decisão do engenheiro.*

### 7. Criar e editar

- **Criar:** no formulário, ao lado do "Frequência" atual, um segundo `Select` com rótulo visível "Vezes por dia":
  "1 vez por dia" (padrão), "2 vezes por dia" … "10 vezes por dia".
- **Editar:** no "⋯", um submenu "Vezes por dia" ao lado de "Frequência", com as mesmas opções e a atual marcada.
  Muda na hora. Ação nova `setHabitDailyTarget(id, n)` no `store.ts` (apaga o campo quando 1).
- **Rótulos da frequência semanal** (minha decisão): "3 vezes por semana" vira **"3 dias por semana"**, para não
  confundir com "3 vezes por dia" (ninguém deve ler "2 vezes por dia, 3 vezes por semana" como 6 no total). É a
  única mudança de texto que alcança hábitos de 1 vez por dia; o comportamento não muda.
- **Tour** (`components/companion/tour.ts`): acrescentar que a frequência pode ser várias vezes por dia, sem
  alongar o passo, e trocar "algumas vezes por semana" (`tour.ts:316`) por "alguns dias por semana", para casar com
  o rótulo novo.

### 8. Nomes de hábito únicos

Pedido do dono do produto: **não deixar criar dois hábitos com o mesmo nome.**

- **O que é "mesmo nome":** a mesma comparação que `dedupeHabits` (`migrate.ts:278`) já usa: sem espaços nas
  pontas, minúsculas e espaços repetidos tratados como um só ("Ler", " ler " e "LER" são iguais), **e agora também
  sem acentos** ("Agua" = "Água"; decisão do dono do produto, via `normalize("NFD")` e remoção das marcas
  diacríticas). Essa regra vira uma função única (`habitNameKey`) usada pela junção e pelo bloqueio, para que o app
  nunca bloqueie o que a junção não juntaria, nem o contrário. *Função única: decisão do engenheiro.*
- **Efeito em dados existentes:** como a junção passa a ignorar acentos, um espaço de trabalho que já tenha "Agua"
  e "Água" terá os dois juntados ao abrir (fica o primeiro, marcas pela regra da decisão 1). É o comportamento
  coerente com a regra nova.
- **Criar:** enquanto o nome digitado repete um hábito existente, aparece abaixo do campo "Já existe um hábito
  chamado “Ler”." e criar não faz nada (Enter e botão). O campo recebe `aria-invalid` e `aria-describedby`
  apontando para a mensagem.
- **Renomear** (campo do nome na linha): ao sair do campo ou apertar Enter com um nome repetido, o nome volta ao
  anterior e aparece a mensagem pelo mesmo `celebrate`/toast usado no resto da página ("Já existe um hábito
  chamado “Ler”."). Mudar só maiúsculas do próprio nome é permitido.
- **Duplicados que ainda chegarem** (dois aparelhos criando ao mesmo tempo, backup antigo, versão antiga do app)
  continuam sendo juntados por `dedupeHabits`, com a regra de marcas da decisão 1.

## Compatibilidade e riscos

- **Versões antigas** (PWA em cache, celular sem atualizar): veem um dia parcial como feito; tocar nele zera as
  marcas daquele hábito no dia; o seletor novo não aparece e o campo `dailyTarget` é preservado ao renomear
  (objeto editado no lugar). Aceito pelo dono do produto.
- **Dois aparelhos ao mesmo tempo:** o mês do registro é último-a-gravar-vence, como hoje; duas marcas simultâneas
  em aparelhos diferentes podem virar uma.
- **Regressão em hábitos de 1 vez por dia:** todo caminho com `dailyTargetOf(h) === 1` deve produzir exatamente o
  que produz hoje; os testes atuais são a rede.
- **Código que trate o array como conjunto:** qualquer `new Set(log[dia])` ou `includes` que sobrar conta errado;
  o plano deve terminar sem nenhuma leitura de `habitLog` fora de `marksOn`/`doneOn` (exceto sincronização,
  backup e `normalizeWorkspace`, que passam o array adiante).

## Decisões do dono do produto (2026-12-08)

1. Meta diária: o dia só está cumprido com todas as marcas; 2 de 3 = não feito.
2. Estatísticas com crédito parcial (2 de 3 = 67% no dia).
3. Combina com a meta semanal; na semana contam os S melhores dias, cada um limitado a D.
4. Máximo de 10 vezes por dia.
5. Marcar pelo modelo A (toque soma 1; depois da meta, volta a 0).
6. Guardar repetindo o id no registro do dia (abordagem A).
7. Resumo geral: cada dia pesa 1; dia parcial vale a fração (opção B). Pesar pelas vezes foi descartado: um hábito
   com muitas vezes por dia dominaria o número geral.
8. Não permitir criar (nem renomear para) um hábito com o nome de outro já existente. A comparação ignora
   maiúsculas, espaços extras e acentos.

## Fica com o builder

Nome e lugar do arquivo das funções novas; desenho exato do anel de progresso; ordem de execução das tarefas;
testes (unidade para `marksOn`/`doneOn`, ciclo do toque, estatísticas com e sem semana, junção de duplicados;
componente para bolinha parcial e Início).
