# Estatísticas de hábitos de relance — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a lista de frações da aba de estatísticas por um resumo no topo, hábitos agrupados por situação e linhas com barra, porcentagem e tendência ("▲ antes 70%").

**Architecture:** A classificação (situação, tendência, agrupamento) vira funções puras em `frontend/src/lib/habitStatistics.ts`, testadas sem React. `HabitStatistics.tsx` só desenha: um cartão de resumo, um componente `HabitTrend` reaproveitado no resumo e nas linhas, e uma seção por grupo. O cálculo de `getHabitStatistics` não muda.

**Tech Stack:** React 19 + TypeScript, Tailwind, shadcn/ui (`Card`, `Progress`), lucide-react, Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-04-estatisticas-habitos-design.md`

## Global Constraints

- Todo texto da interface em português do Brasil.
- A cor nunca é o único sinal: todo grupo tem título escrito e toda tendência tem texto para leitor de tela (WCAG AA).
- Limites: "Precisa de foco" < 50%, "Atenção" de 50% a 79%, "Em dia" ≥ 80%, aplicados à porcentagem **arredondada que aparece na tela**.
- Ordem dos grupos: Precisa de foco, Atenção, Em dia, Sem dados no período. Grupos vazios não aparecem. Dentro do grupo, menor taxa primeiro.
- Tendência visível: seta + "antes X%"; sem período anterior com dados: "sem comparação".
- Antes de cada commit, da raiz: `npm run lint && npm run typecheck && npm test`.

## Review Focus

1. **Taxa na fronteira** (ex.: 0,795, mostrada como "80%"): deve cair em "Em dia", nunca em "Atenção" mostrando 80%. Teste na Task 1.
2. **Diferença que some no arredondamento** (0,704 contra 0,696, ambos "70%"): tendência "=" e não "▲". Teste na Task 1.
3. **Sem período anterior** (hábito criado dentro do período): a linha e o resumo mostram "sem comparação", sem seta. Testes nas Tasks 2 e 3.
4. **0% e 100%**: 0% vai para "Precisa de foco" com a barra vazia, mas o trilho fica visível; 100% vai para "Em dia". Teste na Task 1.
5. **Período personalizado**: o resumo não pode dizer "últimos N dias"; diz "no período escolhido". Teste na Task 2.

---

### Task 1: Situação, tendência e agrupamento (funções puras)

**Files:**
- Modify: `frontend/src/lib/habitStatistics.ts`
- Test: `frontend/src/lib/habitStatistics.test.ts`

**Interfaces:**
- Consumes: `HabitRowStatistics` (já existe no arquivo).
- Produces:
  - `export type HabitStatus = "focus" | "attention" | "onTrack" | "noData";`
  - `export type HabitTrend = "up" | "down" | "same";`
  - `export function habitStatus(rate: number | null): HabitStatus`
  - `export function habitTrend(rate: number | null, previousRate: number | null): HabitTrend | null` (`null` quando qualquer um dos dois é `null`)
  - `export function groupHabitRows(rows: readonly HabitRowStatistics[]): { status: HabitStatus; rows: HabitRowStatistics[] }[]`

- [ ] **Step 1: Escrever os testes que falham**, num novo `describe("situação e tendência", …)`:

```ts
it("classifica pela porcentagem arredondada que aparece na tela", () => {
  expect(habitStatus(null)).toBe("noData");
  expect(habitStatus(0)).toBe("focus");
  expect(habitStatus(0.494)).toBe("focus");
  expect(habitStatus(0.495)).toBe("attention");
  expect(habitStatus(0.794)).toBe("attention");
  expect(habitStatus(0.795)).toBe("onTrack");
  expect(habitStatus(1)).toBe("onTrack");
});

it("compara as porcentagens arredondadas com o período anterior", () => {
  expect(habitTrend(0.8, 0.7)).toBe("up");
  expect(habitTrend(0.5, 0.65)).toBe("down");
  expect(habitTrend(0.704, 0.696)).toBe("same");
  expect(habitTrend(0.5, null)).toBeNull();
  expect(habitTrend(null, 0.5)).toBeNull();
});

