# Relatório final — Alerta Evasão v7

Projeto Transformador I · PUCPR · equipe 08 (Marcelo Eduardo Lins e Miguel Wihby) · trilha **"Alerta de evasão — decisão revisável"**

Versão avaliada: **7.0.0, tag `v7-final`** (o commit exato está no topo de `docs/execucao_registrada.md`). Todos os números deste relatório saem dessa versão e dessa base; o roteiro da apresentação (`docs/roteiro_demo.md`) usa os mesmos.

---

## 1. Problema e objetivo

**Problema.** No AVA, o afastamento de um aluno costuma ser percebido tarde, quando já faltam entregas e frequência. Ao mesmo tempo, um alerta automático mal feito pode tratar como "aluno parado" o que é só falha de coleta, ou mandar mensagem sem que ninguém tenha olhado o caso.

**Objetivo.** Para uma turma e duas semanas completas, transformar eventos do AVA em uma **sugestão de apoio explicável** que um responsável revisa antes de qualquer contato sobre o aluno, sem deixar o aluno sem lembrete entre uma revisão e outra.

**Critério observável de conclusão** (definido antes da execução e verificado pelos cenários T01–T39):

- *Dado* um aluno com histórico conhecido e coleta completa nas duas semanas, *quando* a atividade cai para 50% ou menos (base ≥ 5 eventos) ou há atividade vencida sem entrega, *então* surge uma sugestão com período e motivos, que só muda de estado quando um responsável **aceita, ajusta ou descarta**.
- *Quando* o histórico ou a coleta são desconhecidos, *então* o estado é **"dados incompletos"** e nenhuma sugestão de AVA é criada.
- Avisos puramente informativos (prazo, margem de faltas, retomada) saem sozinhos em **envio simulado**; casos críticos **nunca** saem sem contato humano registrado.

## 2. Solução

| Parte | O que faz | Onde |
|---|---|---|
| Agregados do AVA | Eventos únicos por aluno × disciplina × semana, rastreáveis aos eventos de origem; completude diária da coleta | `src/services/ava-rules.js`, `ava.service.js` |
| Sugestão revisável | Pendências por prazo, queda de atividade, ausência de histórico → `sem_sinal`, `revisar` ou `incompleto`, com motivos | `ava-rules.js` (`suggest`), `notification.service.js` |
| Revisão humana | Aceitar, ajustar ou descartar; a decisão é gravada uma vez e não é sobrescrita | `POST /api/notifications/:id/review` |
| Autonomia em níveis (v7) | Informativo/incentivo automáticos; atenção revisada; crítico e coordenação sempre humanos | `proactive.service.js`, `outreach.service.js` |
| Acompanhamento | Todo contato é acompanhado por 7 dias; sem reação, o caso sobe um degrau (lembrete → tutoria → contato humano → coordenação) | `outreach.service.js` |
| IA | Previsão de queda em 2 semanas (regressão logística própria), chance de aceite aprendida das decisões, perfis por K-Means + PCA, redator local e LLM opcional sem dados pessoais | `ml.js`, `risk-model`, `acceptance-model`, `profiles`, `writer` |
| Portal do aluno | Plano de 7 dias, assistente, grupos de estudo, preferências de canal/horário | `support.service.js`, `public/js/views-v7.js` |

**Decisão principal** (D9 em `docs/decisoes.md`): na v6 tudo passava por revisão, e a fila ficava grande demais para ser revisada. A v7 separa o que é **informação** (sai sozinho) do que exige **julgamento sobre o aluno** (passa por uma pessoa). O ganho de proatividade não remove a revisão humana dos casos que importam.

Arquitetura: `docs/arquitetura.md`. Contrato de dados: `docs/contrato_dados.md`. Regras: `docs/regras-negocio.md`.

## 3. Método

- **Versão:** tag `v7-final`; Node.js ≥ 20.10; Python 3 com scikit-learn para os perfis.
- **Dados:** turma **sintética** (30 alunos, 6 disciplinas, 180 matrículas, 72 atividades), eventos gerados de forma determinística a partir de hábitos de estudo por perfil, com duas falhas de coleta configuradas (25–26/03 e disciplina sem eventos em 04–10/05) e 3% de reexportação duplicada. Um aluno (Nicolas Ferreira) só tem histórico a partir de 13/04.
- **Procedimento:**
  1. restaurar a base em pasta temporária (a demonstração não é alterada);
  2. avançar semana a semana até **18/05/2026** (data da demonstração) e, separadamente, até o fim do semestre (26/06/2026), **sem nenhuma decisão humana**;
  3. consultar e decidir pelas mesmas funções usadas pela API.
