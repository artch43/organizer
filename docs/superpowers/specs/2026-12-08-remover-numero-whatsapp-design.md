# Remover o número do WhatsApp — design

**Data:** 2026-12-08 · **Tamanho:** mudança pequena

## Intenção

Nas Configurações, a pessoa pode remover o número de WhatsApp dela. A partir desse momento o número
não recebe mais nenhum aviso — nem os que já estavam agendados. Os alarmes que estavam marcados como
WhatsApp continuam valendo e passam a chegar por e-mail.

## Objetivos

- Botão **Remover número** no card "Número do WhatsApp" das Configurações, ao lado de "Trocar número".
- Confirmação antes de remover: "Os alarmes marcados como WhatsApp vão passar a chegar no seu e-mail."
- Garantia no servidor: assim que as configurações chegam ao banco sem o número, nenhum aviso
  pendente continua apontando para ele.

## Não-objetivos

- Não muda o canal salvo em cada evento/tarefa (`alertChannel` continua "whatsapp"); se a pessoa
  cadastrar um número de novo, esses alarmes voltam ao WhatsApp sozinhos.
- Avisos já enviados (histórico) não são alterados.
- O seletor de alarme do evento/tarefa (`AlertPicker`) não ganha o botão de remover; isso fica só nas Configurações.

## Anti-objetivos

- Um lembrete sumir sem a pessoa perceber (por isso cai para e-mail, não fica em silêncio).
- Uma mensagem chegar no número depois de removido, mesmo se o app fechar no meio da sincronização.

## Abordagens consideradas

1. **Gatilho no banco ao salvar as configurações** — *escolhida.* Converte os avisos pendentes em
   e-mail e apaga o número deles na hora. Dados fiéis, contagem de limites certa, função de envio intacta,
   número some do sistema.
2. **Checar na hora do envio** (`due_reminders`) — o número fica guardado até o disparo e a contagem
   por canal fica registrada errado.
3. **Só no aparelho** (reescrita que já existe em `sync.ts`) — se o app fechar no meio, o aviso ainda
   vai para o WhatsApp.

## Design

**Frontend** (`AlertPicker.tsx` → `WhatsAppNumber`, usado em `Settings.tsx`):
- Prop nova (ex.: `removable`) para mostrar "Remover número" só nas Configurações.
- Confirmação com o `alert-dialog` já existente; ao confirmar, `delete w.settings.whatsapp` via `mut`.
- O fluxo de sincronização atual já percebe a mudança (`alertsKey`) e reescreve os avisos como e-mail
  (`wantedReminders` cai para e-mail sem número). Nenhuma mudança necessária em `sync.ts`.
- Depois de remover, o card volta a mostrar o campo vazio para cadastrar um número.

**Banco** (migração nova `013_whatsapp_remove.sql`, também em `setup.sql` e `verify.sql`):
- Gatilho `after insert or update` em `public.records`, só para `kind = 'settings'` e `id = 'main'`.
- Regra: o número atual é `data ->> 'whatsapp'` (nulo se a linha estiver apagada). Todo aviso pendente
  (`sent_at is null`) da pessoa com `channel = 'whatsapp'` cujo `phone` seja diferente do número atual
  vira `channel = 'email', phone = null`.
- Isso cobre também a troca de número (o app depois reinsere com o número novo) sem caso especial.
- `security definer`, `search_path` fixo, `revoke` de public/anon/authenticated, no estilo da 008/009.

**Testes:**
- `db.test.sql`: remover o número converte os pendentes para e-mail; avisos já enviados não mudam;
  avisos de outra pessoa não mudam; manter o mesmo número não mexe em nada.
- Teste de componente: "Remover número" pede confirmação e, confirmado, apaga `settings.whatsapp`.

## Fica a critério de quem implementar

Textos exatos do botão/diálogo (seguindo o tom do app), nome do gatilho, onde exatamente o botão fica no layout.
