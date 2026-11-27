# Alerta Evasão v7 — acompanhamento proativo do AVA com IA e revisão humana em níveis

Projeto Transformador I (PUCPR, 2026/2) · Equipe 08 · Marcelo Eduardo Lins e Miguel Wihby

Versão final: **tag `v7-final`**. Entrega: [relatório](docs/relatorio.md), [roteiro da apresentação de 20 min](docs/roteiro_demo.md), [execução registrada](docs/execucao_registrada.md) (plano B, com [capturas](docs/execucao_registrada/)), [matriz de evidências](docs/evidencias.csv), [contribuições](docs/contribuicoes.md), [fichas e pendências](docs/fichas/).

## 1. Objetivo, público e escopo desta versão

**Problema.** Sinais de afastamento de um estudante (queda de atividade no AVA, entregas vencidas, faltas, notas baixas) costumam ser percebidos tarde, e o aluno passa semanas sem apoio.

**Público.** Tutores, docentes e coordenação pedagógica que acompanham uma turma, e o próprio aluno (portal).

**O que esta versão faz (fluxo principal).**

1. Recebe eventos do AVA (exportação diária simulada ou CSV) com aluno **pseudonimizado** e agrega por **aluno × disciplina × semana**, contando **cada ID uma vez**.
2. Confere a **completude da coleta** e o **histórico do aluno**: dado ausente vira "dados incompletos", nunca zero.
3. Gera sinais: regras (queda ≥ 50%, pendências por prazo, frequência, RA), **lembretes antecipados de prazo** e **risco previsto pela IA** (regressão logística) para as próximas 2 semanas.
4. Classifica cada sinal em um **nível de autonomia**:

   | Nível | Exemplo | O que acontece |
   |---|---|---|
   | Informativo | "Sua entrega de Cálculo vence em 2 dias" | sai automaticamente (envio simulado) |
   | Incentivo | "Que bom ver você de volta ao AVA" | sai automaticamente (envio simulado) |
   | Atenção | queda de atividade, nota baixa, risco previsto | revisão rápida da tutoria |
   | Crítico | frequência crítica, 15+ dias sem AVA | revisão + contato humano |
   | Coordenação | contato humano sem reação | encaminhado à coordenação |

5. Escreve a mensagem com a **estratégia do perfil** do aluno (grupo do K-Means) e uma **oferta concreta** (monitoria da disciplina, horário da tutoria, grupo de estudo). Opcionalmente, um **LLM** reescreve o texto.
6. Envia no **canal e horário** escolhidos pelo aluno, respeitando **consentimento**, horário de silêncio e fim de semana.
7. **Acompanha** cada contato: sem reação no AVA em 7 dias, o caso **sobe um degrau** (lembrete → tutoria → contato humano → coordenação).
8. A tutoria decide numa **fila priorizada**: em lote, agrupada por aluno, com **chance de aceite** estimada por um modelo que aprende com as decisões anteriores. Toda segunda-feira recebe um **resumo semanal**.
9. O aluno tem um **portal**: prazos, plano de 7 dias, frequência, mensagens, apoio disponível, preferências de contato e um **assistente**.
10. A tela **Impacto** mede reação aos contatos, descarte por regra e **equidade** entre grupos de alunos.

**Envios são simulados.** Nenhum e-mail, push ou WhatsApp real sai: o sistema agenda e registra. Para voltar ao modo da v6 (tudo revisado), desmarque as categorias automáticas em **Proatividade**.

**Fora do escopo:** integração real com AVA e canais de mensagem, autenticação, predição de evasão (o modelo prevê queda de atividade, não evasão).

> Um sinal de atividade **não comprova evasão**. Alunos, notas, faltas, eventos, perfil socioeconômico e o efeito dos lembretes são **fictícios**.

## 2. Pré-requisitos (versões usadas no desenvolvimento)

| Ferramenta | Versão testada | Para quê |
|---|---|---|
| Node.js | 22.x ou 24.x (mínimo 20.10) | servidor, regressão logística e testes |
| npm | 10.x | dependência única (`express`) |
| Python | 3.10+ com NumPy e scikit-learn 1.x | aba "Agrupamento (K-Means)" e `npm run check:ai` |
| Chave da Anthropic (opcional) | — | reescrita de mensagens e assistente com LLM |

Sem Python o sistema funciona: a previsão de queda e o modelo de aceite são em JavaScript; só o K-Means fica indisponível (as estratégias usam a mesma regra de interpretação do perfil). Sem chave de LLM, um redator local escreve as mensagens e responde no assistente.