it("agrupa na ordem foco, atenção, em dia e sem dados, omitindo grupos vazios", () => {
  const row = (id: string, rate: number | null) =>
    ({ habit: habit(id), rate, completed: 0, eligible: 0, previousRate: null, streak: 0 }) as HabitRowStatistics;
  const groups = groupHabitRows([row("a", 0.9), row("b", null), row("c", 0.3), row("d", 0.1), row("e", 0.85)]);
  expect(groups.map(({ status, rows }) => [status, rows.map(({ habit }) => habit.id)])).toEqual([
    ["focus", ["d", "c"]],
    ["onTrack", ["e", "a"]],
    ["noData", ["b"]],
  ]);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/lib/habitStatistics.test.ts`
Expected: FAIL, as funções não são exportadas.

- [ ] **Step 3: Implementar as três funções em `habitStatistics.ts`.** Arredonde com `Math.round(rate * 100)` nas duas funções, para concordar com `Intl.NumberFormat(..., { maximumFractionDigits: 0 })` da tela.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/lib/habitStatistics.test.ts`
Expected: PASS (inclusive os testes antigos do arquivo).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/habitStatistics.ts frontend/src/lib/habitStatistics.test.ts
git commit -m "feat: classifica hábitos por situação e tendência nas estatísticas"
```

### Task 2: Cartão de resumo com tendência

**Files:**
- Modify: `frontend/src/components/HabitStatistics.tsx`
- Test: `frontend/src/components/Habits.test.tsx`

**Interfaces:**
- Consumes: `habitTrend`, `HabitTrend` (Task 1).
- Produces (no mesmo arquivo, usado pela Task 3): `function HabitTrendLabel({ rate, previousRate }: { rate: number; previousRate: number | null })`, que desenha o ícone (`ArrowUp` / `ArrowDown` / `Equal` do lucide, `aria-hidden`) + "antes X%" visível. O texto acessível (`sr-only`) é "subiu de 70% para 80%", "caiu de 65% para 50%" ou "igual ao período anterior, 30%". Com `previousRate === null`, só "sem comparação".

- [ ] **Step 1: Escrever o teste que falha** em `Habits.test.tsx`: `it("resume o período no topo e compara com o período anterior", …)`. Monte o cenário: um hábito criado há 20 dias, marcado em 5 dos últimos 7 dias e em 2 dos 7 anteriores. Em "7 dias", localize o cartão por `host.querySelector('[aria-labelledby="habit-summary"]')` e verifique:
  - `textContent` contém `"71%"`, `"nos últimos 7 dias"` e `"antes 29%"`;
  - contém `"subiu de 29% para 71%"` (sr-only);
  - não existe mais o texto `"Total no período"`.

  Acrescente `it("descreve o período personalizado sem falar em últimos dias", …)`: aplique um intervalo pelo "Escolher período" (copie o fluxo do teste existente `"aplica um intervalo personalizado…"`) e verifique que o cartão contém `"no período escolhido"` e não contém `"últimos"`. Se o hábito foi criado dentro do intervalo, o cartão contém `"sem comparação"`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: FAIL, porque o cartão `habit-summary` não existe.

- [ ] **Step 3: Implementar.** Logo abaixo do `<header>`, quando `stats.rate !== null`, adicione um `<section aria-labelledby="habit-summary">` num `Card`, com:
  - a porcentagem grande (`text-4xl font-extrabold tabular-nums`);
  - um `h2 id="habit-summary"` com "dos hábitos cumpridos nos últimos {period} dias" (period numérico) ou "dos hábitos cumpridos no período escolhido";
  - `HabitTrendLabel` com `stats.rate` e `stats.previousRate`.

  Remova o rodapé "Total no período" do `Card` da lista. Mantenha a nota "O total de dias inclui hoje.".

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: PASS nos testes novos. Os antigos que leem o rodapé, se houver, devem ser ajustados para o cartão.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/HabitStatistics.tsx frontend/src/components/Habits.test.tsx
git commit -m "feat: resumo do período com tendência nas estatísticas de hábitos"
```

### Task 3: Lista agrupada por situação, com barra e tendência por linha

**Files:**
- Modify: `frontend/src/components/HabitStatistics.tsx` (`HabitStatistics`, `HabitReportRow`)
- Test: `frontend/src/components/Habits.test.tsx` (atualizar `"mostra o progresso de cada hábito e abre somente os detalhes do hábito escolhido"`)

**Interfaces:**
- Consumes: `groupHabitRows`, `habitStatus`, `HabitStatus` (Task 1); `HabitTrendLabel` (Task 2); `Progress` de `@/components/ui/progress`.

Textos e cores dos grupos (constante `statusCopy: Record<HabitStatus, { title: string; hint: string; bar: string }>`):

| status | title | hint | bar (classe do indicador) |
|---|---|---|---|
| focus | Precisa de foco | abaixo de 50% | `bg-destructive` |
| attention | Atenção | 50% a 79% | `bg-warning` |
| onTrack | Em dia | 80% ou mais | `bg-success` |
| noData | Sem dados no período | — | — |

- [ ] **Step 1: Atualizar o teste existente para o novo desenho.** Com o mesmo cenário (Ler 1 de 7, Caminhar 1 de 2, Dormir cedo sem dados), em "7 dias":
  - os títulos de grupo (`h3`) aparecem nesta ordem: `["Precisa de foco", "Atenção", "Sem dados no período"]`;
  - o botão de "Ler" contém `"14%"` e o de "Caminhar" contém `"50%"` e `"sem comparação"`;
  - a barra de "Ler" (`[data-slot="progress"]` dentro do `li`) tem `aria-valuenow="14"`;
  - "Dormir cedo" fica dentro do grupo "Sem dados no período" e não tem barra;
  - ao abrir "Ler", os detalhes contêm `"1 de 7 dias"` e as mesmas datas `<time>` de hoje; ao abrir "Caminhar", os detalhes de "Ler" ficam `hidden`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: FAIL nos títulos de grupo e na barra.

- [ ] **Step 3: Implementar.**
  - Troque `rows` ordenado pelo resultado de `groupHabitRows(stats.habits)`. Desenhe cada grupo como `<section>` com `h3` (título em `text-foreground`, hint em `text-muted-foreground`) e o `Card` + `ul` atual. Remova a legenda "Menor taxa de conclusão primeiro".
  - `HabitReportRow`: à direita do nome, mostre `Progress` (`value={Math.round(rate * 100)}`, largura fixa `w-20 sm:w-32`, indicador com a classe de `statusCopy[habitStatus(rate)].bar` via `[&_[data-slot=progress-indicator]]:…`, trilho `bg-muted` sempre visível), a porcentagem em negrito e `HabitTrendLabel`. A sequência continua abaixo do nome, com o ícone `Flame` como em `Habits.tsx`.
  - Os detalhes trocam "Período anterior" por "Dias cumpridos": "{completed} de {eligible} dias". "Últimos dias concluídos" fica como está.
  - No celular (< `sm`), barra e tendência descem para uma segunda linha sob o nome, para o nome não ser espremido.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm --prefix frontend exec vitest run src/components/Habits.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/HabitStatistics.tsx frontend/src/components/Habits.test.tsx
git commit -m "feat: agrupa hábitos por situação com barra e tendência nas estatísticas"
```

### Task 4: Verificação completa e conferência visual

- [ ] **Step 1:** Da raiz: `npm run lint && npm run typecheck && npm test && npm run build`. Expected: tudo verde.
- [ ] **Step 2:** `npm run dev` e abra Hábitos > Estatísticas com hábitos nos três grupos. Confira, nos temas claro e escuro, em 375 px e em desktop: barras visíveis contra o fundo (contraste ≥ 3:1), nomes longos quebrando sem empurrar a barra, 90 dias e período personalizado.
- [ ] **Step 3:** Se a conferência pedir ajuste, faça o commit com `fix: …`.
