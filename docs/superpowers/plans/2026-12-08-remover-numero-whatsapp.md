# Remover o número do WhatsApp — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pessoa remove o número de WhatsApp nas Configurações; os avisos pendentes deixam de ir para ele e passam a chegar por e-mail.

**Architecture:** No app, `WhatsAppNumber` ganha um "Remover número" com confirmação, que apaga `settings.whatsapp`; a sincronização existente reescreve os avisos como e-mail. No banco, a migração 013 adiciona um gatilho em `public.records` (settings/main) que converte em e-mail todo aviso pendente de WhatsApp cujo número não é mais o da conta — a garantia mesmo se o app fechar no meio.

**Tech Stack:** React + Zustand (`useStore`), shadcn `alert-dialog`, Vitest (jsdom); Supabase/Postgres (plpgsql), testes em `backend/supabase/tests/db.test.sql`.

**Spec:** `docs/superpowers/specs/2026-12-08-remover-numero-whatsapp-design.md`

## Global Constraints

- Textos da interface em português do Brasil, no tom do app.
- Texto da confirmação (fixado no spec): "Os alarmes marcados como WhatsApp vão passar a chegar no seu e-mail."
- O botão de remover aparece só nas Configurações, não no `AlertPicker` de eventos/tarefas.
- O `alertChannel` de eventos/tarefas não é alterado.
- Avisos já enviados (`sent_at is not null`) nunca são alterados.
- Funções novas do banco: `security definer`, `set search_path = public`, `revoke all ... from public, anon, authenticated` (o `verify.sql` exige isso).
- Depois de criar a migração, `setup.sql` é regerado por `bash backend/supabase/build-setup.sh` (o CI confere com `--check`).
- Não há Postgres nem Docker nesta máquina: `tests/run-db-tests.sh` roda no CI (job "backend"). Localmente, só a parte do frontend é verificável.

## Review Focus

- Settings apagada (`deleted_at` preenchido) ou sem a chave `whatsapp`: conta como "sem número" → pendentes viram e-mail.
- Salvar as configurações sem mexer no número (ex.: trocar o tema) não pode alterar nenhum aviso.
- Avisos de outra pessoa com o mesmo número nunca são tocados.
- Cancelar a confirmação mantém o número.
- O upsert do app (`insert ... on conflict do update`) dispara o gatilho tanto na criação quanto na atualização.

---

### Task 1: Gatilho no banco (migração 013)

**Files:**
- Create: `backend/supabase/migrations/013_whatsapp_remove.sql`
- Modify: `backend/supabase/setup.sql` (regerado), `backend/supabase/verify.sql` (cabeçalho "001 to 013" + uma linha de trigger)
- Test: `backend/supabase/tests/db.test.sql` (seção nova após "reminders: only confirmed e-mails…")

**Interfaces:**
- Produces: função `public.reminders_follow_whatsapp()` (trigger, retorna `trigger`) e gatilho `records_whatsapp_follow` `after insert or update on public.records for each row`.

- [ ] **Step 1: Escrever os testes do banco** — seção `-- ---------- removing the WhatsApp number turns pending WhatsApp reminders into e-mail ----------`. Montagem (como superusuário, sem `set role`):
  - settings de A: `insert into public.records (user_id, kind, id, data) values (A, 'settings', 'main', '{"whatsapp":"+5511987654321"}') on conflict (user_id, kind, id) do update set data = excluded.data, deleted_at = null;`
  - settings de B com o mesmo número.
  - reminders: A pendente whatsapp (`event_id 'wa-pend'`), A enviado whatsapp (`'wa-sent'`, `sent_at = now()`), B pendente whatsapp (`'wa-b'`), todos com `channel 'whatsapp', phone '+5511987654321'`, `send_at = now() + interval '1 hour'`.
  - Checagens com `pg_temp.ok`:
    - `'same number keeps WhatsApp reminders'`: após `update records set data = data || '{"theme":"dark"}'` em A, `wa-pend` continua `channel = 'whatsapp'`.
    - `'removed number turns pending into e-mail'`: após `update records set data = data - 'whatsapp'` em A, `wa-pend` tem `channel = 'email' and phone is null`.
    - `'sent reminders keep their channel'`: `wa-sent` continua `whatsapp` com o número.
    - `'other people untouched'`: `wa-b` continua `whatsapp`.
    - `'deleted settings count as no number'`: reinsere um pendente de B, `update records set deleted_at = now()` nos settings de B → vira e-mail.
  - Limpar no fim: `delete from public.reminders where event_id like 'wa-%'` e os settings criados, para não afetar seções seguintes.

