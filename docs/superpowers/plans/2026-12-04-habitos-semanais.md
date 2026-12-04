# Hábitos com meta semanal — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir hábitos "X vezes por semana" (1 a 6, em qualquer dia), com sequência em semanas, sem dias vermelhos, contados de forma justa na Início e nas estatísticas, sem mudar nada nos hábitos diários.

**Architecture:** Um campo opcional `weeklyTarget` em `Habit` (ausente = diário; sem migração, o hábito já vai inteiro num `jsonb`). Toda a lógica de semana vive em funções puras num arquivo novo, `frontend/src/lib/habitWeek.ts`, testadas sem React; cada tela decide por `weeklyTargetOf(h) === null` e, nesse caso, continua chamando o código atual. As estatísticas ganham uma conta por semana (unidade "vez prevista") ao lado da conta por dia, e os totais passam a ser a soma das linhas.

**Tech Stack:** React 19 + TypeScript, Tailwind, shadcn/ui (`Select`, `DropdownMenuSub`, `DropdownMenuRadioGroup`), lucide-react, Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-04-habitos-semanais-design.md`

## Global Constraints

- **Pré-requisito:** o plano `docs/superpowers/plans/2026-12-04-estatisticas-habitos.md` já está implementado nesta base. Confira antes da Task 1: `grep -n "export function groupHabitRows\|export function habitStatus\|export function habitTrend" frontend/src/lib/habitStatistics.ts` mostra as três e `grep -n "function HabitTrendLabel" frontend/src/components/HabitStatistics.tsx` mostra uma. Se não, pare.
- Hábito diário não muda em nada: mesmo texto, mesmas cores, mesmos números. **Nenhum teste existente de diário é editado** (exceto onde a Task indicar explicitamente).
- `weeklyTarget` é inteiro de 1 a 6; "Todos os dias" **apaga** o campo (`delete h.weeklyTarget`), nunca grava 7. Toda leitura passa por `weeklyTargetOf`.
- Semana = segunda a domingo, via `weekOf(day)[0]` de `lib/events.ts`. Nada de `getDay()` espalhado.
- Sem migração de banco e sem mudança em `normalizeWorkspace`.
- Todo texto da interface em português do Brasil; progresso semanal sempre com texto (a cor nunca é o único sinal).
- Testes de componente não dependem do dia da semana real: datas relativas a `weekStartOf(today())`.
- Antes de cada commit, da raiz: `npm run lint && npm run typecheck && npm test`.
- A base também tem `withoutTodayOnlyRows(rows, end, today)` em `habitStatistics.ts` (usado em `HabitStatistics.tsx` antes de `groupHabitRows`): linha com `eligible === 1 && completed === 0` num período que termina hoje vai para "Sem dados no período". Não mude essa função; ela vale igual para semanais (a unidade passa a ser "vez prevista").

## Review Focus

1. **Regressão nos diários**: hábito sem `weeklyTarget` passa pelos mesmos caminhos de antes (`streakOf`, `missed`, cálculo por dia). Os testes de `model.test.ts`, `habitStatistics.test.ts` e `Habits.test.tsx` anteriores passam sem edição.
2. **Valor inválido vindo da nuvem ou de backup** (`0`, `7`, `2.5`, `"3"`, `null`): tratado como diário. Teste na Task 1.
3. **Semana em andamento** não cobra o que ainda dá para fazer; no domingo conta inteira. Testes nas Tasks 2 e 6.
4. **Semana na borda do período** pertence ao período da sua quinta-feira: nunca conta no atual e no anterior ao mesmo tempo. Teste na Task 6.
5. **Virada domingo → segunda**: a marca de domingo não ajuda a semana seguinte. Teste na Task 2.
6. **Radix no jsdom** (`Select`, submenu): os testes usam teclado e os stubs indicados; não "conserte" o componente para o teste.

---

### Task 1: Campo `weeklyTarget` e funções de semana

**Files:**
- Modify: `frontend/src/lib/types.ts` (`Habit`)
- Create: `frontend/src/lib/habitWeek.ts`
- Test: `frontend/src/lib/habitWeek.test.ts` (novo), `frontend/src/lib/records.test.ts`, `frontend/src/lib/migrate.test.ts`

**Interfaces:**
- Consumes: `weekOf` (`lib/events.ts`), `addDays`, `today` (`lib/util.ts`).
- Produces:
  - Em `Habit`: `/** Times per week (1–6), any day. Absent = daily. */ weeklyTarget?: number;`
  - `export const MAX_WEEKLY_TARGET = 6;`
  - `export type HabitLog = Workspace["habitLog"];`
  - `export function weeklyTargetOf(habit: Pick<Habit, "weeklyTarget">): number | null` — inteiro 1..6, senão `null`.
  - `export function frequencyLabel(target: number | null): string` — `null` → "Todos os dias"; `1` → "1 vez por semana"; `n` → "`n` vezes por semana".
  - `export function weekStartOf(day: string): string` — a segunda-feira da semana de `day`.
  - `export function weekMarks(log: HabitLog, hid: string, day: string, until?: string): number` — dias marcados na semana (seg–dom) de `day`, só os `<= until` quando informado.

- [ ] **Step 1: Escrever os testes que falham** em `habitWeek.test.ts`, `describe("frequência e semana", …)`:

```ts
it("aceita só metas inteiras de 1 a 6; o resto é diário", () => {
  expect(weeklyTargetOf({})).toBeNull();
  expect(weeklyTargetOf({ weeklyTarget: 3 })).toBe(3);
  expect(weeklyTargetOf({ weeklyTarget: 1 })).toBe(1);
  expect(weeklyTargetOf({ weeklyTarget: 6 })).toBe(6);
  for (const bad of [0, 7, 2.5, -1, NaN, "3", null]) expect(weeklyTargetOf({ weeklyTarget: bad as never })).toBeNull();
});

