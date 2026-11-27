# Relatório técnico — Alerta Evasão v7

## 1. Problema e recorte

Sinais de afastamento de estudantes no AVA costumam ser percebidos tarde. O recorte desta versão é uma **tarefa central**: para uma turma e duas semanas completas, transformar eventos do AVA em uma **sugestão de apoio explicável** que um responsável revisa antes de qualquer contato.

A v7 amplia o recorte para que **nenhum aluno fique sem apoio entre uma revisão e outra**: o que é apenas informativo (prazo, margem de faltas, retomada) sai sozinho em envio simulado; o que exige julgamento continua passando por uma pessoa; e todo contato é acompanhado até haver reação ou o caso subir um degrau.

- **Entrada:** eventos do AVA (id, aluno pseudonimizado, disciplina, data, tipo, atividade), log diário da coleta, atividades previstas.
- **Saída:** estado por aluno e disciplina (`sem_sinal`, `revisar`, `incompleto`) com período, motivos, qualidade da coleta e pendências; sugestão na fila de revisão; decisão registrada.
- **Critério de conclusão (Dado / Quando / Então):**
  - *Dado* um aluno com histórico conhecido e coleta completa nas duas semanas,
  - *quando* a atividade cai para 50% ou menos (base ≥ 5) ou existe atividade vencida sem entrega,
  - *então* surge uma sugestão com período e motivos, que só muda de estado quando um responsável aceita, ajusta ou descarta;
  - *e quando* o histórico ou a coleta são desconhecidos, *então* o estado é "dados incompletos" e nenhuma sugestão de AVA é criada.

## 2. Método

- **Dados:** turma sintética (30 alunos, 6 disciplinas, 72 atividades), eventos gerados de forma determinística a partir de hábitos de estudo por perfil, com duas falhas de coleta configuradas e 3% de reexportação duplicada.
- **Testes automatizados:** `node --test` em pasta temporária. Matriz de cenários da Aula 09 (normal, fronteira, inválido, sequência) mapeada em `docs/evidencias.csv` (T01–T21).
- **Regressão:** `npm run check:all` (testes, consistência da base e integração Python).
- **IA (v7):** regressão logística própria (`ml.js`) para (1) risco de queda nas próximas 2 semanas, com validação temporal, e (2) chance de aceite das sugestões; K-Means + PCA (scikit-learn) para perfis, agora com cotovelo, silhouette por aluno e cargas do PCA.
- **Efeito do contato:** simulado e modesto (+0,25 na regularidade de estudo por até 6 dias), só para o acompanhamento ter o que medir; não é evidência de eficácia real.

## 3. Resultados (execução registrada no commit indicado em `evidencias.csv`)

| Verificação | Resultado |
|---|---|
| `npm test` | 49 de 49 testes aprovados (T01–T37 + unitários) |
| `npm run check:data` | base válida: 30 alunos, 6 disciplinas, 180 matrículas, 15 RAs, 72 atividades |
| `npm run check:ai` | K-Means com 5 grupos para 30 alunos e projeção PCA válida (silhouette ≈ 0,49 neste ambiente) |
| Semestre avançado semana a semana (v6) | ~340 sugestões, todas aguardando revisão |
| Semestre avançado semana a semana (v7, sem nenhuma decisão humana) | 211 contatos automáticos (182 lembretes de prazo); 31 sugestões pendentes no fim, 354 consolidadas; 58 escalonamentos; 71% dos acompanhamentos encerrados com reação (lembrete de prazo: 68% com entrega em mediana de 1,5 dia) |
| Previsão de queda | Validação cruzada por aluno: AUC 0,76 em 18/05 e 0,82 no fim do semestre. Validação temporal no fim: AUC 0,88 (1.185 exemplos, 87 quedas); em 18/05 é inconclusiva (só 4 quedas no período de teste). O modelo só passa a treinar a partir de 04/05, quando há 5 semanas comparáveis |
| Equidade (sugestões por aluno, fim do semestre) | razão 0,80 (trabalha × não trabalha) e 0,71 (forma de ingresso) — a segunda abaixo do limiar 0,8, com grupos pequenos e dados sintéticos |

Comportamentos observados na demonstração (base restaurada, data 18/05/2026):

- Ana Ribeiro: de 7–9 eventos por disciplina (04/05–10/05) para 0 (11/05–17/05) → "queda de atividade" em 5 disciplinas; "Descoberta da Computação" fica "dados incompletos" porque a turma inteira não teve eventos na semana anterior.
- Semanas 23/03–29/03: coleta com 5 de 7 dias → todas as análises que dependem dela ficam "dados incompletos".

Esses números descrevem **dados fictícios** e não medem a capacidade de prever evasão real.

## 4. Validação com usuários (Aula 10) — pendente

As sessões de observação **ainda não foram realizadas**; nada nesta seção é resultado. Protocolo sugerido:

| Item | Definição |
|---|---|
| Tarefa | Examinar uma sugestão de apoio, conferir seus motivos e registrar uma decisão |
| Cenários | Duas semanas com histórico completo (Ana, 18/05) e um com coleta incompleta (qualquer aluno, 30/03) |
| Resultado esperado | Decisão registrada; o participante diz de onde vêm os números e distingue baixa atividade de dado ausente |
| Limite de tempo | 5 minutos por cenário |
| Evidência | Decisão consultável em "Decididas"; anotação do caminho percorrido, dúvidas e ajudas |
| Participante | Colega de outra equipe (oficina); depois, se possível, um tutor |

Registro por sessão: participante (sem nome), cenário, tempo, ajudas dadas, dúvidas, estado final, achado. Com uma única sessão, apresentar a contagem e evitar generalizações.

## 5. Limitações conhecidas

| Limitação | Impacto | Responsável | Próximo passo |
|---|---|---|---|
| Dados sintéticos | Não indica desempenho real | Equipe | Exportação autorizada e pseudonimizada |
| Corte de 50% e base mínima 5 são didáticos | Falsos sinais ou sinais perdidos | Equipe + docente | Calibrar com decisões aceitas/descartadas |
| Envio simulado; efeito do lembrete simulado | A taxa de reação não mede eficácia real | Equipe | Piloto com canal real e grupo de comparação |
| Previsão treinada com a própria turma sintética | AUC instável no início do semestre | Equipe | Treinar com semestres anteriores reais |
| Atributos de equidade sintéticos | Método demonstrado, sem conclusão real | Equipe | Usar dados institucionais com autorização |
| JSON local, um processo | Sem garantia entre processos | Equipe | Banco com transação |
| Falhas de coleta configuradas manualmente | Não cobre todos os tipos de falha | Miguel | Conferir com a equipe do AVA |
| Fila grande se o semestre inteiro for simulado | Resolvido na v7: substituição, prioridade, lote e agrupamento | — | Medir o tempo de revisão com tutores |

## 6. Backlog

Ver `docs/roadmap.md`.
