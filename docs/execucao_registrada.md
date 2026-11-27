# Execução registrada

- **Versão:** 7.0.0, commit ee8c1dc
- **Base:** `src/data/academic.seed.json` (meta 7.0.0) e `src/data/ava-events.seed.json`, restauradas em pasta temporária; a demonstração em `src/data` não é alterada.
- **Ambiente:** Node.js v22.23.4, linux.
- **Gerado em:** 2026-11-27 04:06 (UTC) por `npm run evidencias`.
- **Procedimento:** restaurar a base → avançar semana a semana até 18/05/2026 (`simulation.prepareDemo`) → consultar e decidir pelas mesmas funções usadas pela API. As regras de sucesso estão definidas na matriz `docs/evidencias.csv` antes da execução.

## 1. Caso central: sugestão revisável para a aluna-foco (18/05/2026)

Aluna **Ana Ribeiro** (pseudônimo `ps-f7117a`). Comparação 04/05/2026–10/05/2026 → 11/05/2026–17/05/2026; coleta: anterior **completa**, atual **completa**. Estado geral: **revisar**.

| Disciplina | Semana anterior | Semana atual | Pendências | Estado | Motivo ou dado ausente |
|---|---|---|---|---|---|
| Raciocínio Algorítmico | 9 ev. / 3 d | 0 ev. / 0 d | 0 | revisar | queda de atividade |
| Experiência Criativa | 9 ev. / 3 d | 0 ev. / 0 d | 0 | revisar | queda de atividade |
| Filosofia | 8 ev. / 3 d | 0 ev. / 0 d | 0 | revisar | queda de atividade |
| Descoberta da Computação | ausente | 0 ev. / 0 d | 1 | incompleto | nenhum evento da turma nesta disciplina na semana de 04/05/2026: conferir a coleta |
| Modelagem Física | 7 ev. / 3 d | 0 ev. / 0 d | 0 | revisar | queda de atividade |
| Leitura e Escrita | 8 ev. / 3 d | 0 ev. / 0 d | 0 | revisar | queda de atividade |

Na fila: **1** sugestão pendente para a aluna (`n20260518s125`, nível **critico**). Motivos registrados:

- Filosofia: frequência em nível crítico (63,9%).
- 9 dias sem acessar o AVA; 1 pendência em Descoberta da Computação.
- AVA: queda de atividade em Raciocínio Algorítmico (9 → 0 eventos), Experiência Criativa (9 → 0 eventos), Filosofia (8 → 0 eventos), Modelagem Física (7 → 0 eventos), Leitura e Escrita (8 → 0 eventos).

**Alcance:** os dados mostram mudança na atividade registrada no AVA no período, nas disciplinas com coleta completa. Não mostram causa nem indicam evasão.

## 2. Revisão humana: aceitar, ajustar e descartar

| Sugestão | Nível | Decisão | Situação gravada | Envio | Acompanhamento |
|---|---|---|---|---|---|
| `n20260518s125` | critico | aceitar | approved | contato humano registrado (nada enviado pelo sistema) | verificar reação até 25/05/2026 |
| `n20260518s3052` | atencao | ajustar | adjusted (texto final = texto do revisor) | simulado: whatsapp, 18/05/2026 19:30 | verificar reação até 25/05/2026 |
| `n20260518s2951` | atencao | descartar | discarded | nenhum | — |

Segunda decisão sobre `n20260518s125`: **recusada (a API responde 409)**; a decisão registrada não é sobrescrita.

## 3. Caso de fronteira: histórico ausente não vira zero

**Nicolas Ferreira** tem histórico do AVA só a partir de 13/04/2026.

- Análise em 13/04/2026 (semanas 30/03/2026 e 06/04/2026): estado **incompleto**; motivo: histórico do AVA disponível somente a partir de 13/04/2026.
- Análise em 04/05/2026 (histórico disponível): estado **sem_sinal**; 6 de 6 disciplinas com indicadores conhecidos.
- Falha de exportação em 25–26/03: análise de 23/03/2026–29/03/2026 com coleta **incompleta** (5 de 7 dias com coleta) → estado **incompleto** para a aluna-foco.
- Disciplina sem nenhum evento da turma (04–10/05): Descoberta da Computação fica **incompleto** ("nenhum evento da turma nesta disciplina na semana de 04/05/2026: conferir a coleta").

## 4. Caso de erro: importação de CSV com linhas inválidas

Arquivo `dados_demo/eventos_ava_demo.csv` (10 linhas), modo "validar sem importar": **5 aceitas, 1 duplicada, 4 rejeitadas**. Nada foi gravado.

- Linha 8 (`imp-006`): data inválida: 2026-02-31
- Linha 9 (`imp-007`): tipo inválido: login (use acesso, material, forum, entrega)
- Linha 10 (`imp-008`): aluno desconhecido: ps-000000
- Linha 11 (`imp-009`): disciplina desconhecida: xyz
- Linha 7 (`imp-002`): ID já recebido, ignorado

## 5. Proatividade e modelo de risco em 18/05/2026 (sem decisões humanas)

- Lembretes automáticos (envio simulado): **142**, dos quais 131 de prazo.
- Fila de revisão: **28** pendentes; 219 consolidadas em sugestões mais novas; 1 em nível crítico.
- Modelo de risco: 446 exemplos (aluno × disciplina × semana), 34 quedas; AUC na validação cruzada por aluno **0,76**; validação temporal inconclusiva (4 quedas no período de teste; mínimo 10).

## 6. Semestre completo até 26/06/2026 (semana a semana, sem decisões humanas)

- Contatos automáticos: **211**; pendentes no fim: **31**; consolidadas: 354; escalonamentos: 58.
- Acompanhamentos encerrados com reação no AVA: **71% (145 de 203)**; mediana até a reação: 2 dias.
- Lembrete de prazo seguido de entrega em até 7 dias: **68% (124 de 182)**.
- Modelo de risco: 1185 exemplos, 87 quedas; AUC validação por aluno 0,82; temporal 0,88 (29 quedas no teste).
- Equidade (sugestões por aluno, razão menor ÷ maior): trabalha 0,80; forma de ingresso 0,71 (abaixo de 0,80: investigar).

> O efeito dos lembretes na simulação é programado (+0,25 na regularidade por até 6 dias). A taxa de reação mostra que o acompanhamento funciona como mecanismo, não que o apoio é eficaz.

## 7. Testes automatizados

`npm test`: **51 de 51 aprovados**, 0 falhas. Cenários T01–T39 em `docs/evidencias.csv`.