it("escreve a frequência por extenso", () => {
  expect(frequencyLabel(null)).toBe("Todos os dias");
  expect(frequencyLabel(1)).toBe("1 vez por semana");
  expect(frequencyLabel(3)).toBe("3 vezes por semana");
});

it("a semana começa na segunda e termina no domingo", () => {
  expect(weekStartOf("2026-12-03")).toBe("2026-11-30"); // quinta
  expect(weekStartOf("2026-11-30")).toBe("2026-11-30"); // segunda
  expect(weekStartOf("2026-12-06")).toBe("2026-11-30"); // domingo
  expect(weekStartOf("2026-12-07")).toBe("2026-12-07");
});

it("conta as marcas da semana, sem misturar com a semana vizinha", () => {
  const log = { "2026-11-29": ["c"], "2026-11-30": ["c"], "2026-12-02": ["c", "x"], "2026-12-04": ["c"], "2026-12-07": ["c"] };
  expect(weekMarks(log, "c", "2026-12-01")).toBe(3);
  expect(weekMarks(log, "c", "2026-12-01", "2026-12-02")).toBe(2);
  expect(weekMarks(log, "x", "2026-12-06")).toBe(1);
  expect(weekMarks(log, "c", "2026-11-29")).toBe(1);
});
```

  Em `records.test.ts`, dentro de `"registros na nuvem"`: `it("leva e traz a meta semanal do hábito", …)` — `ws.habits[0].weeklyTarget = 3`, `fromRecords(rowsOf(ws), ws.settings)`, espera `back.habits.find((h) => h.id === ws.habits[0].id)?.weeklyTarget` igual a `3` e que os outros hábitos não tenham a chave (`"weeklyTarget" in h === false`).

  Em `migrate.test.ts`: `it("mantém a meta semanal dos hábitos ao normalizar", …)` — `normalizeWorkspace` de um `template()` com `weeklyTarget: 2` no primeiro hábito mantém `2`, e rodar de novo dá o mesmo resultado (`toEqual`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/lib/habitWeek.test.ts src/lib/records.test.ts src/lib/migrate.test.ts`
Expected: FAIL em `habitWeek.test.ts` (módulo `./habitWeek` não existe) e erro de tipo/asserção no teste de `records` (`weeklyTarget` não existe em `Habit`). Os de `migrate` podem já passar (o campo é preservado): tudo bem, ficam como proteção.

