# Contribuições

Equipe 08. Formato pedido na Aula 12: cada integrante indica o **componente**, a **decisão** e o **cenário** pelos quais responde, com o **arquivo e o teste** que comprovam, e explica **o que atravessa a interface** com o trabalho dos colegas.

## Partes definidas nas Aulas 08–11

| Integrante | Componente | Decisão pela qual responde | Cenário / teste | Arquivos |
|---|---|---|---|---|
| Miguel Wihby | Agregados do AVA: eventos únicos por aluno × disciplina × semana, rastreio aos eventos de origem, completude da coleta | D2 (dado ausente vira "incompleto", nunca zero); D3 (base mínima de 5 eventos) | T01–T05, T12–T15, T19; na demo: faixa semanal do Nicolas e CSV inválido | `src/services/ava-rules.js` (`validateEvent`, `aggregateWeekly`, `collectionQuality`), `src/services/ava.service.js` (`listSourceEvents`, `importEvents`, `getClassOverview`) |
| Marcelo Eduardo Lins | Sugestão de apoio revisável: pendências por prazo, motivos, ausência de histórico; registro da revisão humana | D1/D9 (revisão humana e níveis de autonomia); D4 (pendências por prazo) | T06–T11, T16–T18, T20, T39; na demo: caso da Ana e decisão registrada | `src/services/ava-rules.js` (`pendingFromDeadlines`, `suggest`), `src/services/ava.service.js` (`getStudentWeekly`), `src/services/notification.service.js`, `POST /api/notifications/:id/review` |

**O que atravessa a interface.** O agregado de Miguel (`{ eventos, diasAtivos, entregas }`, ou `null` quando desconhecido) é a entrada de `suggest()` de Marcelo. `null` significa "não sabemos" e precisa chegar como `null`, não como 0: é isso que faz a sugestão virar "dados incompletos". Contrato em `docs/contrato_dados.md`, seções 2 a 5.

## Partes da v7 — a equipe precisa atribuir

As funcionalidades abaixo foram feitas na v7 e **ainda não têm responsável registrado**. Antes da apresentação, cada parte deve ter alguém que saiba responder por ela. Preencha a primeira coluna; ajuste também a tabela acima se a divisão real tiver sido diferente.

| Integrante | Componente | Decisão | Testes | Arquivos |
|---|---|---|---|---|
| ________ | Níveis de autonomia, lembretes de prazo, agenda (canal, horário, silêncio) | D9, D10, D17 | T25–T28, T37 | `proactive.service.js` |
| ________ | Acompanhamento, escada de escalonamento, fila enxuta e resumo da tutoria | D11, D12 | T29, T32, T34 | `outreach.service.js` |
| ________ | Previsão de queda (regressão logística, validação por aluno e temporal) | D13 | T22–T24, T33, T38 | `ml.js`, `risk-model.service.js` |
| ________ | Aprendizado com a tutoria (chance de aceite) | D14 | T34 | `acceptance-model.service.js` |
| ________ | Perfis K-Means + PCA e estratégia por perfil; redator e LLM opcional | D15, D16 | T30, `npm run check:ai` | `scripts/cluster_students.py`, `profiles.service.js`, `writer.service.js` |
| ________ | Portal do aluno, assistente e grupos de estudo | D17 | T31, T35 | `support.service.js`, `public/js/views-v7.js` |
| ________ | Impacto e equidade | D17 | T36 | `impact.service.js` |
| ________ | Interface e gráficos | — | — | `public/js/{views,views-v7,charts,ui}.js`, `public/css/app.css` |
| ________ | Execução registrada e cenário de demonstração (plano B) | D19 | T38 | `scripts/{preparar-demo,registrar-execucao}.js` |

Parte do código e da documentação foi produzida com apoio de IA (ver a declaração no `README.md` e na seção 10 do relatório). Quem assume cada parte responde por ela na banca.