- **Regra de sucesso:** definida por cenário em `docs/evidencias.csv` (entrada, resultado esperado, critério) **antes** da execução. Um cenário passa se o resultado observado é igual ao esperado.
- **Registro:**
  - `npm test` (51 testes, cenários T01–T39);
  - `npm run check:all` (testes + consistência da base + integração Python);
  - `npm run evidencias`, que gera `docs/execucao_registrada.md` com versão, data, ambiente e todos os números abaixo;
  - capturas de tela em `docs/execucao_registrada/`.
- **Efeito do contato:** é **simulado** (+0,25 na regularidade de estudo por até 6 dias), só para que o acompanhamento tenha o que medir.

## 4. Resultados

Fonte: `docs/execucao_registrada.md`. Unidades e denominadores explícitos.

### 4.1 Caso central (18/05/2026)

Ana Ribeiro (`ps-f7117a`), semanas 04–10/05 → 11–17/05, coleta completa nas duas:

| Disciplina | Antes | Depois | Estado |
|---|---|---|---|
| Raciocínio Algorítmico | 9 eventos / 3 dias | 0 / 0 | revisar — queda de atividade |
| Experiência Criativa | 9 / 3 | 0 / 0 | revisar |
| Filosofia | 8 / 3 | 0 / 0 | revisar |
| Modelagem Física | 7 / 3 | 0 / 0 | revisar |
| Leitura e Escrita | 8 / 3 | 0 / 0 | revisar |
| Descoberta da Computação | **ausente** | 0 / 0 | **incompleto** — a turma inteira não teve eventos na semana anterior |

Resultado: **1 sugestão crítica** na fila, com motivos (frequência 63,9% em Filosofia, 9 dias sem acesso, queda em 5 de 6 disciplinas). Apenas 5 das 6 disciplinas entram como "queda"; a sexta é tratada como dado ausente, não como zero.

### 4.2 Revisão humana

| Decisão | Resultado gravado |
|---|---|
| Aceitar (crítico) | contato humano registrado; **nada enviado pelo sistema**; acompanhamento até 25/05 |
| Ajustar (atenção) | texto do revisor gravado; envio simulado no canal do aluno (WhatsApp, 19:30) |
| Descartar (atenção) | nenhum envio |
| Segunda decisão na mesma sugestão | recusada (**409**); decisões simultâneas: 1 grava, a outra recebe 409 (T39) |

### 4.3 Fronteira e erro

| Cenário | Resultado |
|---|---|
| Histórico ausente (Nicolas, análise em 13/04) | **incompleto**: "histórico disponível somente a partir de 13/04"; em 04/05 passa a `sem_sinal` com 6 de 6 disciplinas conhecidas |
| Coleta parcial (semana 23–29/03, 5 de 7 dias) | **incompleto** para todas as análises que dependem dela |
| CSV de exemplo, "validar sem importar" (10 linhas) | **5 aceitas, 1 duplicada, 4 rejeitadas** com motivo (data inválida, tipo inválido, aluno e disciplina desconhecidos); nada gravado |

### 4.4 Proatividade e IA

| Medida | 18/05/2026 | Fim do semestre (26/06) |
|---|---|---|
| Contatos automáticos (envio simulado) | 142 (131 de prazo) | 211 |
| Sugestões pendentes para revisão | 28 | 31 |
| Sugestões consolidadas em outra mais nova | 219 | 354 |
| Escalonamentos | — | 58 |
| Acompanhamentos com reação no AVA | — | **71% (145 de 203)**, mediana 2 dias |
| Lembrete de prazo seguido de entrega em até 7 dias | — | **68% (124 de 182)** |
| Modelo de risco: exemplos / quedas | 446 / 34 | 1.185 / 87 |
| AUC, validação cruzada por aluno (5 grupos) | **0,76** | **0,82** |
| AUC, validação temporal | inconclusiva (4 quedas no teste; mínimo 10) | 0,88 (29 quedas no teste) |
| Perfis (K-Means + PCA) | 5 grupos, 30 alunos, silhouette ≈ 0,49 | — |

### 4.5 Testes

`npm test`: **51 de 51 aprovados** (cenários T01–T39 em `docs/evidencias.csv`). `npm run check:all`: base válida e integração Python OK, inclusive no 1º dia do semestre.

## 5. Resultados adversos (antes → depois)

