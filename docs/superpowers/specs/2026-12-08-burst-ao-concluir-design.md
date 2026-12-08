# Burst de pixels ao concluir — Design

Data: 2026-12-08. Decidido em sessão de perguntas com o Arthur.

## Objetivo

Uma pequena comemoração visual (o `pixelBurst` que já existe em `frontend/src/lib/pixelBurst.ts`) sempre que a pessoa conclui uma tarefa ou completa um hábito no dia.

## Decisões

1. **Animação:** reaproveitar `pixelBurst(x, y)` sem mudar tamanho, cores nem duração (22 pixels). Ele já não faz nada com `prefers-reduced-motion: reduce`. Sem opção nova em Aparência.
2. **Tarefas:** toda conclusão feita pela pessoa dispara o burst, inclusive de tarefas atrasadas ou de outro dia. "Concluir" = o status passa de um grupo que não é `done` para o grupo `done`.
   - **Não** dispara: reabrir (done → todo), o "Desfazer" do aviso, mudanças que chegam pela sincronização, trocar entre duas opções que já são `done`.
   - Por isso o disparo fica em cada tela onde a pessoa conclui, nunca dentro de `setProp`/store genérico.
3. **Última tarefa do dia:** mesmo burst das outras; o mascote comemora e o aviso «Tudo feito por hoje!» continuam como hoje.
4. **Hábitos:** dispara quando a marcação é de **hoje**, o número de marcações sobe e atinge a meta do dia (`dailyTarget`, 1 para hábitos simples). Marcações intermediárias (1/3, 2/3), desmarcar e marcar dias passados no histórico **não** disparam. Vale no Início e na página Hábitos.
5. **Origem:** em cliques (caixinha, botão, seletor de status) o burst sai do controle focado (`focusPoint()`). No arraste do quadro (mouse ou toque) sai do ponto onde o cartão foi solto (`clientX`/`clientY` do evento de drop).
6. **Entrega em dois commits** para o Arthur comparar no localhost:
   - **A:** Início (caixinha da tarefa) + hábitos (store `toggleHabit`).
   - **B:** quadro (arraste e seletor no cartão), tabela e painel da tarefa.
   Se ele preferir "só no Início", o commit B é revertido. Hábitos ficam no A de qualquer forma.

## Fora do escopo

- Interruptor para desligar a animação.
- Mudar o visual do `pixelBurst`.
- Metas semanais de hábitos.