- [ ] **Step 3: Implementar** o campo em `types.ts` e as funções em `habitWeek.ts`. `weeklyTargetOf` usa `Number.isInteger(v) && v >= 1 && v <= MAX_WEEKLY_TARGET`. `weekStartOf(day)` é `weekOf(day)[0]`. `weekMarks` percorre os 7 dias com `addDays`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/lib/habitWeek.test.ts src/lib/records.test.ts src/lib/migrate.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/types.ts frontend/src/lib/habitWeek.ts frontend/src/lib/habitWeek.test.ts frontend/src/lib/records.test.ts frontend/src/lib/migrate.test.ts
git commit -m "feat: meta semanal opcional nos hábitos"
```

### Task 2: Sequência semanal, situação do dia e comemoração

**Files:**
- Modify: `frontend/src/lib/habitWeek.ts`, `frontend/src/store.ts` (`toggleHabit`, nova `setHabitFrequency`)
- Test: `frontend/src/lib/habitWeek.test.ts`

**Interfaces:**
- Consumes: Task 1; `streakOf` (`lib/model.ts`).
- Produces (em `habitWeek.ts`):
  - `export function weeklyStreakOf(log: HabitLog, hid: string, target: number, onDay = today()): number` — semanas seguidas com `weekMarks(…, until) >= target`; a semana de `onDay` (contando só dias `<= onDay`) soma 1 se cumprida e, se não, é pulada sem quebrar.
  - `export function habitStreak(habit: Habit, log: HabitLog, onDay = today()): number` — diário → `streakOf(log, habit.id, onDay)`; semanal → `weeklyStreakOf`.
  - `export function streakPhrase(n: number, weekly: boolean): string` — "dia seguido" / "dias seguidos" / "semana seguida" / "semanas seguidas".
  - `export function streakNoun(n: number, weekly: boolean): string` — "dia" / "dias" / "semana" / "semanas".
  - `export type HabitDayState = "done" | "weekDone" | "pending";`
  - `export function dayStateOf(habit: Habit, log: HabitLog, day: string): HabitDayState` — marcado em `day` → `done`; semanal com marcas na semana de `day`, **sem contar `day`**, `>= meta` → `weekDone`; senão `pending`.
  - `export function dayProgress(habits: readonly Habit[], log: HabitLog, day: string): { done: number; total: number }` — `done` conta `done` + `weekDone`; `total = habits.length`.
  - `export type WeekStatus = "met" | "missed" | "open";`
  - `export function weekStatus(log: HabitLog, hid: string, target: number, monday: string, today: string, first: string | null): WeekStatus | null` — futura → `null`; `weekMarks(…, monday, today) >= target` → `met`; semana que contém hoje → `open`; senão `missed` só se `first` existe e `monday > weekStartOf(first)`; resto → `null`.
  - `export function habitCelebration(habit: Habit, log: HabitLog, day: string): { title: string; text: string; pose: "comemora" | "checklist" }` — chamado com o log **já** com a marca. Diário: exatamente o texto atual de `toggleHabit`. Semanal, com `n = weekMarks(log, id, day, day)`: `n < meta` → "feito hoje!" + "`n` de `meta` nesta semana." (`checklist`); `n === meta` → "meta da semana cumprida!" + sequência (`comemora` se > 1, senão "Primeira semana da sequência." e `checklist`); `n > meta` → "feito hoje!" + "A meta da semana já estava cumprida." (`comemora`).
- Produces (em `store.ts`): `export function setHabitFrequency(id: string, target: number | null): void` — `mut`; `null` apaga o campo.

- [ ] **Step 1: Escrever os testes que falham**, `describe("sequência semanal e situação do dia", …)`. Datas: 2026-11-30 é segunda.

```ts
const met = (monday: string) => ({ [monday]: ["c"], [addDays(monday, 2)]: ["c"], [addDays(monday, 4)]: ["c"] });
const weekly = (weeklyTarget: number): Habit => ({ id: "c", name: "Correr", icon: "", weeklyTarget });
const daily: Habit = { id: "l", name: "Ler", icon: "" };

it("conta semanas seguidas; a semana atual incompleta não quebra a sequência", () => {
  const log = { ...met("2026-11-16"), ...met("2026-11-23"), "2026-12-01": ["c"] };
  expect(weeklyStreakOf(log, "c", 3, "2026-12-02")).toBe(2);
  expect(weeklyStreakOf({ ...log, "2026-11-30": ["c"], "2026-12-02": ["c"] }, "c", 3, "2026-12-02")).toBe(3);
  // marca depois de onDay não conta
  expect(weeklyStreakOf({ ...log, "2026-11-30": ["c"], "2026-12-03": ["c"] }, "c", 3, "2026-12-02")).toBe(2);
});

it("zera quando a semana passada não bateu a meta", () => {
  const log = { "2026-11-23": ["c"], "2026-11-25": ["c"], "2026-12-01": ["c"] };
  expect(weeklyStreakOf(log, "c", 3, "2026-12-02")).toBe(0);
  expect(weeklyStreakOf({ ...log, "2026-11-30": ["c"], "2026-12-02": ["c"] }, "c", 3, "2026-12-02")).toBe(1);
});

it("situação do dia: feito, meta da semana feita ou pendente", () => {
  const log = { "2026-11-29": ["c"], "2026-11-30": ["c"], "2026-12-01": ["c"] };
  expect(dayStateOf(weekly(2), log, "2026-12-01")).toBe("done");
  expect(dayStateOf(weekly(2), log, "2026-12-02")).toBe("weekDone");
  expect(dayStateOf(weekly(3), log, "2026-12-02")).toBe("pending");
  expect(dayStateOf(weekly(1), { "2026-11-29": ["c"] }, "2026-11-30")).toBe("pending"); // domingo não vale para a semana seguinte
  expect(dayStateOf(daily, log, "2026-12-02")).toBe("pending");
  expect(dayProgress([daily, weekly(2)], log, "2026-12-02")).toEqual({ done: 1, total: 2 });
});

it("situação da semana no histórico", () => {
  const log = { "2026-11-10": ["c"], ...met("2026-11-16"), "2026-11-24": ["c"], "2026-12-01": ["c"] };
  const status = (monday: string) => weekStatus(log, "c", 3, monday, "2026-12-02", "2026-11-10");
  expect(status("2026-11-02")).toBeNull(); // antes da primeira marca
  expect(status("2026-11-09")).toBeNull(); // semana da primeira marca, sem meta: sem julgamento
  expect(status("2026-11-16")).toBe("met");
  expect(status("2026-11-23")).toBe("missed");
  expect(status("2026-11-30")).toBe("open");
  expect(status("2026-12-07")).toBeNull();
});