| O que deu errado | Antes | Depois | Evidência |
|---|---|---|---|
| Fila de revisão grande demais | v6: ~340 sugestões para 30 alunos no semestre, todas esperando revisão | v7: 31 pendentes no fim; 354 consolidadas; informativos saem sozinhos | D1, D9, D12; T22–T26 |
| K-Means no 1º dia do semestre | alunos idênticos → variância zero → o Python devolvia `NaN`, JSON inválido para o Node; a tela de perfis quebrava | `NaN` vira `null`; a tela explica que ainda há 1 grupo | D18; `npm run check:ai` ("1º dia do semestre OK") |
| Validação temporal do risco em 18/05 | AUC bruta **0,41** com só 4 quedas no período de teste, um número que enganaria | exibida como **inconclusiva** abaixo de 10 quedas; métrica principal passa a ser a validação cruzada por aluno (0,76) | D13; T38 |
| Troca rápida de telas | uma tela lenta podia sobrescrever a tela que o usuário abriu depois | cada carregamento tem um número; resultado antigo é descartado | D18 |
| Preferências com `"false"` em texto | virava verdadeiro (o aluno "desativado" continuava recebendo) | valores não booleanos são recusados (400) | D18; T36 |
| Equidade por forma de ingresso | razão 0,71 (abaixo do limiar 0,80) | **ainda aberto**: o alerta aparece na tela Impacto; grupos pequenos e atributos sintéticos | Seção 7 |

## 6. Conclusão

O objetivo foi atendido **na base sintética**:

- a queda de atividade da aluna-foco vira uma sugestão com período e motivos, que só muda de estado por decisão humana registrada;
- histórico e coleta ausentes viram "dados incompletos", nunca zero;
- os avisos informativos saem sozinhos, e a fila caiu de ~340 para 31 pendências no semestre;
- o caso crítico continua exigindo contato humano.

**O que os dados permitem concluir no caso mostrado.** Os dados mostram que a atividade **registrada** da Ana no AVA caiu de 7–9 eventos para 0 em cinco disciplinas com coleta completa, e que ela tem 1 entrega pendente. Eles **não** mostram por que isso aconteceu nem se ela vai evadir. Por isso o sistema sugere um contato e não toma nenhuma decisão sobre a aluna.

Os números de reação (71%) e de AUC descrevem o **mecanismo** funcionando sobre dados fictícios; não medem eficácia real do apoio nem capacidade de prever evasão.

## 7. Limitações

| Condição | Efeito | Próximo teste |
|---|---|---|
| Dados sintéticos | AUC, reação e equidade não valem para alunos reais | Rodar `npm run evidencias` sobre exportação real pseudonimizada de uma turma, com autorização |
| Efeito do lembrete é programado | A taxa de reação mede o mecanismo, não a eficácia | Piloto com grupo sem lembrete e comparar entregas em 7 dias |
| Corte de 50% e base mínima 5 são didáticos | Falsos sinais ou sinais perdidos | Calibrar com as decisões aceitas/descartadas pela tutoria (modelo de aceite) |
| Poucas quedas no início do semestre | Validação temporal inconclusiva até maio | Treinar com semestres anteriores e repetir T38 em 18/05 |
| Equidade por ingresso 0,71, grupos pequenos | Pode haver tratamento desigual, ou ser só ruído | Repetir com turma real e intervalo de confiança da razão |
| JSON local, um processo | Sem garantia com vários servidores | Banco com transação e repetir T39 com dois processos |
| Sem sessão com usuários reais | Não sabemos se tutores entendem a fila e os níveis | Sessões da Aula 10 (`docs/fichas/sessao_usabilidade.md`) |

## 8. Validação com pessoas — pendente

As atividades abaixo exigem pessoas reais e **ainda não foram realizadas**; nada nesta seção é resultado. As fichas para registrar estão em `docs/fichas/`.

| Atividade | Ficha | Situação |
|---|---|---|
| Sessão de usabilidade com colega de outra equipe (Aula 10) | `sessao_usabilidade.md` | pendente |
| Revisão cruzada: colega instala só pelo README (Aula 11) | `revisao_cruzada.md` | pendente |
| Revisão do relatório por outra equipe (Aula 12) | `revisao_relatorio.md` | pendente |

Se só houver uma sessão, apresentar a contagem e evitar generalizações.

## 9. Contribuições

Ver `docs/contribuicoes.md` (componente, decisão, teste e arquivos de cada integrante).

## 10. Declaração de uso de IA

Durante a preparação deste projeto (código, interface, testes e documentação), os autores usaram **Claude (Anthropic), modelo Claude Opus 5.5**, para implementar as melhorias pedidas nas Aulas 07–12, redesenhar a interface, escrever e revisar testes automatizados e redigir a documentação. Após usar essa ferramenta, os autores revisaram e editaram o conteúdo conforme necessário e assumem total responsabilidade pelo conteúdo.

> A equipe deve confirmar que fez essa revisão e acrescentar outras ferramentas que tenha usado (por exemplo, nos slides).

O sistema em si pode usar um LLM (opcional, `ANTHROPIC_API_KEY`) apenas para reescrever o texto de uma mensagem; nenhum dado pessoal é enviado (D16).
