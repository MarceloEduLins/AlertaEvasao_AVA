# Regras de negócio — v7

## Referências do protótipo

- Média acadêmica de referência: **7,0**.
- Presença mínima configurada na turma demonstrativa: **75%**.
- Os valores são configuráveis/evolutivos e os dados da turma são sintéticos.

## Frequência

A margem usa a carga total prevista da disciplina:

`faltas permitidas - faltas registradas = faltas restantes`

- mais de 5 faltas restantes: normal;
- 3 a 5: lembrete;
- 1 a 2: atenção;
- 0 ou margem negativa: crítico.

Uma mesma faixa só gera sugestão uma vez por disciplina.

## Desempenho

Cada RA pode ter componentes e pesos diferentes.

- nota >= 7,0: sem sugestão de desempenho;
- 6,0–6,9: lembrete preventivo;
- 5,0–5,9: atenção;
- abaixo de 5,0: crítico.

O sistema também mostra o componente mais fraco da RA (por exemplo, prova ou projeto).

## AVA

- 0–3 dias sem acesso: normal;
- 4–7 dias: observar no painel;
- 8–14 dias: atenção;
- 15+ dias: crítico.

O sinal de inatividade no AVA é geral por aluno e usa como contexto a disciplina com mais pendências.

## Atividade semanal no AVA (v6)

Detalhes completos em `docs/contrato_dados.md`.

- semana = segunda a domingo; comparação das **duas últimas semanas completas**;
- eventos contados uma vez por ID; dois eventos no mesmo dia = 2 eventos e 1 dia ativo;
- **queda de atividade**: semana anterior com ao menos 5 eventos e semana atual com no máximo 50% deles;
- **atividade pendente**: prazo vencido (até 21 dias) sem entrega;
- semana fora do semestre, antes do histórico do aluno, com coleta incompleta ou com a turma sem eventos na disciplina → **dados incompletos**, sem sugestão automática.

## Níveis de autonomia (v7)

| Nível | Categorias | Envio |
|---|---|---|
| Informativo | lembrete de prazo, lembrete de frequência (3 a 5 faltas restantes) | automático, se a categoria estiver liberada e o aluno aceitar |
| Incentivo | retomada da atividade no AVA | automático, nas mesmas condições |
| Atenção | frequência (1–2 faltas), RA abaixo de 7, inatividade 8–14 dias, sinal semanal do AVA, risco previsto, escalonamento | revisão da tutoria (pode ser liberada por categoria, exceto escalonamento e resumo) |
| Crítico | qualquer sinal em nível crítico; contato humano após mensagem sem reação | revisão + contato humano; nunca automático, nunca em lote |
| Coordenação | contato humano sem reação | encaminhamento à coordenação; nunca automático |

Envios são **simulados** (agendados e registrados). Vários sinais para revisão no mesmo avanço viram uma sugestão-resumo; vários automáticos da mesma categoria viram um envio.

## Lembretes de prazo (v7)

- saem `reminderLeadDays` (padrão 2) dias antes do prazo; se cair no fim de semana e o aluno não aceitar fim de semana, saem na sexta;
- só para quem não entregou e não abriu material da disciplina desde que a atividade abriu (6 dias antes do prazo);
- várias atividades no mesmo dia viram um único lembrete; cada atividade é lembrada uma vez.

## Retomada e risco previsto (v7)

- **retomada**: total de eventos da semana ≥ 8 e ≥ 2× a semana anterior, para quem teve contato de atenção ou crítico nos últimos 28 dias;
- **risco previsto**: probabilidade de queda ≥ `riskSuggestionThreshold` (padrão 0,5), no máximo uma vez a cada 14 dias. Para o aluno, a mensagem nunca mostra a probabilidade.

## Agenda de envio (v7)

- canal e horário (manhã 09:30, tarde 14:00, noite 19:30) escolhidos pelo aluno;
- horário dentro do silêncio (21:00–08:00) vai para o fim da janela;
- fim de semana adiado para segunda, salvo preferência do aluno;
- aluno que recusou mensagens automáticas não recebe nenhuma; casos de atenção e críticos continuam indo para a tutoria.

## Acompanhamento e escalonamento (v7)

- todo envio automático, toda sugestão aprovada e todo contato humano abrem um acompanhamento de `followUpDays` (padrão 7) dias;
- **reação**: lembrete de prazo → entrega da atividade; contato sobre frequência ou nota → atividade na disciplina; demais → qualquer evento no AVA;
- sem reação, cria-se uma sugestão no degrau seguinte: 1 lembrete → 2 tutoria → 3 contato humano → 4 coordenação.

## Revisão humana (v6, mantida)

Toda sugestão fica "aguardando revisão" até um responsável **aceitar**, **ajustar** (texto final registrado) ou **descartar** (motivo obrigatório). A decisão não pode ser sobrescrita. Na v7: aceitar uma sugestão de atenção agenda o envio simulado; aceitar um caso crítico registra o contato humano; uma sugestão substituída por outra mais nova não pode mais ser decidida (409).

## Fila de revisão (v7)

- prioridade = nível (coordenação 100, crítico 80, atenção 50) + risco previsto × 30 + 15 se veio de escalonamento + dias na fila (até 10);
- uma nova sugestão substitui as pendentes do mesmo aluno com nível igual ou menor e herda até 5 motivos dos últimos 21 dias;
- decisão em lote: aceitar ou descartar várias de uma vez (casos críticos não);
- resumo da tutoria toda segunda-feira.

## Anti-spam

- a mesma faixa de frequência não é repetida;
- a mesma faixa de AVA não é repetida;
- cada resultado de RA pode gerar um novo aviso porque é um evento acadêmico novo;
- se vários sinais novos aparecem no mesmo avanço do calendário, eles são reunidos em **uma única sugestão-resumo**;
- lembretes e avisos de atenção respeitam **intervalo mínimo de 5 dias** desde a última sugestão do aluno; situações críticas entram na fila imediatamente;
- uma nova sugestão só surge quando existe um novo resultado, mudança de faixa ou novo sinal semanal.

## Score de atenção

O score combina frequência, desempenho, AVA e pendências. A presença de múltiplos fatores simultâneos adiciona peso ao score, tornando o sistema mais rigoroso quando a dificuldade aparece em mais de uma dimensão.
