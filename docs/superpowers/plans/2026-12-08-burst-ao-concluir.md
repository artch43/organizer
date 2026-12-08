# Burst de pixels ao concluir — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Disparar o `pixelBurst` existente sempre que a pessoa concluir uma tarefa (todas as telas) ou completar um hábito hoje.

**Architecture:** Nenhum componente novo. `pixelBurst(x, y)` e `focusPoint()` de `frontend/src/lib/pixelBurst.ts` são chamados nos pontos onde a pessoa conclui. Para tarefas, "concluir" é decidido **antes** de aplicar a mudança, pelo grupo da opção de status escolhida (`withMotion` aplica a mudança dentro de uma view transition, um frame depois, então ler o estado logo após não é confiável). Um helper puro pequeno evita repetir essa regra em quatro telas.

**Tech Stack:** React 19 + TypeScript, zustand + immer, Vitest + jsdom + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-08-burst-ao-concluir-design.md`

## Global Constraints

- Reaproveitar `pixelBurst` sem mudar tamanho (22), cores, duração nem a checagem de `prefers-reduced-motion`.
- Tarefa: dispara só na transição de um grupo diferente de `done` para o grupo `done`, por ação da pessoa. Nunca em reabrir, no "Desfazer", em sincronização, ou entre duas opções `done`. Não colocar o disparo em `setProp` nem em nenhum caminho genérico do store usado pela sincronização.
- Hábito: dispara só quando `day === today()`, as marcações sobem e passam a ser `>= dailyTarget` (1 se ausente). Nunca em marcações intermediárias, desmarcar ou dias passados.
- Última tarefa do dia: mascote (`celebrate(..., "comemora", ...)`) e aviso «Tudo feito por hoje!» continuam iguais.
- Origem: cliques → `focusPoint()`; drop no quadro → `e.clientX, e.clientY` do evento de drop.
- Texto da interface (se houver) em português do Brasil. Comentários de código em inglês, como no resto do projeto.
- Testes mockam `@/lib/pixelBurst` com `vi.mock` e verificam chamadas; não testar o DOM do burst.
- Antes de cada commit, da raiz do repositório: `npm run lint && npm run typecheck && npm test`.
- Cada task é exatamente um commit (o Arthur pode reverter o commit da Task 2 sozinho).

## Review Focus

1. **Hábito de 3 vezes:** 1ª e 2ª marcação não disparam; a 3ª dispara; a 4ª toque (que volta o ciclo) não dispara.
2. **Hábito marcado em dia passado** (histórico) não dispara, mesmo atingindo a meta.
3. **Tarefa reaberta e Desfazer** não disparam.
4. **Drop no quadro dentro da mesma coluna `done`**, ou só reordenando, não dispara.
5. **Commit B independente:** reverter o commit da Task 2 deixa o Início e os hábitos funcionando (o helper usado pela Task 2 deve nascer na Task 1 ou na própria Task 2, sem que a Task 1 dependa de algo criado só na Task 2).

---

### Task 1: Início e hábitos (commit A)

**Files:**
- Modify: `frontend/src/lib/pixelBurst.ts` (helper `completesTask`)
- Modify: `frontend/src/components/Home.tsx` (`toggleItemDone`, ~linha 1122)
- Modify: `frontend/src/store.ts` (`toggleHabit`, ~linha 814)
- Test: `frontend/src/lib/pixelBurst.test.ts` (novo), e testes de hábito/Início existentes ou novos (`frontend/src/components/HomeHabits.test.tsx`, `frontend/src/components/Habits.test.tsx`, ou um teste de store se já houver padrão)

- [ ] **Step 1: Helper puro `completesTask`.** Em `pixelBurst.ts`, exportar
  `completesTask(db: Db, item: Item, nextOptionId: string | null | undefined): boolean` — verdadeiro quando o item hoje **não** está no grupo `done` (`groupOf(db, item) !== "done"`) e a opção `nextOptionId` do status (`statusProp(db)`) pertence ao grupo `done`. Usar os tipos e helpers que já existem (`groupOf`, `statusProp` — localizar com grep em `src/lib/model.ts` / `src/store.ts`). Se importar de `store.ts` criar ciclo, colocar o helper junto de `groupOf`, em `lib/model.ts`, e importar de lá.
- [ ] **Step 2: Teste do helper** (`pixelBurst.test.ts` ou o teste de `model`): todo→done = true; done→todo = false; done→outra opção done = false; todo→doing = false; `nextOptionId` nulo/inexistente = false.
- [ ] **Step 3: Início.** Em `toggleItemDone`, quando a tarefa passa a concluída (`!wasDone`), chamar `pixelBurst(...focusPoint())` em **toda** conclusão, não só na última do dia. Manter `celebrate` com "checklist" / "comemora" exatamente como está. Reabrir continua sem burst.
- [ ] **Step 4: Hábitos.** Em `toggleHabit` (store), dentro do `if` que já existe (`day === today()` e marcações subiram), chamar `pixelBurst(...focusPoint())` somente se `marksOn(ws().habitLog, hid, day) >= dailyTargetOf(h)`. Isso cobre o botão «Marcar hoje» da página Hábitos, o bloco de hábitos do Início e o histórico (que só passa por esse `if` quando o dia é hoje).
- [ ] **Step 5: Testes de comportamento** com `vi.mock("@/lib/pixelBurst", ...)` (preservando `completesTask` real via `importActual` se necessário):
  - Início: concluir uma tarefa que não é a última do dia → `pixelBurst` chamado 1 vez; reabrir → não chamado.
  - Hábito simples hoje → chamado; hábito de 3 vezes: 1ª e 2ª → não, 3ª → sim; marcação em dia passado → não; desmarcar → não.
- [ ] **Step 6:** `npm run lint && npm run typecheck && npm test` da raiz; commit `feat: burst de pixels ao concluir tarefa no Início e ao completar hábito`.

### Task 2: Quadro, tabela e painel da tarefa (commit B)

**Files:**
- Modify: `frontend/src/components/tasks/Board.tsx` (drop: `finishDrop` ~linha 95 e `onDrop` ~linha 125; seletor de status do cartão ~linha 431)
- Modify: `frontend/src/components/tasks/TaskSheet.tsx` (seletor de status ~linha 95)
- Modify: o editor de status da tabela (`frontend/src/components/tasks/TaskTable.tsx` ou o componente de célula que ele usa — localizar onde o status é trocado na tabela)
- Test: testes novos/estendidos ao lado desses componentes, se houver padrão; senão um teste focado por caminho

Depende de: `completesTask` e `pixelBurst`/`focusPoint` (Task 1).

- [ ] **Step 1: Arraste no quadro.** No `onDrop` da coluna, antes de aplicar a mudança, verificar com `completesTask(db, item arrastado, o.id)`; se verdadeiro, chamar `pixelBurst(e.clientX, e.clientY)`. Reordenar na mesma coluna ou soltar numa coluna não-done não dispara. Funciona para toque também (o `touchDnd` gera eventos com `clientX/clientY`; conferir em `lib/touchDnd.ts`).
- [ ] **Step 2: Seletor de status no cartão** (`onValueChange` ~linha 431): se `completesTask(db, it, v)`, `pixelBurst(...focusPoint())`.
- [ ] **Step 3: Painel da tarefa** (`TaskSheet`, seletor de status): mesma regra.
- [ ] **Step 4: Tabela:** mesma regra no lugar onde a tabela troca o status.
- [ ] **Step 5: Testes** com `vi.mock("@/lib/pixelBurst", ...)`: pelo menos um por caminho viável em jsdom (seletor do painel e da tabela/cartão: escolher opção `done` → chamado; opção não-done → não). Para o drop, se simular drag-and-drop em jsdom for frágil, testar a decisão (via `completesTask`) e registrar no relatório por que o evento não foi simulado.
- [ ] **Step 6:** `npm run lint && npm run typecheck && npm test` da raiz; commit `feat: burst de pixels ao concluir tarefa no quadro, na tabela e no painel`.
