# Arquitetura — v7

Tudo roda **localmente**: um processo Node.js (API + interface) e, só para o K-Means, um processo Python chamado sob demanda. A única chamada externa possível é **opcional**: se `ANTHROPIC_API_KEY` estiver definida, o botão "Reescrever com IA" e o assistente do aluno chamam um LLM, sem enviar nome, e-mail ou matrícula. O AVA real e os canais de mensagem **não** estão integrados: os envios são simulados.

## Componentes e quem chama quem

```text
 Navegador (public/)                         interface: Início, Revisão, Turma, Aluno, Coleta do AVA...
      │  HTTP/JSON
      ▼
 API REST — server.js + routes/ + controllers/   valida entrada, devolve 400/404/409 com mensagem
      │
      ├── ava.service.js ──────► ava-rules.js     (funções puras, sem arquivo)
      │     janela de 2 semanas,       agregar + deduplicar por ID
      │     histórico do aluno,        completude da coleta
      │     rastreabilidade, CSV       pendências por prazo, sugerir()
      │
      ├── simulation.service.js   calendário, aulas/faltas, eventos do AVA, notas,
      │                           incidentes de coleta, fila de sugestões (pending_review)
      ├── notification.service.js textos-base dos sinais + evidência (período, coleta, motivos)
      ├── academic.service.js     frequência, RA, score de atenção
      │
      ├── outreach.service.js     (v7) orquestra: sinais → nível → contato → acompanhamento
      │     ├── proactive.service.js   níveis de autonomia, agenda (canal/horário/silêncio),
      │     │                          lembretes de prazo, reação e prioridade
      │     ├── profiles.service.js    perfil do K-Means → estratégia de apoio
      │     ├── writer.service.js      redator local + LLM opcional (guia de tom, sem dados pessoais)
      │     └── risk-model.service.js  previsão de queda em 2 semanas ──► ml.js (regressão logística)
      ├── acceptance-model.service.js  chance de aceite a partir das decisões ──► ml.js
      ├── support.service.js      portal, plano de 7 dias, assistente, grupos de estudo
      ├── impact.service.js       efetividade, descarte, equidade, séries semanais
      └── clustering.service.js ──► scripts/cluster_students.py (K-Means + PCA + cotovelo + silhouette)
      │
      ▼
 academic.repository.js   leitura com cache somente leitura; gravação atômica (arquivo .tmp + rename)
      │
      ├── src/data/academic.json     turma, matrículas, atividades, log da coleta, contatos (automáticos e sugestões),
      │                              decisões, acompanhamentos, configurações, preferências dos alunos, resumos da tutoria
      └── src/data/ava-events.json   eventos brutos do AVA (inclui duplicados recebidos)
          (ambos recriados a partir de *.seed.json)
```

## Fluxo principal: do evento à decisão

```text
evento AVA ──► validação ──► dedup por ID ──► agregado semanal ─┐
 (id, aluno pseudônimo,                      (eventos, dias      │
  disciplina, data, tipo)                     ativos, entregas)  │
                                                                  ▼
log diário da coleta ──► semana completa? ──► turma tem eventos? ──► histórico do aluno conhecido?
                                                                  │ não → estado "incompleto" (conferir dados)
atividades previstas + entregas ──► pendências por prazo ─────────┤
                                                                  ▼
                                               sugerir(atual, anterior, pendências)
                                                 → "sem_sinal" | "revisar" (+ motivos)
                                                                  │
               sinais de frequência/RA/inatividade ───────────────┤ anti-spam: impressão digital por sinal,
                                                                  ▼ resumo único, intervalo de 5 dias
                                         sugestão status=pending_review (com evidência)
                                                                  │
                                                  POST /notifications/:id/review
                                                                  ▼
                                   approved | adjusted | discarded  (nome, data, observação, texto final)
```

## Fluxo da proatividade (v7)