## 3. Instalação (na raiz do repositório)

```bash
npm install
python -m pip install -r requirements.txt     # Windows: py -3 -m pip install -r requirements.txt
```

Variáveis opcionais em `.env` (veja `.env.example`): `PORT`, `PYTHON_BIN`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`. O LLM **nunca recebe nome, e-mail ou matrícula**: só sinais agregados.

## 4. Preparar os dados, iniciar e acessar

```bash
npm run reset-data    # restaura o 1º dia do semestre (base + eventos do AVA)
npm start             # ou: npm run dev (recarrega ao salvar)
```

Abra **http://localhost:3000**. No Windows também dá para usar `INICIAR_WINDOWS.bat`.

A base de execução (`src/data/academic.json` e `ava-events.json`) não é versionada: é criada a partir dos `*.seed.json` e restaurada por `npm run reset-data`. Uma base criada por versão anterior é recriada automaticamente.

## 5. Tarefa de exemplo e resultado esperado

Prepare o cenário da demonstração (**18/05/2026**) de um destes jeitos; os três dão o mesmo resultado (T38):

```bash
npm run demo          # restaura a base e avança semana a semana até 18/05 (aceita outra data: npm run demo -- 2026-04-13)
```

- ou, com o servidor rodando: **Semestre → Preparar cenário da demonstração (18/05)**;
- ou: base restaurada e 12 cliques em **Avançar 1 semana**.

1. **Início**: cerca de 140 lembretes automáticos já saíram; a fila tem perto de 28 sugestões (mais de 200 antigas foram consolidadas). O **resumo semanal da tutoria** lista quem precisa de atenção.
2. **Envios**: lembretes de prazo e de frequência com canal, data, horário e situação do acompanhamento ("Reagiu em…", "Sem reação: escalado").
3. **Revisão**: o primeiro item é o caso **crítico** da Ana Ribeiro (frequência crítica em Filosofia, queda de atividade em 5 disciplinas, 9 dias sem AVA), com motivos recentes herdados de sugestões anteriores. Selecione itens não críticos e use **Aceitar selecionadas**; no caso crítico, **Registrar contato humano**. Em **Ajustar texto → Reescrever com IA**, o redator propõe um texto novo.
4. **Perfis e IA**: mapa PCA com centros, radar e mapa de calor de cada grupo, distribuição das variáveis, cotovelo, silhouette por aluno e a **estratégia** de cada perfil. Na aba **Previsão de queda**: modelo treinado (cerca de 450 exemplos), alunos com risco alto e o peso de cada variável. Na aba **Aprendizado com a tutoria**: **Simular decisões da tutoria** treina o modelo de aceite.
5. **Portal do aluno → Ana Ribeiro**: entregas atrasadas e da semana, plano de 7 dias, mensagens recebidas; pergunte "quantas faltas posso ter?" ao assistente.
6. Avance mais 3 semanas (08/06): a Ana retoma o AVA e recebe automaticamente "Que bom ver você de volta ao AVA".
7. Caso de erro: **Coleta do AVA → Usar arquivo de exemplo → Validar sem importar** mostra 5 aceitos, 1 duplicado e 4 rejeitados com o motivo.

## 6. Verificações

```bash
npm test             # 51 testes: regras, cenários T01–T39, IA, proatividade e simulação
npm run check:data   # consistência da base (30 alunos, 6 disciplinas, 180 matrículas, 72 atividades)
npm run check:ai     # Node → Python → scikit-learn → K-Means + PCA (inclusive no 1º dia do semestre)
npm run check:all    # tudo acima
npm run evidencias   # regenera docs/execucao_registrada.md (versão, data, casos e números) e roda os testes
```

Os testes, o `check:ai` e o `evidencias` usam uma **pasta temporária** (`ALERTA_DATA_DIR`) e não alteram a demonstração em andamento.

## 7. Declaração de uso de IA

Durante a preparação deste projeto (código, interface, testes e documentação), os autores usaram **Claude (Anthropic), modelo Claude Opus 5.5**, para implementar as melhorias pedidas nas Aulas 07–12, redesenhar a interface, escrever e revisar testes automatizados e redigir a documentação. Após usar essa ferramenta, os autores revisaram e editaram o conteúdo conforme necessário e assumem total responsabilidade pelo conteúdo.

## Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| `npm` não é reconhecido | Node.js não instalado | instale o Node LTS e abra um terminal novo |
| "execução de scripts foi desabilitada" (PowerShell) | política de execução | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` ou use `npm.cmd` |
| `Could not read package.json` | terminal fora da pasta do projeto | entre na pasta que tem o `package.json` |
| `Cannot find module 'express'` | dependências não instaladas | `npm install` na raiz |
| Aba K-Means indisponível | Python sem scikit-learn | `python -m pip install -r requirements.txt`; ou defina `PYTHON_BIN` |
| "Reescrever com IA" usa o redator local | sem chave de LLM | defina `ANTHROPIC_API_KEY` no `.env` e reinicie |
| Porta 3000 ocupada | outro processo | `PORT=3001 npm start` (PowerShell: `$env:PORT=3001; npm start`) |
| Resultados diferentes do roteiro | base já avançada ou em outra data | `npm run demo` (ou o botão "Preparar cenário da demonstração") |