- [ ] **Step 2: Criar `013_whatsapp_remove.sql`** — cabeçalho no estilo das outras migrações (comentário em inglês, `begin; … commit;`). A função faz, quando `new.kind = 'settings' and new.id = 'main'`:

```sql
update public.reminders
   set channel = 'email', phone = null
 where user_id = new.user_id and sent_at is null and channel = 'whatsapp'
   and phone is distinct from (case when new.deleted_at is null then new.data ->> 'whatsapp' end);
```

  O gatilho usa `when (new.kind = 'settings' and new.id = 'main')`. Use `drop trigger if exists` antes do `create trigger` (tem que poder rodar duas vezes). Revogue a função de public/anon/authenticated.

- [ ] **Step 3: Regerar e conferir** — `bash backend/supabase/build-setup.sh`, depois `bash backend/supabase/build-setup.sh --check` → `setup.sql is up to date`. Em `verify.sql`, troque "001 to 012" por "001 to 013" e adicione `('triggers', 'records_whatsapp_follow (013)', exists (select 1 from pg_trigger where tgname = 'records_whatsapp_follow')),`.

- [ ] **Step 4: Commit** — `feat: banco converte avisos de WhatsApp em e-mail quando o número sai`. (Os testes do banco rodam no CI.)

### Task 2: Botão "Remover número" nas Configurações

**Files:**
- Modify: `frontend/src/components/calendar/AlertPicker.tsx` (`WhatsAppNumber`, ~linha 139)
- Modify: `frontend/src/components/Settings.tsx:232`
- Create: `frontend/src/components/calendar/WhatsAppNumber.test.tsx`

**Interfaces:**
- Produces: `WhatsAppNumber({ phone, removable }: { phone?: string; removable?: boolean })`. Settings passa `removable`; `AlertPicker` não.

- [ ] **Step 1: Escrever os testes** (jsdom, mesmo padrão de montagem de `Habits.test.tsx`: `createRoot`, `act`, `IS_REACT_ACT_ENVIRONMENT`):
  - `"Remover número pede confirmação e apaga o número"`: com `ws.settings.whatsapp = "+5511987654321"`, renderiza `<WhatsAppNumber phone="+5511987654321" removable />`, clica no botão "Remover número", o diálogo mostra "Os alarmes marcados como WhatsApp vão passar a chegar no seu e-mail.", clica em "Remover" → `useStore.getState().ws.settings` não tem a propriedade `whatsapp`.
  - `"Cancelar mantém o número"`: mesmo fluxo, clica em "Cancelar" → `settings.whatsapp === "+5511987654321"`.
  - `"sem removable não há botão de remover"`: nenhum botão com o texto "Remover número".

- [ ] **Step 2: Rodar e ver falhar** — `npm --prefix frontend test -- WhatsAppNumber` → FAIL (botão não existe).

- [ ] **Step 3: Implementar** — em `WhatsAppNumber`, no modo de leitura (`!editing && phone`), se `removable`, um segundo link-botão "Remover número" (mesmo estilo de "Trocar número") que abre um `AlertDialog` (título "Remover o número do WhatsApp?", descrição com o texto fixo, ações "Cancelar" / "Remover"). Confirmar: `useStore.getState().mut((w) => { delete w.settings.whatsapp; })`, `setV("")`, `setEditing(true)` e um toast curto (`celebrate` ou `toast`, à escolha) dizendo que os avisos vão por e-mail. Em `Settings.tsx`, passar `removable`.

- [ ] **Step 4: Rodar e ver passar** — `npm --prefix frontend test -- WhatsAppNumber` → PASS. Depois a suíte e as checagens do CI: `npm --prefix frontend test`, `npm --prefix frontend run lint`, `npm --prefix frontend run typecheck` → tudo verde.

- [ ] **Step 5: Commit** — `feat: remover o número do WhatsApp nas Configurações`.
