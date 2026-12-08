# Hábitos com várias vezes por dia e nomes únicos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir hábitos "N vezes por dia" (2–10), combináveis com a meta semanal, com o dia só cumprido nas N
marcas, estatísticas com crédito parcial, e impedir hábitos com nomes iguais.

**Architecture:** As marcas do dia são ocorrências repetidas do id em `habitLog[dia]` (sem migração). Toda leitura
do registro passa por `marksOn`/`doneOn` em `lib/habitWeek.ts`; as funções de semana e sequência ganham um último
parâmetro opcional `dailyTarget = 1`, então com meta 1 tudo continua idêntico. `getHabitStatistics` calcula as
linhas em vezes e os totais em dias (dividindo por `D`). A comparação de nomes vira `habitNameKey` em
`lib/habitName.ts`, usada pela junção de duplicados e pelo bloqueio na interface.

**Tech Stack:** React 19 + TypeScript, Zustand (`store.ts`), Tailwind, shadcn/ui (`Select`, `DropdownMenu*`),
Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-08-habitos-vezes-por-dia-design.md`

## Global Constraints

- Texto da interface em português do Brasil.
- `dailyTarget` válido: inteiro **2 a 10**; ausente = 1; "1 vez por dia" **apaga** o campo. Leitura só por
  `dailyTargetOf`.
- Com `dailyTargetOf(h) === 1`, todo comportamento e texto ficam como hoje, **exceto** os rótulos semanais:
  "N vezes por semana" → **"N dias por semana"** ("1 dia por semana").
- Dia feito = `marksOn >= dailyTarget`. `firstDoneOf` continua "qualquer marca".
- Toque (modelo A): `marks < D` → +1; senão remove todas as ocorrências.
- Estatísticas: linha em vezes; resumo geral, período anterior e `days` com **cada dia pesando 1** (vezes ÷ D).
- Semanal com D: soma dos **S melhores dias** (cada um `min(marcas, D)`), previstas `S × D`.
- Cor nunca é o único sinal: parcial sempre tem número/texto e `aria-label`. Nada pode passar de 375 px.
- Nomes iguais = mesmo `habitNameKey`: trim, minúsculas, espaços colapsados, **sem acentos**.
- Mensagem de nome repetido, exata: `Já existe um hábito chamado “<nome existente>”.`
- Antes de cada commit, em `frontend/`: `npm run lint && npm run typecheck && npm test`.

## Review Focus

1. **Meta baixada com marcas sobrando** (meta 2, dia com 3 marcas): o dia conta como feito; tocar zera (não soma
   a 4). Teste na Task 1 (`cycleMarks`).
2. **Valor inválido vindo da sincronização** (`dailyTarget` 0, 1, 11, 2.5, "3", null): tratado como 1. Teste na
   Task 1.
3. **Renomear para o próprio nome com outra caixa/acento** ("ler" → "Lêr"): permitido, não acusa repetido. Teste na
   Task 3 e na Task 7.
4. **Dia passado parcial em hábito diário**: aparece "não feito" **e** mostra "2 de 3" (leitor de tela e canto).
   Teste na Task 5.
5. **Hoje parcial não quebra a sequência** (ontem completo, hoje 1 de 3): sequência continua contando até ontem.
   Teste na Task 1.

---

### Task 1: Marcas do dia no núcleo (`habitWeek.ts`, `model.ts`, tipo)

**Files:**
- Modify: `frontend/src/lib/types.ts:106-115` (campo novo)
- Modify: `frontend/src/lib/habitWeek.ts`
- Modify: `frontend/src/lib/model.ts:164-173` (`streakOf`)
- Test: `frontend/src/lib/habitWeek.test.ts`, `frontend/src/lib/model.test.ts`

**Interfaces:**
- Produces (todos em `habitWeek.ts`, exportados):
  - `Habit.dailyTarget?: number` com JSDoc "Times per day (2–10). Absent = once a day."
  - `MAX_DAILY_TARGET = 10`
  - `dailyTargetOf(habit: Pick<Habit, "dailyTarget">): number` — 1 para ausente/inválido.
  - `marksOn(log: HabitLog, hid: string, day: string): number`
  - `doneOn(log: HabitLog, hid: string, day: string, dailyTarget = 1): boolean`
  - `cycleMarks(ids: readonly string[], hid: string, dailyTarget: number): string[]` — modelo A sobre o array do dia.
  - `frequencyLabel(target)` agora "Todos os dias" / "1 dia por semana" / "N dias por semana".
  - `dailyFrequencyLabel(n: number): string` — "1 vez por dia" / "N vezes por dia".
  - `habitFrequencyLabel(habit: Habit): string` — D = 1: `frequencyLabel(weekly)`; D > 1 diário: "3 vezes por dia";
    D > 1 semanal: "2 vezes por dia, 3 dias por semana".
  - Parâmetro final opcional `dailyTarget = 1` em: `weekMarks(log, hid, day, until?, dailyTarget = 1)` (conta dias
    **completos**), `weeklyStreakOf(log, hid, target, onDay = today(), dailyTarget = 1)`,
    `weekStatus(log, hid, target, monday, onDay, first, dailyTarget = 1)`.
  - `streakOf(log, hid, onDay = today(), dailyTarget = 1)` em `model.ts` (dias completos).
  - `habitStreak`, `dayStateOf`, `dayProgress`, `habitCelebration` recebem o `Habit` e passam `dailyTargetOf(habit)`
    adiante (assinaturas inalteradas).

- [ ] **Step 1: Escrever os testes que falham** (em `habitWeek.test.ts`, salvo o de `streakOf`, em `model.test.ts`)

```ts
const log = (o: Record<string, string[]>) => o;
it("aceita só metas diárias inteiras de 2 a 10; o resto é 1", () => {
  expect(dailyTargetOf({})).toBe(1);
  expect(dailyTargetOf({ dailyTarget: 3 })).toBe(3);
  expect(dailyTargetOf({ dailyTarget: 10 })).toBe(10);
  for (const bad of [0, 1, 11, 2.5, NaN, "3", null]) expect(dailyTargetOf({ dailyTarget: bad as never })).toBe(1);
});
it("conta as marcas repetidas do dia", () => {
  const l = log({ "2026-12-08": ["e", "e", "l"] });
  expect(marksOn(l, "e", "2026-12-08")).toBe(2);
  expect(marksOn(l, "x", "2026-12-08")).toBe(0);
  expect(doneOn(l, "e", "2026-12-08", 3)).toBe(false);
  expect(doneOn(l, "e", "2026-12-08", 2)).toBe(true);
});
it("cada toque soma 1 e, depois da meta, zera", () => {
  expect(cycleMarks([], "e", 3)).toEqual(["e"]);
  expect(cycleMarks(["l", "e", "e"], "e", 3)).toEqual(["l", "e", "e", "e"]);
  expect(cycleMarks(["e", "l", "e", "e"], "e", 3)).toEqual(["l"]);
  expect(cycleMarks(["e", "e", "e"], "e", 2)).toEqual([]); // meta baixada: zera, não soma
  expect(cycleMarks(["e"], "e", 1)).toEqual([]);
});
it("a semana só conta dias completos", () => {
  const l = log({ "2026-11-30": ["e", "e"], "2026-12-02": ["e"], "2026-12-04": ["e", "e"] });
  expect(weekMarks(l, "e", "2026-12-02", undefined, 2)).toBe(2);
  expect(weekMarks(l, "e", "2026-12-02")).toBe(3); // meta 1: como hoje
});
it("rótulos de frequência", () => {
  expect(frequencyLabel(1)).toBe("1 dia por semana");
  expect(frequencyLabel(3)).toBe("3 dias por semana");
  expect(dailyFrequencyLabel(1)).toBe("1 vez por dia");
  expect(dailyFrequencyLabel(3)).toBe("3 vezes por dia");
  expect(habitFrequencyLabel({ id: "e", name: "E", icon: "x", dailyTarget: 2, weeklyTarget: 3 })).toBe("2 vezes por dia, 3 dias por semana");
});
it("comemora a marca parcial sem dizer feito e a completa como hoje", () => {
  const h = { id: "e", name: "Escovar os dentes", icon: "x", dailyTarget: 3 };
  expect(habitCelebration(h, log({ "2026-12-08": ["e", "e"] }), "2026-12-08")).toMatchObject({ title: "Escovar os dentes: 2 de 3 hoje", text: "Falta 1 vez.", pose: "checklist" });
  expect(habitCelebration(h, log({ "2026-12-08": ["e"] }), "2026-12-08").text).toBe("Faltam 2 vezes.");
  expect(habitCelebration(h, log({ "2026-12-08": ["e", "e", "e"] }), "2026-12-08").title).toBe("Escovar os dentes: feito hoje!");
});
it("dia parcial não é done no Início", () => {
  const h = { id: "e", name: "E", icon: "x", dailyTarget: 3 };
  expect(dayStateOf(h, log({ "2026-12-08": ["e", "e"] }), "2026-12-08")).toBe("pending");
  expect(dayStateOf(h, log({ "2026-12-08": ["e", "e", "e"] }), "2026-12-08")).toBe("done");
});
// model.test.ts
it("sequência com meta diária: só dias completos, hoje parcial não quebra", () => {
  const l = { "2026-12-06": ["e", "e"], "2026-12-07": ["e", "e"], "2026-12-08": ["e"] };
  expect(streakOf(l, "e", "2026-12-08", 2)).toBe(2);
  expect(streakOf({ ...l, "2026-12-06": ["e"] }, "e", "2026-12-08", 2)).toBe(1);
});
```

Atualizar no mesmo passo o teste existente "escreve a frequência por extenso" para os rótulos novos.

- [ ] **Step 2: Rodar e ver falhar** — `cd frontend && npx vitest run src/lib/habitWeek.test.ts src/lib/model.test.ts`;
  esperado: FAIL (funções não exportadas / rótulos antigos).
- [ ] **Step 3: Implementar** as interfaces acima. `doneOn` usa `marksOn`; `streakOf` e `weekMarks` trocam
  `includes` por `doneOn`. `habitCelebration`: se `D > 1` e `marksOn < D` → título `${name}: ${n} de ${D} hoje`,
  texto `Falta 1 vez.` / `Faltam ${k} vezes.`, pose `checklist`; senão o caminho atual com `D` repassado.
- [ ] **Step 4: Rodar e ver passar** — mesmo comando, mais `npm test` inteiro (os testes de meta 1 não mudam,
  salvo os rótulos semanais em `Habits.test.tsx`: trocar "3 vezes por semana" por "3 dias por semana").
- [ ] **Step 5: Commit** — `feat: marcas por dia no núcleo dos hábitos`

### Task 2: Ações do store

**Files:**
- Modify: `frontend/src/store.ts:814-836`
- Test: `frontend/src/components/Habits.test.tsx` (usa o store real)

**Interfaces:**
- Consumes: `cycleMarks`, `dailyTargetOf`, `marksOn`, `habitCelebration` (Task 1).
- Produces: `toggleHabit(hid, day)` (assinatura igual, modelo A); `setHabitDailyTarget(id: string, n: number): void`
  — `n <= 1` apaga `dailyTarget`, senão grava.

- [ ] **Step 1: Teste que falha**

```ts
it("toggleHabit percorre 1, 2, 3 e volta a 0 num hábito de 3 vezes por dia", () => {
  const T = today();
  useStore.setState({ ws: { ...useStore.getState().ws, habits: [{ id: "e", name: "Escovar", icon: "x", dailyTarget: 3 }] } });
  const marks = () => (useStore.getState().ws.habitLog[T] ?? []).filter((x) => x === "e").length;
  for (const n of [1, 2, 3, 0]) { act(() => toggleHabit("e", T)); expect(marks()).toBe(n); }
  expect(useStore.getState().ws.habitLog[T]).toBeUndefined();
});
it("setHabitDailyTarget apaga o campo em 1", () => {
  /* hábito com dailyTarget 3 → setHabitDailyTarget(id, 1) → campo ausente; (id, 4) → 4 */
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/components/Habits.test.tsx`.
- [ ] **Step 3: Implementar.** `toggleHabit`: `next = cycleMarks(cur, hid, dailyTargetOf(h))`; comemora quando a
  marca **aumentou** e `day === today()` (antes: "estava desligado"); sem comemoração ao zerar.
- [ ] **Step 4: Rodar e ver passar** + `npm test`.
- [ ] **Step 5: Commit** — `feat: toque soma marcas e meta de vezes por dia no store`

### Task 3: Nome único — chave e junção de duplicados

**Files:**
- Create: `frontend/src/lib/habitName.ts`
- Modify: `frontend/src/lib/migrate.ts:277-290` (`dedupeHabits`)
- Test: `frontend/src/lib/habitName.test.ts`, `frontend/src/lib/migrate.test.ts`

**Interfaces:**
- Produces:
  - `habitNameKey(name: string): string` — `trim`, `toLowerCase`, `\s+`→" ", `normalize("NFD")` sem `\p{Diacritic}`.
  - `habitNamedLike(habits: readonly Habit[], name: string, exceptId?: string): Habit | undefined` — o outro hábito
    com a mesma chave (ignora `exceptId`); `undefined` para nome vazio.

- [ ] **Step 1: Testes que falham**

```ts
it("ignora caixa, espaços e acentos", () => {
  expect(habitNameKey("  Beber   ÁGUA ")).toBe("beber agua");
  expect(habitNameKey("Agua")).toBe(habitNameKey("água"));
});
it("acha o outro hábito com o mesmo nome, nunca o próprio", () => {
  const hs = [{ id: "a", name: "Ler", icon: "x" }, { id: "b", name: "Água", icon: "x" }];
  expect(habitNamedLike(hs, " agua ")?.id).toBe("b");
  expect(habitNamedLike(hs, "LÊR", "a")).toBeUndefined();
  expect(habitNamedLike(hs, "Correr")).toBeUndefined();
});
// migrate.test.ts
it("junta hábitos de nome igual sem acento e fica com o maior número de marcas no dia", () => {
  /* ws com habits [{id:"a",name:"Agua"},{id:"b",name:"Água"}], habitLog {"2026-12-08":["a","b","b"], "2026-12-07":["a"]}
     → normalizeWorkspace → habits só "a"; habitLog["2026-12-08"] = ["a","a"]; ["2026-12-07"] = ["a"] */
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/lib/habitName.test.ts src/lib/migrate.test.ts`.
- [ ] **Step 3: Implementar.** `dedupeHabits` usa `habitNameKey`; por dia, para cada id mantido, a contagem é o
  **máximo** entre ele e os juntados a ele; reescreve o array com ids na ordem da primeira aparição, repetidos
  conforme a contagem.
- [ ] **Step 4: Rodar e ver passar** + `npm test`.
- [ ] **Step 5: Commit** — `feat: nome de hábito comparado sem caixa, espaços e acentos`

### Task 4: Estatísticas

**Files:**
- Modify: `frontend/src/lib/habitStatistics.ts`
- Test: `frontend/src/lib/habitStatistics.test.ts`

**Interfaces:**
- Consumes: `dailyTargetOf`, `marksOn` (Task 1).
- Produces: mesmas exportações. Linhas (`habits[i].completed/eligible`) em **vezes**; `completed/eligible` do topo,
  `previousRate` do topo e `days[*]` em **dias** (podem ser fracionários). `withoutTodayOnlyRows` trata como sem dado
  a linha diária com `eligible === dailyTargetOf(habit)` e `completed === 0`.

- [ ] **Step 1: Testes que falham**

```ts
const times = (id: string, dailyTarget: number, created: string, weeklyTarget?: number) => ({ ...habit(id, created), dailyTarget, ...(weeklyTarget ? { weeklyTarget } : {}) });
it("dá crédito parcial no dia: 2 de 3 = 67%", () => {
  const r = getHabitStatistics([times("e", 3, "2026-12-08")], { "2026-12-08": ["e", "e"] }, "2026-12-08", 7);
  expect(r.habits[0]).toMatchObject({ completed: 2, eligible: 3 });
  expect(r.days.at(-1)!.rate).toBeCloseTo(2 / 3);
});
it("semanal com vezes por dia soma os S melhores dias", () => {
  // 2×/dia, 3 dias/semana; seg 2, qua 1, sex 2, sáb 1 → 5 de 6
  const l = { "2026-11-23": ["e", "e"], "2026-11-25": ["e"], "2026-11-27": ["e", "e"], "2026-11-28": ["e"] };
  const r = getHabitStatistics([times("e", 2, "2026-11-01", 3)], l, "2026-12-06", { start: "2026-11-23", end: "2026-11-29" });
  expect(r.habits[0]).toMatchObject({ completed: 5, eligible: 6 });
  const once = Object.fromEntries(["23", "24", "25", "26", "27", "28", "29"].map((d) => [`2026-11-${d}`, ["e"]]));
  expect(getHabitStatistics([times("e", 2, "2026-11-01", 3)], once, "2026-12-06", { start: "2026-11-23", end: "2026-11-29" }).habits[0]).toMatchObject({ completed: 3, eligible: 6 });
});
it("o resumo geral pesa cada dia como 1", () => {
  // Ler 7 de 7 + Água 10×/dia com 5 por dia → (7 + 3,5) ÷ 14 = 75%
  const l: Record<string, string[]> = {};
  for (let k = 0; k < 7; k++) l[addDays("2026-11-23", k)] = ["l", ...Array(5).fill("a")];
  const r = getHabitStatistics([habit("l", "2026-11-01"), times("a", 10, "2026-11-01")], l, "2026-11-29", { start: "2026-11-23", end: "2026-11-29" });
  expect(r.rate).toBeCloseTo(0.75);
  expect(r.habits.find((x) => x.habit.id === "a")).toMatchObject({ completed: 35, eligible: 70 });
});
it("hoje sem marca num hábito de 3 vezes por dia criado hoje fica sem dados", () => {
  const r = getHabitStatistics([times("e", 3, "2026-12-08")], {}, "2026-12-08", 7);
  expect(withoutTodayOnlyRows(r.habits, r.end, "2026-12-08")[0].rate).toBeNull();
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/lib/habitStatistics.test.ts`.
- [ ] **Step 3: Implementar.** Diário: `feitas += min(marksOn, D)`, `previstas += D` na linha; `day.completed +=
  min(marksOn, D) / D`, `day.eligible += 1`. `weeklyCounts(..., dailyTarget)`: valores do dia = `min(marksOn, D)`
  para os dias da semana `<= today`, ordenar desc, somar os `weekTarget` primeiros; `eligible` = `weekTarget × D`
  (semana fechada) ou `max(done, (weekTarget − diffDays(s, today)) × D)` (em andamento). Totais do topo: somar
  `row.completed / D` e `row.eligible / D`. Com D = 1 os testes atuais passam sem mudança.
- [ ] **Step 4: Rodar e ver passar** + `npm test`.
- [ ] **Step 5: Commit** — `feat: estatísticas com crédito parcial e peso por dia`

### Task 5: Página de Hábitos — bolinhas, linha, botão, histórico, detalhes das estatísticas

**Files:**
- Modify: `frontend/src/components/Habits.tsx` (`HabitRow` ~191-300, `DayDot` 411-452, `History` 578-680)
- Modify: `frontend/src/components/HabitStatistics.tsx:57-63, 290-296`
- Test: `frontend/src/components/Habits.test.tsx`

**Interfaces:**
- Consumes: `dailyTargetOf`, `marksOn`, `doneOn`, `habitFrequencyLabel`, funções com `dailyTarget` (Task 1).
- Produces: `DayDot` ganha props `marks: number` e `target: number` (padrão 1); `History` recebe
  `marksOf: (d: string) => number` e `target: number` além de `isOn`.

Comportamento fixado:
- `isOn(d) = doneOn(log, h.id, d, D)`; `missed` igual a hoje usando esse `isOn`.
- `DayDot` parcial (`0 < marks < target`): anel de `target` segmentos com `marks` preenchidos (SVG ou `conic-gradient`,
  dentro de `size-8`/`sm:size-9`), canto mostra `marks` no lugar do ✓; `aria-label`: `"<dia>, 2 de 3"`, com
  `", não feito, 2 de 3"` quando `missed`. `aria-pressed` só quando completo.
- Linha (abaixo do nome), `D > 1` e `marks hoje > 0` e não completo: acrescentar `" · 2 de 3 hoje"` (ou abrir a
  linha com `"2 de 3 hoje"` se não houver nada antes).
- Botão "Marcar hoje" com `D > 1` e parcial: estilo de contorno, rótulo celular `"2/3"`, computador `"2 de 3 hoje"`;
  completo: igual a hoje ("Feito hoje").
- Rodapé do histórico: conta `isOn` (dias completos) — já é assim pelo `isOn` novo.
- Estatísticas: `recentDates` usa `doneOn(log, openHabitId, date, D)`; detalhe com `D > 1` (diário ou semanal):
  `"Vezes cumpridas"` + `"X de Y vezes (<habitFrequencyLabel>)"`; com D = 1 igual a hoje (semanal usa o rótulo novo).

- [ ] **Step 1: Testes que falham** (helpers do arquivo; hábito `{ id: "e", name: "Escovar", dailyTarget: 3 }`)

```ts
it("hoje parcial: bolinha mostra 2 de 3, botão diz 2 de 3 hoje e a linha também", () => {
  /* habitLog[T] = ["e","e"] → render <Habits/>
     expect(dot de hoje).getAttribute("aria-label") toContain "2 de 3"; aria-pressed "false"
     expect(botão principal.textContent) toContain "2 de 3 hoje"
     expect(linha.textContent) toContain "2 de 3 hoje" */
});
it("dia passado parcial de diário é não feito e mostra a contagem", () => {
  /* habitLog[T-2] = ["e","e","e"], habitLog[T-1] = ["e"] → aria-label do dia T-1 contém "não feito, 1 de 3" */
});
it("tocar no botão percorre até feito e volta", () => {
  /* 3 cliques → "Feito hoje" e aria-pressed "true"; 4.º clique → sem marcas */
});
it("nas estatísticas, hábito de vezes por dia fala em vezes e só lista dias completos", () => {
  /* dailyTarget 3; T-1 completo, T-2 parcial → "Vezes cumpridas", "(3 vezes por dia)"; recentes só T-1 */
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/components/Habits.test.tsx`.
- [ ] **Step 3: Implementar** o comportamento fixado acima.
- [ ] **Step 4: Rodar e ver passar** + `npm test`; conferir no navegador em 375 px (linha e histórico semanal com
  8 colunas não estouram).
- [ ] **Step 5: Commit** — `feat: progresso do dia nas bolinhas, linha e histórico`

### Task 6: Escolher vezes por dia (criar e menu)

**Files:**
- Modify: `frontend/src/components/Habits.tsx` (`FREQUENCIES` ~61, `add` ~99-113, formulário ~460-515, menu ~333-350)
- Test: `frontend/src/components/Habits.test.tsx`

**Interfaces:**
- Consumes: `MAX_DAILY_TARGET`, `dailyFrequencyLabel`, `setHabitDailyTarget` (Tasks 1–2).
- Produces: `add(name, target, dailyTarget: number)`; formulário com props `dailyTarget` / `onDailyTargetChange`.

- [ ] **Step 1: Testes que falham**

```ts
it("cria um hábito de 3 vezes por dia escolhendo no formulário", () => {
  /* typeNewHabit("Escovar"); escolher "3 vezes por dia" no Select com rótulo "Vezes por dia"; Criar
     → ws.habits[0].dailyTarget === 3; criar outro deixando "1 vez por dia" → sem o campo */
});
it("muda as vezes por dia pelo menu do hábito", () => {
  /* abrir "Opções de Escovar" → submenu "Vezes por dia" → "2 vezes por dia" (aria-checked) → dailyTarget 2;
     depois "1 vez por dia" → campo ausente */
});
```

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Segundo `Select` (`id="new-habit-daily"`, rótulo "Vezes por dia", opções 1–10 via
  `dailyFrequencyLabel`) ao lado de "Frequência"; o formulário quebra linha no celular como os outros campos. No "⋯",
  `DropdownMenuSub` "Vezes por dia" logo após "Frequência", mesmo padrão `DropdownMenuRadioGroup`; ícone lucide
  `Hash`. Rascunho zera para 1 ao fechar.
- [ ] **Step 4: Rodar e ver passar** + `npm test`.
- [ ] **Step 5: Commit** — `feat: escolher vezes por dia ao criar e no menu`

### Task 7: Bloquear nome repetido (criar e renomear)

**Files:**
- Modify: `frontend/src/components/Habits.tsx` (`add` ~99, formulário, `onBlur` do nome ~240-246)
- Test: `frontend/src/components/Habits.test.tsx`

**Interfaces:**
- Consumes: `habitNamedLike` (Task 3), `celebrate` (store).

- [ ] **Step 1: Testes que falham**

```ts
it("não cria hábito com nome repetido, ignorando caixa, espaços e acentos", () => {
  /* hábito "Água" existe; typeNewHabit("  agua ") → texto "Já existe um hábito chamado “Água”." visível,
     input aria-invalid="true" e aria-describedby apontando para a mensagem; Enter/Criar → continua 1 hábito */
});
it("renomear para um nome repetido volta ao anterior; mudar só a caixa do próprio nome pode", () => {
  /* "Ler" e "Água": renomear "Ler" para "ÁGUA" + blur → nome volta "Ler", celebrate chamado com
     "Já existe um hábito chamado “Água”."; renomear "Ler" para "LÊR" → aceito */
});
```

- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Formulário: `const clash = habitNamedLike(habits, name)`; mensagem em `<p id=...
  role="status">` abaixo do campo; `onAdd` e botão "Criar hábito" desativados quando `clash`. Renomear: no `onBlur`,
  se `habitNamedLike(habits, name, h.id)` → `setName(h.name)` e `celebrate(mensagem, "", "acena")` (mesma
  assinatura usada no arquivo); senão grava como hoje.
- [ ] **Step 4: Rodar e ver passar** + `npm test`.
- [ ] **Step 5: Commit** — `feat: não permite hábitos com o mesmo nome`

### Task 8: Início

**Files:**
- Modify: `frontend/src/components/Home.tsx:583-660` (`HabitsBlock`)
- Test: `frontend/src/components/HomeHabits.test.tsx`

**Interfaces:**
- Consumes: `dayStateOf`, `marksOn`, `dailyTargetOf`, `weekMarks(..., D)` (Task 1).

Texto pequeno abaixo do nome: partes unidas por `" · "` — a parte semanal atual (com `weekMarks(..., D)`) e, se
`D > 1`, estado ≠ `done` e `marksOn(D) > 0`, `"2 de 3 hoje"` / `"2 de 3 no dia"` (outro dia). Ícone vira ✓ só em
`done`.

- [ ] **Step 1: Testes que falham**

```ts
it("hábito de 3 vezes por dia com 2 marcas fica pendente e mostra 2 de 3 hoje", () => {
  /* "X de Y hoje" não conta ele; botão contém "2 de 3 hoje"; aria-pressed "false"; clique → conta como feito */
});
it("semanal com vezes por dia mostra a semana e o dia", () => {
  /* dailyTarget 2, weeklyTarget 3, um dia completo antes, hoje 1 marca → "1 de 3 nesta semana · 1 de 2 hoje" */
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/components/HomeHabits.test.tsx`.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar** + `npm test`.
- [ ] **Step 5: Commit** — `feat: Início mostra o progresso do dia em hábitos de várias vezes`

### Task 9: Tour

**Files:**
- Modify: `frontend/src/components/companion/tour.ts` (~316)
- Test: `frontend/src/components/companion/tour.test.ts`

- [ ] **Step 1: Teste que falha** — o texto do passo de hábitos contém `"alguns dias por semana"` e
  `"várias vezes por dia"`, e não contém `"algumas vezes por semana"`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** — trocar "algumas vezes por semana" por "alguns dias por semana" e acrescentar
  "(ou várias vezes por dia)" sem outra frase.
- [ ] **Step 4: Rodar e ver passar** + `npm run lint && npm run typecheck && npm test`.
- [ ] **Step 5: Commit** — `feat: tour menciona vezes por dia`

### Task 10: Varredura final

- [ ] **Step 1:** `grep -rn "habitLog\|\.includes(h\.id\|includes(hid\|new Set(log" frontend/src --include=*.ts --include=*.tsx | grep -v test`
  — sobra só `records.ts`, `migrate.ts`, `store.ts` (via `cycleMarks`), templates e `habitWeek.ts`/`habitStatistics.ts`
  através de `marksOn`. Corrigir qualquer outra leitura.
- [ ] **Step 2:** `npm run build` em `frontend/` passa.
- [ ] **Step 3: Commit** (se houver correção) — `fix: últimas leituras do registro passam por marksOn`