## Estrutura

```text
public/
  js/views.js, views-v7.js   telas (Início, Revisão, Envios, Turma, Aluno, Portal, Perfis e IA, Impacto, Proatividade…)
  js/charts.js               gráficos em SVG sem bibliotecas (dispersão, radar, calor, cotovelo, silhouette…)
src/
  controllers/               validação de entrada e respostas HTTP (academic e proactive)
  services/
    ava-rules.js             regras puras: agregação, deduplicação, coleta, pendências, sugestão
    proactive.service.js     níveis de autonomia, agenda de envio, lembretes de prazo, acompanhamento
    outreach.service.js      orquestração: sinais → contatos, fila, escalonamento, resumo da tutoria
    ml.js                    regressão logística, padronização, AUC (sem dependências)
    risk-model.service.js    previsão de queda nas próximas 2 semanas
    acceptance-model.service.js  chance de aceite e recomendações a partir das decisões
    profiles.service.js      perfil do K-Means → estratégia de apoio
    writer.service.js        redator local e LLM opcional (guia de tom, sem dados pessoais)
    support.service.js       portal, plano de estudo, assistente e grupos de estudo
    impact.service.js        efetividade, descarte, equidade e séries semanais
    simulation.service.js    calendário, eventos do AVA, notas, faltas e efeito dos contatos
  repositories/              leitura/gravação atômica dos JSON
scripts/cluster_students.py  K-Means + PCA + cotovelo + silhouette por aluno
tests/                       testes automatizados (node --test)
docs/                        arquitetura, contrato de dados, decisões, evidências, relatório, roteiro
```

## Endpoints principais

```text
POST /api/simulation/advance  {"days": 7}         avança o calendário (1 a 200 dias)
GET  /api/notifications?status=pending&sort=priority   fila com prioridade, risco e chance de aceite
POST /api/notifications/:id/review                {decision, reviewer, note, body}
POST /api/notifications/review-batch              {ids, decision: aceitar|descartar, reviewer, note}
POST /api/notifications/:id/draft                 rascunho (LLM ou redator local)
GET  /api/outbox[?audience=aluno|tutoria]         envios simulados e resumos da tutoria
GET  /api/tutor-digest                            prévia do resumo semanal
GET|PATCH /api/settings                           níveis de autonomia, prazos, horários
PATCH /api/students/:id/preferences               consentimento, canal, horário, fim de semana
GET  /api/students/:id/portal                     dados do portal do aluno
POST /api/students/:id/assistant  {"message"}     assistente do aluno
GET  /api/classes/:id/study-groups                grupos de estudo sugeridos
GET  /api/ai/risk | /api/ai/acceptance            modelos de IA
GET  /api/classes/:id/clusters                    K-Means + PCA + métricas
GET  /api/impact                                  efetividade, descarte e equidade
```

A lista completa, com exemplos, está em `api.http`. Documentação em [`docs/`](docs/): [arquitetura](docs/arquitetura.md), [contrato de dados](docs/contrato_dados.md), [decisões](docs/decisoes.md), [regras de negócio](docs/regras-negocio.md), [evidências](docs/evidencias.csv), [relatório](docs/relatorio.md), [roteiro da apresentação](docs/roteiro_demo.md), [execução registrada](docs/execucao_registrada.md), [contribuições](docs/contribuicoes.md), [roadmap](docs/roadmap.md).

Slides da apresentação final: [`docs/apresentacao/Apresentacao_Final_Alerta_Evasao.pdf`](docs/apresentacao/Apresentacao_Final_Alerta_Evasao.pdf). A apresentação da AP1 continua em [`docs/apresentacao/AP1_Alerta_Evasao.pdf`](docs/apresentacao/AP1_Alerta_Evasao.pdf).