it("comemora o diário como antes e o semanal pela meta da semana", () => {
  expect(habitCelebration(daily, { "2026-12-01": ["l"], "2026-12-02": ["l"] }, "2026-12-02")).toEqual({
    title: "Ler: feito hoje!", text: "2 dias seguidos. Continue assim!", pose: "comemora",
  });
  expect(habitCelebration(weekly(3), { "2026-11-30": ["c"], "2026-12-01": ["c"] }, "2026-12-01")).toEqual({
    title: "Correr: feito hoje!", text: "2 de 3 nesta semana.", pose: "checklist",
  });
  const week = { "2026-11-30": ["c"], "2026-12-01": ["c"], "2026-12-02": ["c"] };
  expect(habitCelebration(weekly(3), week, "2026-12-02")).toEqual({
    title: "Correr: meta da semana cumprida!", text: "Primeira semana da sequência.", pose: "checklist",
  });
  expect(habitCelebration(weekly(3), { ...met("2026-11-23"), ...week }, "2026-12-02")).toEqual({
    title: "Correr: meta da semana cumprida!", text: "2 semanas seguidas. Continue assim!", pose: "comemora",
  });
  expect(habitCelebration(weekly(2), week, "2026-12-02")).toEqual({
    title: "Correr: feito hoje!", text: "A meta da semana já estava cumprida.", pose: "comemora",
  });
});