```text
a cada dia simulado:  prazos em 2 dias, sem entrega e sem abrir o material ──► lembrete INFORMATIVO
a cada avanço:        sinais das regras + retomada + risco previsto (IA)
                          │
                          ▼
                 categoria → nível (informativo | incentivo | atenção | crítico | coordenação)
                          │
         ┌────────────────┴──────────────────┐
  automático liberado e aluno aceitou?       não
         │ sim                                │
         ▼                                    ▼
  envio SIMULADO no canal/horário        fila de revisão (prioridade = nível + risco + escalonamento + idade)
  do aluno (silêncio e fim de semana)    substitui pendências antigas do mesmo aluno (herda até 5 motivos recentes)
         │                                    │ aceitar/ajustar: atenção → envio simulado; crítico → contato humano
         └──────────────┬─────────────────────┘
                        ▼
            acompanhamento por N dias (padrão 7)
              reagiu no AVA? ── sim ──► encerrado ("reagiu")
                        │ não
                        ▼
         escalonamento: lembrete → tutoria → contato humano → coordenação

toda segunda-feira: resumo da tutoria ("N alunos precisam de você")
```

## Onde cada coisa acontece

| Responsabilidade | Local |
|---|---|
| Validação de evento (campos, data real, tipo, aluno/disciplina/atividade conhecidos) | `ava-rules.validateEvent` |
| Deduplicação e agregação semanal | `ava-rules.aggregateWeekly` |
| Completude da coleta | `ava-rules.collectionQuality` + `simulation.collectionLog` |
| Pendências por prazo | `ava-rules.pendingFromDeadlines` |
| Regra da sugestão (50%, base mínima 5) | `ava-rules.suggest` |
| Janela de 2 semanas completas, histórico, "turma sem logs" | `ava.service.weekIndicators` |
| Nível de autonomia, agenda de envio, lembretes, reação | `proactive.service.js` |
| Contatos, fila, escalonamento, resumo da tutoria | `outreach.service.js` |
| Previsão de queda (regressão logística) | `risk-model.service.js` + `ml.js` |
| Chance de aceite e recomendações | `acceptance-model.service.js` |
| Perfil → estratégia; redação das mensagens | `profiles.service.js`, `writer.service.js` |
| Portal, plano, assistente, grupos de estudo | `support.service.js` |
| Métricas de impacto e equidade | `impact.service.js` |
| Validação de entradas HTTP | `controllers/academic.controller.js`, `controllers/proactive.controller.js` |
| Persistência | `repositories/academic.repository.js` |

## Simulado e planejado

| Item | Estado |
|---|---|
| Exportação diária do AVA | **Simulada** (eventos sintéticos determinísticos; 3% reexportados em duplicidade) |
| Falhas de coleta | **Simuladas**: exportação parada em 25–26/03; disciplina "Descoberta" sem eventos em 04–10/05 |
| Envio de mensagem | **Simulado**: agendado no canal e horário do aluno e registrado; nenhum e-mail, push ou WhatsApp real sai |
| Efeito do lembrete no aluno | **Simulado**: até 6 dias após um contato, a regularidade de estudo do aluno sobe 0,25 (modesto, só para o acompanhamento ter o que medir) |
| Perfil socioeconômico (trabalha, forma de ingresso) | **Sintético**, só para demonstrar o método de equidade |
| LLM | **Opcional**, desativado sem `ANTHROPIC_API_KEY` |
| Integração com AVA real, autenticação, banco de dados | **Planejado** |

## Concorrência

A verificação "esta sugestão já foi decidida?" e a gravação acontecem na mesma função **síncrona** (`saveReview`, e `saveReviews` no lote). Como o Node executa um callback por vez, duas requisições ao **mesmo processo** não se intercalam: a segunda recebe 409. Essa garantia **não vale** com mais de um processo ou servidor usando os mesmos arquivos JSON; nesse caso seria preciso um banco com transação. Os testes cobrem a repetição sequencial (T20); tentativas simultâneas **não foram testadas**. Ver `docs/decisoes.md`.