it("frases da sequência no singular e no plural", () => {
  expect([streakPhrase(1, false), streakPhrase(2, false), streakPhrase(1, true), streakPhrase(4, true)]).toEqual([
    "dia seguido", "dias seguidos", "semana seguida", "semanas seguidas",
  ]);
  expect([streakNoun(1, true), streakNoun(3, true), streakNoun(3, false)]).toEqual(["semana", "semanas", "dias"]);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/lib/habitWeek.test.ts`
Expected: FAIL, as funções novas não são exportadas.

- [ ] **Step 3: Implementar** em `habitWeek.ts`. Depois, em `store.ts`:
  - `toggleHabit`: troque o bloco de `celebrate` por `const c = habitCelebration(h, ws().habitLog, day); celebrate(c.title, c.text, c.pose);` (mesma condição `!wasOn && h && day === today()`). Para diários, o texto sai idêntico ao atual (o teste acima garante).
  - `setHabitFrequency(id, target)`: `mut((w) => { const h = w.habits.find((x) => x.id === id); if (!h) return; if (target === null) delete h.weeklyTarget; else h.weeklyTarget = target; })`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/lib/habitWeek.test.ts src/lib/model.test.ts`
Expected: PASS (inclusive "sequência de hábitos" de `model.test.ts`, sem edição).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/habitWeek.ts frontend/src/lib/habitWeek.test.ts frontend/src/store.ts
git commit -m "feat: sequência em semanas e situação do dia para hábitos semanais"
```

### Task 3: Página de Hábitos — criar, mudar frequência e linha semanal

**Files:**
- Modify: `frontend/src/components/Habits.tsx` (`Habits`, `NewHabit`, `HabitRow`, `HabitLegend`)
- Test: `frontend/src/components/Habits.test.tsx`

**Interfaces:**
- Consumes: `weeklyTargetOf`, `frequencyLabel`, `weekMarks`, `habitStreak`, `streakPhrase`, `dayProgress`, `MAX_WEEKLY_TARGET` (Tasks 1–2); `setHabitFrequency` (Task 2); `Select*` de `@/components/ui/select`; `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`; ícone `Repeat` do lucide.
- Produces:
  - `NewHabit` ganha `target: number | null` e `onTargetChange: (target: number | null) => void`; `Habits.add(name: string, target: number | null)`.
  - `HabitLegend({ missed }: { missed: boolean })`.
  - Valores do `Select` e do `RadioGroup`: `"daily"`, `"1"` … `"6"`; rótulos de `frequencyLabel`.

- [ ] **Step 1: Escrever os testes que falham** em `Habits.test.tsx`. No topo do arquivo, num `beforeEach`, stubs para Radix no jsdom: `Element.prototype.hasPointerCapture ??= () => false`, `Element.prototype.releasePointerCapture ??= () => {}`, `Element.prototype.scrollIntoView ??= () => {}`.
  - `it("cria um hábito semanal escolhendo a frequência", …)`: clique "Novo hábito", preencha o nome "Correr" (setter nativo de `value` + evento `input`, como nos testes existentes), foque o gatilho com `id="new-habit-frequency"` e dispare `keydown` `Enter`, clique o `[role="option"]` com texto "3 vezes por semana", clique "Criar hábito". Espere `useStore.getState().ws.habits[0]` com `{ name: "Correr", weeklyTarget: 3 }`, e o rótulo `label[for="new-habit-frequency"]` com texto "Frequência".
  - `it("cria hábito diário sem o campo de meta", …)`: mesmo fluxo sem mexer na frequência; o gatilho mostra "Todos os dias" e `"weeklyTarget" in habits[0]` é `false`.
  - `it("mostra a meta da semana na linha e não marca dias como não feitos", …)`: com `T = today()`, `mon = weekStartOf(T)`, `prev = addDays(mon, -7)`, hábito `{ id: "run", name: "Correr", weeklyTarget: 3, created: addDays(T, -30) }` e log `{ [prev]: ["run"], [addDays(prev, 1)]: ["run"], [addDays(prev, 2)]: ["run"], [T]: ["run"] }`. Verifique na linha (`[data-del="habit:run"]`): texto contém `"1 semana seguida"` e `"1 de 3 nesta semana"`; nenhum botão com `aria-label` terminando em `", não feito"`; a legenda (`[aria-label="Legenda"]`) não contém "Não feito" (só há hábito semanal). Depois, `act(() => setHabitFrequency("run", null))`: a linha passa a conter "1 dia seguido" e não contém "nesta semana" e a legenda volta a ter "Não feito".
  - `it("conta o semanal já cumprido como feito no cabeçalho", …)`: hábitos "Ler" (diário, sem marca) e "Correr" (`weeklyTarget: 1`) com uma marca num outro dia da semana de `T` (`other = T === mon ? addDays(mon, 1) : mon`); o `p` sob o `h1` diz `"Hoje: 1 de 2 feitos"`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: FAIL nos quatro testes novos; os antigos passam.

- [ ] **Step 3: Implementar.**
  - `Habits`: estado `draftTarget: number | null` (zera ao criar e ao cancelar); `add` grava `weeklyTarget` só quando não é `null`. `doneToday` passa a ser `dayProgress(habits, log, T).done` (leia `log` com `useStore((s) => s.ws.habitLog)`; não devolva objeto novo do seletor). `HabitLegend missed={habits.some((h) => weeklyTargetOf(h) === null)}`.
  - `NewHabit`: entre o nome e os botões, `<label htmlFor="new-habit-frequency">Frequência</label>` + `Select` com `SelectTrigger id="new-habit-frequency"` (`sm:w-52`) e as sete opções. Mesmo alinhamento `sm:items-end` do formulário.
  - Menu "⋯": depois de "Trocar ícone", `DropdownMenuSub` com `SubTrigger` (`<Repeat />` "Frequência") e `SubContent` com `DropdownMenuRadioGroup value={…} onValueChange={(v) => setHabitFrequency(h.id, v === "daily" ? null : Number(v))}`.
  - `HabitRow` semanal (`target !== null`):
    - `missed` sempre `false` (bolinhas e histórico).
    - `streak = habitStreak(h, log, T)`; subtítulo: `[🔥 {n} {streakPhrase(n, true)} · ]{weekMarks(log, h.id, T, T)} de {target} nesta semana[ · meta cumprida]`. Sem "Comece hoje" no semanal (o "0 de 3 nesta semana" já diz).
    - Diário: o subtítulo atual, trocando só o literal por `streakPhrase(streak, false)` (mesmo texto).

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: PASS em todos.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/Habits.tsx frontend/src/components/Habits.test.tsx
git commit -m "feat: escolher a frequência do hábito e mostrar a meta da semana"
```

### Task 4: Histórico com a coluna da meta semanal

**Files:**
- Modify: `frontend/src/components/Habits.tsx` (`History`, chamada em `HabitRow`)
- Test: `frontend/src/components/Habits.test.tsx`

**Interfaces:**
- Consumes: `weekStatus`, `weekMarks`, `weekStartOf` (Tasks 1–2).
- Produces: `History` ganha `week?: { status: (monday: string) => WeekStatus | null; count: (monday: string) => number; target: number }` (ausente para diário). Célula: `<span data-week={monday}>` com texto visível `aria-hidden` "`count`/`target`" e `sr-only` "Semana de DD/MM: `count` de `target`, meta cumprida | meta não cumprida | em andamento". Vazia quando `status` é `null`.

- [ ] **Step 1: Escrever o teste que falha:** `it("mostra a meta de cada semana no histórico do hábito semanal", …)`. Com o mesmo cenário da Task 3 (semana anterior cumprida, uma marca hoje) e `first` na semana anterior, abra "Ver histórico". Verifique:
  - existe o cabeçalho de coluna "meta";
  - `[data-week="${mon}"]` contém `"1/3"` e `"em andamento"`;
  - se `prev` está no mês exibido (`prev.slice(0, 7) === T.slice(0, 7)`), `[data-week="${prev}"]` contém `"meta cumprida"`; senão, clique "Mês anterior" e verifique lá;
  - o rodapé diz `"marcados"` e não `" de "` seguido de "dias" (regex `/\d+ de \d+ dias/` não casa);
  - em um hábito diário, o histórico não tem `[data-week]` e o rodapé continua `"X de Y dias neste mês"` (teste existente cobre o rodapé; aqui só a ausência de `[data-week]`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: FAIL, não há coluna "meta" nem `[data-week]`.

- [ ] **Step 3: Implementar.** Com `week`, a grade vira `grid-cols-8`, o cabeçalho ganha "meta" e os dias são agrupados em linhas de 7 (espaços antes do dia 1 e depois do último dia até completar a linha), cada linha seguida da célula da semana (a segunda-feira da linha é `addDays(primeiro dia da linha, …)`; para a linha com espaços iniciais use `weekStartOf(month)`). Formas: `met` = `bg-success text-white`; `missed` = `border-2 border-dashed border-(--tag-red-fg)/70 text-(--tag-red-fg)` (o mesmo do `DayDot`); `open` = `bg-muted text-muted-foreground`; tamanho `h-8 w-9 rounded-full text-[11px] tabular-nums`. Rodapé semanal: "`done` `dia marcado | dias marcados` neste mês / no mês". Em `HabitRow`, passe `week` só quando `target !== null`, com `first = firstDoneOf(log, h.id)` e `T`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/Habits.tsx frontend/src/components/Habits.test.tsx
git commit -m "feat: meta semanal no histórico do hábito"
```

### Task 5: Início — "X de Y hoje" com hábitos semanais

**Files:**
- Modify: `frontend/src/components/Home.tsx` (`HabitsBlock` passa a ser exportado)
- Test: `frontend/src/components/HomeHabits.test.tsx` (novo; o `Home.test.tsx` simula `HomeSummary` como `null`, então não desenha o bloco)

**Interfaces:**
- Consumes: `dayStateOf`, `dayProgress`, `weeklyTargetOf`, `weekMarks`, `habitStreak`, `streakNoun` (Tasks 1–2).
- Produces: `export function HabitsBlock({ D, isToday }: { D: string; isToday: boolean })` (assinatura igual, só exportada).

- [ ] **Step 1: Escrever o teste que falha** em `HomeHabits.test.tsx` (jsdom, mesmo `beforeEach`/`afterEach` de `Habits.test.tsx`, `template()` com hábitos trocados). `T = today()`, `mon = weekStartOf(T)`, `other = T === mon ? addDays(mon, 1) : mon`. Hábitos: "Ler" (diário), "Correr" (`weeklyTarget: 1`), "Nadar" (`weeklyTarget: 2`), todos `created: addDays(T, -30)`; log `{ [other]: ["correr", "nadar"] }`. Renderize `<HabitsBlock D={T} isToday />`.
  - `it("conta o semanal já cumprido como feito e mostra o progresso dos outros", …)`: a seção `[aria-labelledby="home-habits"]` contém `"1 de 3 hoje"`; o botão de "Correr" contém `"Meta da semana feita"` e tem `aria-pressed="false"`; o de "Nadar" contém `"1 de 2 nesta semana"`; o de "Ler" não contém "semana".
  - `it("marcar o semanal pendente hoje conta como feito", …)`: clique no botão de "Nadar"; a seção passa a conter `"2 de 3 hoje"` e o botão fica `aria-pressed="true"`. (Mocke `sonner` como em `Home.test.tsx` para a comemoração.)
  - `it("em outro dia, fala da semana daquele dia", …)`: `<HabitsBlock D={addDays(T, -7)} isToday={false} />` com o log acima: "Nadar" mostra `"0 de 2 na semana"` e a seção contém `"0 de 3 no dia"`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/components/HomeHabits.test.tsx`
Expected: FAIL (`HabitsBlock` não é exportado).

- [ ] **Step 3: Implementar.** Exporte `HabitsBlock`. `meta` usa `dayProgress(habits, habitLog, D)`. Por hábito, `state = dayStateOf(h, habitLog, D)`; `on = state === "done"` (continua sendo o `aria-pressed`). Semanal: abaixo do nome, `text-xs text-muted-foreground`: `state === "weekDone"` → "Meta da semana feita"; senão "`weekMarks(log, h.id, D)` de `target` `nesta semana | na semana`". `weekDone`: ícone `Check` com `bg-success/15 text-success` (diferente do `bg-primary` do feito hoje) e `title="Meta da semana feita. Toque para marcar mais uma vez."`. Sequência: `habitStreak(h, habitLog)` e `streakNoun`. Diário: nada muda.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/components/HomeHabits.test.tsx src/components/Home.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/Home.tsx frontend/src/components/HomeHabits.test.tsx
git commit -m "feat: hábitos semanais na Início contam pela meta da semana"
```

### Task 6: Estatísticas — taxa por vezes previstas na semana

**Files:**
- Modify: `frontend/src/lib/habitStatistics.ts` (`getHabitStatistics`)
- Test: `frontend/src/lib/habitStatistics.test.ts`

**Interfaces:**
- Consumes: `weeklyTargetOf`, `weekStartOf`, `weekMarks`, `habitStreak` (Tasks 1–2); `habitStatus`, `groupHabitRows` (redesenho, sem mudança).
- Produces: assinatura e tipos de `getHabitStatistics`/`HabitRowStatistics` **iguais**. Novo helper privado `function weeklyCounts(log: HabitLog, hid: string, target: number, habitStart: string, range: HabitDateRange, today: string): HabitCounts`.

Regras (decididas no spec, seção 6), para cada semana seg `m` – dom `s`:
- entra em `range` se `min(addDays(m, 3), today)` está em `[range.start, range.end]`, `m <= today` e `s >= habitStart`;
- `metaDaSemana = min(target, diffDays(s, max(m, habitStart)) + 1)`;
- `feitas = min(weekMarks(log, hid, m, today), metaDaSemana)`;
- `previstas = s > today ? max(feitas, metaDaSemana - diffDays(s, today)) : metaDaSemana`.
- Diário: o laço por dia atual, só para hábitos diários. `days[]` só com diários. Totais (`completed`, `eligible`, `rate`, `previousRate`) = soma das linhas. `streak = habitStreak(habit, log, today)`. O período anterior é `[addDays(start, -length), addDays(start, -1)]`, com a mesma regra.

- [ ] **Step 1: Escrever os testes que falham**, num novo `describe("hábitos semanais", …)`. `const weekly = (id: string, weeklyTarget: number, created?: string) => ({ ...habit(id, created), weeklyTarget })`.

```ts
it("conta vezes feitas sobre previstas por semana, sem passar da meta", () => {
  const r = getHabitStatistics(
    [weekly("c", 3, "2026-11-01")],
    { "2026-11-17": ["c"], "2026-11-19": ["c"], "2026-11-20": ["c"], "2026-11-21": ["c"], "2026-11-24": ["c"] },
    "2026-11-29",
    { start: "2026-11-16", end: "2026-11-29" },
  );
  expect(r.habits[0]).toMatchObject({ completed: 4, eligible: 6, previousRate: 0 });
  expect(r).toMatchObject({ completed: 4, eligible: 6 });
});

it("a semana em andamento só cobra o que já não dá mais para fazer", () => {
  const log = { "2026-12-01": ["c"] };
  const quinta = getHabitStatistics([weekly("c", 3, "2026-11-01")], log, "2026-12-03", 7);
  expect(quinta.habits[0]).toMatchObject({ completed: 1, eligible: 1, rate: 1 });
  const sabado = getHabitStatistics([weekly("c", 3, "2026-11-01")], log, "2026-12-05", 7);
  expect(sabado.habits[0]).toMatchObject({ completed: 1, eligible: 2, rate: 0.5 });
  const vazio = getHabitStatistics([weekly("c", 3, "2026-11-01")], {}, "2026-12-03", 7);
  expect(vazio.habits[0].rate).toBeNull();
});

it("cada semana conta no período da sua quinta-feira, nunca em dois", () => {
  const r = getHabitStatistics(
    [weekly("c", 3, "2026-11-01")],
    { "2026-11-10": ["c"], "2026-11-16": ["c"], "2026-11-17": ["c"], "2026-11-18": ["c"] },
    "2026-11-25",
    7, // 19 a 25/11; anterior: 12 a 18/11
  );
  expect(r.habits[0]).toMatchObject({ completed: 3, eligible: 3 });
  expect(r.habits[0].previousRate).toBeCloseTo(1 / 3);
});

it("a semana de criação cobra só os dias que restavam nela", () => {
  const r = getHabitStatistics([weekly("c", 3, "2026-11-28")], { "2026-11-28": ["c"], "2026-11-29": ["c"] }, "2026-11-29", 7);
  expect(r.habits[0]).toMatchObject({ completed: 2, eligible: 2, rate: 1, previousRate: null });
});

it("soma diários e semanais pelas vezes previstas; os dias só têm diários", () => {
  const log: Record<string, string[]> = { "2026-11-17": ["c"], "2026-11-19": ["c"], "2026-11-20": ["c"], "2026-11-21": ["c"], "2026-11-24": ["c"] };
  for (let i = 0; i < 14; i++) (log[addDays("2026-11-16", i)] ??= []).push("l");
  const r = getHabitStatistics([habit("l", "2026-11-01"), weekly("c", 3, "2026-11-01")], log, "2026-11-29", { start: "2026-11-16", end: "2026-11-29" });
  expect(r).toMatchObject({ completed: 18, eligible: 20, rate: 0.9 });
  expect(r.days[0]).toMatchObject({ date: "2026-11-16", completed: 1, eligible: 1 });
});

it("a sequência do semanal é em semanas", () => {
  const log = { "2026-11-16": ["c"], "2026-11-18": ["c"], "2026-11-23": ["c"], "2026-11-25": ["c"] };
  expect(getHabitStatistics([weekly("c", 2, "2026-11-01")], log, "2026-12-01", 7).habits[0].streak).toBe(2);
});
```

  (Importe `addDays` de `./util` no teste.)

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/lib/habitStatistics.test.ts`
Expected: FAIL nos testes de "hábitos semanais" (hoje o semanal conta por dia: 4 de 14 no primeiro).

- [ ] **Step 3: Implementar** conforme as regras acima. Comente no código a regra da quinta-feira e a da semana em andamento (uma linha cada, o porquê).

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/lib/habitStatistics.test.ts`
Expected: PASS, inclusive os testes antigos (diários) e os de situação/tendência/agrupamento do redesenho, sem edição.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/habitStatistics.ts frontend/src/lib/habitStatistics.test.ts
git commit -m "feat: estatísticas de hábitos semanais por vezes previstas na semana"
```

### Task 7: Estatísticas — textos da linha para hábitos semanais

**Files:**
- Modify: `frontend/src/components/HabitStatistics.tsx` (`HabitReportRow`, nota de rodapé)
- Test: `frontend/src/components/Habits.test.tsx`

**Interfaces:**
- Consumes: `weeklyTargetOf`, `frequencyLabel`, `streakNoun` (Tasks 1–2); `HabitRowStatistics` (Task 6, mesmo formato); `HabitTrendLabel`, `groupHabitRows` (redesenho, sem mudança).

- [ ] **Step 1: Escrever o teste que falha:** `it("nas estatísticas, o semanal fala em semanas e vezes", …)`. `mon = weekStartOf(T)`; hábito "Correr" `weeklyTarget: 2`, `created: addDays(mon, -28)`, log com 2 marcas em cada uma das duas semanas anteriores (`addDays(mon, -14)`, `addDays(mon, -12)`, `addDays(mon, -7)`, `addDays(mon, -5)`). Abra "Estatísticas", escolha "30 dias":
  - o botão da linha de "Correr" contém `"2 semanas"` (sequência) e não contém `"dias"`;
  - ao abrir a linha, os detalhes contêm `"Vezes cumpridas"` e `"vezes (2 vezes por semana)"`;
  - a nota sob a lista contém `"Nos hábitos semanais, contamos semanas inteiras."`;
  - com só hábitos diários (teste existente), essa nota não aparece e os detalhes dizem `"Dias cumpridos"`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: FAIL em "Vezes cumpridas" e na nota.

- [ ] **Step 3: Implementar.** Em `HabitReportRow`, `const target = weeklyTargetOf(habit)`. Sequência: `{streak} {streakNoun(streak, target !== null)}`. Detalhes: `dt` "Vezes cumpridas" e `dd` "`completed` de `eligible` `vez|vezes` (`frequencyLabel(target)`)" quando semanal; diário como está ("Dias cumpridos"). Nota: depois de "O total de dias inclui hoje.", quando `habits.some((h) => weeklyTargetOf(h) !== null)`, acrescente "Nos hábitos semanais, contamos semanas inteiras." `HabitTrendLabel`, cores e grupos não mudam.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/HabitStatistics.tsx frontend/src/components/Habits.test.tsx
git commit -m "feat: estatísticas falam em semanas e vezes nos hábitos semanais"
```

### Task 8: Tour, verificação completa e conferência visual

**Files:**
- Modify: `frontend/src/components/companion/tour.ts` (dois textos da seção "Hábitos")

- [ ] **Step 1:** Troque "o que quer fazer todo dia" por "o que quer fazer todo dia ou algumas vezes por semana" e "A sequência conta os dias seguidos" por "A sequência conta os dias (ou as semanas) seguidos". Rode `npm --prefix frontend exec vitest run src/components/companion/tour.test.ts`. Expected: PASS (o teste não fixa esses textos).
- [ ] **Step 2:** Da raiz: `npm run lint && npm run typecheck && npm test && npm run build`. Expected: tudo verde.
- [ ] **Step 3:** `npm run dev`, crie "Correr" 3× por semana e confira, nos temas claro e escuro, em 375 px e em desktop:
  - formulário de criação com "Frequência" legível pelo teclado (Tab, Enter, setas) e no leitor de tela;
  - submenu "Frequência" no "⋯" abre por toque no celular e por seta à direita no teclado, com a opção atual marcada;
  - linha semanal sem dias vermelhos; histórico com a coluna "meta" cabendo em 375 px;
  - Início: "Meta da semana feita" distinguível de "feito hoje" sem depender da cor;
  - comemoração ao bater a meta;
  - estatísticas com diários e semanais juntos, em 7, 30 e 90 dias e período personalizado;
  - um hábito diário existente idêntico ao de antes.
- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/companion/tour.ts
git commit -m "feat: tour menciona hábitos semanais"
```

  Se a conferência pedir ajuste, faça commits `fix: …`.
