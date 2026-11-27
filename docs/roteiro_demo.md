# Roteiro da apresentação final — Alerta Evasão v7 (20 minutos)

Trilha: **Alerta de evasão — decisão revisável**. Versão: **tag `v7-final`**. Os números falados são os de `docs/execucao_registrada.md` e de `docs/relatorio.md` (mesma versão, mesma base).

**Papéis.** *Fala* = quem apresenta; *Opera* = quem usa o protótipo. Falas divididas entre Marcelo Eduardo Lins (Marcelo) e Miguel Wihby (Miguel), seguindo `docs/contribuicoes.md`; ajustem os nomes se a equipe tiver outros integrantes. Cada um precisa conseguir responder pela própria parte (seção "Perguntas da banca").

Frase de abertura: *"O sistema cuida sozinho do que é só informação, prepara o que precisa de julgamento e acompanha cada contato. Quem decide sobre o aluno é sempre uma pessoa."*

---

## Preparação (antes de entrar na sala)

```bash
npm run check:all      # 51 testes + base + Python
npm run demo           # restaura a base e avança semana a semana até 18/05/2026
npm start              # http://localhost:3000
```

Sem terminal, use o botão **Semestre → Preparar cenário da demonstração (18/05)**; ele faz o mesmo que 12 cliques em "Avançar 1 semana".

Conferências rápidas:
- Início mostra **segunda, 18 de maio de 2026**;
- Revisão mostra **28** pendentes, com o caso crítico da Ana no topo;
- `docs/execucao_registrada/` e `docs/execucao_registrada.md` estão abertos numa aba, para o plano B.

---

## 0:00–3:00 · Problema e objetivo

| Tempo | Fala | O que dizer | O que mostrar (Opera) |
|---|---|---|---|
| 0:00–1:00 | Marcelo | Público: tutoria e coordenação de um curso com AVA. O afastamento do aluno é percebido tarde; um alerta automático mal feito confunde falha de coleta com aluno parado ou manda mensagem sem ninguém olhar. | Slide do problema |
| 1:00–2:15 | Marcelo | Objetivo: transformar eventos do AVA em uma **sugestão de apoio explicável**, revisada antes de qualquer contato sobre o aluno, sem deixar o aluno sem lembrete entre revisões. | Slide do objetivo |
| 2:15–3:00 | Marcelo | Critério de sucesso: com coleta completa e queda ≥ 50% (base ≥ 5) ou entrega vencida, surge sugestão com período e motivos que só muda por decisão humana; histórico ou coleta desconhecidos → "dados incompletos", nunca zero. | Slide com o critério (Dado / Quando / Então) |

## 3:00–7:00 · Solução e arquitetura

| Tempo | Fala | O que dizer | O que mostrar |
|---|---|---|---|
| 3:00–4:30 | Miguel | Fluxo de dados: eventos do AVA → deduplicação pelo ID → agregados por aluno × disciplina × semana → completude da coleta → regras (`suggest`) → fila de revisão → decisão gravada → acompanhamento. | Diagrama de `docs/arquitetura.md` |
| 4:30–5:30 | Marcelo | Componentes da v7: níveis de autonomia, escada de escalonamento, IA (previsão de queda, aprendizado com a tutoria, perfis K-Means), portal do aluno. | Slide com os componentes |
| 5:30–7:00 | Marcelo | **Uma decisão técnica (D9):** na v6 tudo era revisado e a fila chegava a ~340 sugestões no semestre. Na v7, aviso informativo sai sozinho (simulado); atenção passa por revisão; crítico e coordenação são sempre humanos. Resultado: 31 pendentes no fim do semestre. | Slide antes × depois; tela **Proatividade** com crítico travado |

## 7:00–14:00 · Demonstração ao vivo

| Tempo | Fala | O que dizer | O que mostrar (Opera) |
|---|---|---|---|
| 7:00–7:30 | Miguel | "Estamos em 18/05/2026, base sintética restaurada, versão v7-final." | **Início**: data, resumo da tutoria, fila por prioridade |
| 7:30–9:30 | Miguel | **Tarefa principal.** Caso crítico da Ana: agregados (7–9 eventos → 0 em 5 disciplinas), motivos, período 11–17/05, coleta completa. Ler o quadro "O que estes dados permitem concluir". | **Revisão** → primeiro cartão. Depois **Aluno → Ana Ribeiro**: faixa semanal e "Sinal da semana" |
| 9:30–10:30 | Marcelo | Decisão: preencher responsável e observação e **Registrar contato humano**. O sistema não envia nada; o caso entra em acompanhamento até 25/05. | Cartão da Ana → registrar → filtro **Decididas** |
| 10:30–11:15 | Marcelo | O que muda em cada decisão: **ajustar** grava o texto do revisor e agenda o envio no canal do aluno; **descartar** não envia nada e pede motivo. | Um cartão de atenção: **Ajustar texto → Salvar ajuste**; outro: **Descartar** |
| 11:15–12:45 | Miguel | **Fronteira:** histórico ausente não é zero. O Nicolas só tem dados a partir de 13/04: semanas anteriores hachuradas com "?". Descoberta da Computação em 04/05 aparece "ausente" porque a turma inteira ficou sem eventos. | **Aluno → Nicolas Ferreira**: faixa semanal e linha "Dados incompletos" |
| 12:45–13:30 | Miguel | **Erro:** CSV com linhas inválidas. Validar sem importar: 5 aceitas, 1 duplicada, 4 rejeitadas com motivo; nada é gravado. | **Coleta do AVA → Usar arquivo de exemplo → Validar sem importar** |
| 13:30–14:00 | Marcelo | Proatividade: 142 lembretes saíram sozinhos até aqui, simulados, com canal e horário do aluno. | **Envios** |

Como conferir o resultado: a decisão aparece em **Decididas** e em **Aluno → Contatos e decisões**; os eventos de origem abrem clicando numa semana da faixa; os mesmos números estão em `docs/execucao_registrada.md`.

## 14:00–20:00 · Resultados e conclusão

| Tempo | Fala | O que dizer | O que mostrar |
|---|---|---|---|
| 14:00–15:30 | Miguel | Como avaliamos: matriz T01–T39 com resultado esperado definido antes; 51 de 51 testes; `npm run evidencias` gera o registro com versão e data. Esperado × observado nos casos central, fronteira e erro. | `docs/evidencias.csv` e `docs/execucao_registrada.md` |
| 15:30–17:00 | Marcelo | IA: previsão de queda com AUC 0,76 na validação por aluno em 18/05 (0,82 no fim); a validação temporal aparece "inconclusiva" porque há só 4 quedas no período de teste. Perfis: 5 grupos, silhouette ≈ 0,49. O aluno nunca vê a probabilidade. | **Perfis e IA → Previsão de queda** e **Agrupamento** |
| 17:00–18:15 | Marcelo | Resultados adversos: fila de ~340 → 31; K-Means quebrava no 1º dia (`NaN`) e foi corrigido; equidade por ingresso 0,71 continua abaixo de 0,80 e está sinalizada. | **Impacto** (alerta de equidade) |
| 18:15–19:15 | Miguel | Conclusão: no caso da Ana, os dados mostram queda da atividade **registrada** em 5 disciplinas com coleta completa e 1 entrega pendente; não mostram causa nem evasão. Por isso o sistema sugere contato e a pessoa decide. | Slide de conclusão |
| 19:15–20:00 | Miguel | Limitação: dados e efeito do lembrete são simulados, então 71% de reação mede o mecanismo, não a eficácia. Próximo passo: piloto com turma real e grupo sem lembrete; sessões com tutores. | Slide de limitação e próximo passo |

**Último slide (obrigatório pelo plano de ensino): declaração de uso de IA**, com o mesmo texto da seção 10 do relatório. Se a equipe usou outra ferramenta nos slides, inclua-a.

---

## Ensaio de 5 minutos (modelo da Aula 12)

| Tempo | Fala / Opera | O que dizer | O que mostrar |
|---|---|---|---|
| 0:00–0:40 | Marcelo | Para a **tutoria do curso**, a tarefa é **decidir, a partir dos dados do AVA, se um aluno precisa de contato**. | Critério: sugestão com período e motivos só muda por decisão humana; dado ausente → incompleto |
| 0:40–2:40 | Miguel opera, Marcelo fala | Vou usar a **base sintética restaurada em 18/05/2026** nesta versão (v7-final). | Revisão → caso da Ana → registrar contato humano → Decididas |
| 2:40–4:30 | Miguel | Neste caso de fronteira, observamos que **o histórico ausente do Nicolas aparece como "?" e "dados incompletos", não como zero**. | Faixa semanal do Nicolas; T16 em `evidencias.csv` |
| 4:30–5:00 | Marcelo | O cenário cobre **dados sintéticos de uma turma**. Falta avaliar **com tutores reais e com dados reais**. | Próxima verificação: sessão da Aula 10 (responsáveis na ficha de pendências) |

---

## Plano B (se a demonstração ao vivo falhar)

1. **Anotar** em que passo parou e a mensagem exibida (não reiniciar às cegas).
2. **Restaurar:** botão **Preparar cenário da demonstração (18/05)** ou `npm run demo` e recarregar a página. Leva poucos segundos.
3. Se não voltar: mostrar a **execução registrada** e dizer de onde ela veio: *"execução gerada por `npm run evidencias` na versão v7-final, base restaurada, 18/05/2026"*.
   - capturas em ordem: `docs/execucao_registrada/01_inicio_18-05.jpg` … `10_impacto.jpg`
     - `02_revisao_caso_critico` → `06_revisao_registrada`: tarefa principal;
     - `04_historico_ausente_s25`: fronteira;
     - `05_csv_invalido_validar_sem_importar`: erro;
   - números: `docs/execucao_registrada.md`.
4. Depois da apresentação: corrigir a causa ou registrar a pendência e o efeito em `docs/fichas/pendencias.md`.

---

## Perguntas da banca (resposta em três frases)

Estrutura: **resposta em uma frase → dado, teste ou decisão que sustenta → limite da observação.** Quando faltar evidência, dizer qual verificação permitiria responder.

**Pergunta da trilha: que conclusão os dados de atividade permitem para o caso mostrado?**
> Permitem concluir que a atividade **registrada** da Ana no AVA caiu de 7–9 eventos para zero em cinco disciplinas e que ela tem uma entrega pendente; não permitem dizer por que, nem que ela vai evadir. Isso vale porque a coleta das duas semanas está completa; na sexta disciplina a semana anterior não tem dados da turma, e o sistema mostra "dados incompletos" em vez de queda (T15, T17). Por isso a saída é uma sugestão de contato revisada por uma pessoa, e não uma classificação do aluno.

**Como distinguir ausência de registros de um zero registrado?**
> Pela completude da coleta e pelo início do histórico de cada aluno: zero só é zero quando o dia foi coletado e o aluno tinha histórico. A semana de 23/03 tem 5 de 7 dias coletados e fica "incompleta" (T14); o Nicolas antes de 13/04 aparece com "?" (T16). Não detectamos uma falha que a exportação do AVA esconda (um dia "coletado" mas vazio por erro); isso exigiria conferir com a equipe do AVA.

**O que acontece se dois tutores decidirem a mesma sugestão ao mesmo tempo?**
> Só a primeira decisão é gravada; a segunda recebe 409. No teste T39, duas chamadas simultâneas resultaram em 200 e 409, e a decisão gravada é a primeira. Isso vale para um único processo Node com JSON local; com vários servidores seria preciso um banco com transação e repetir o T39.

**A previsão de queda é confiável?**
> Ela ordena razoavelmente os casos na base sintética: AUC 0,76 por aluno em 18/05 e 0,82 no fim do semestre. Em 18/05 a validação temporal tem só 4 quedas e por isso aparece como "inconclusiva" em vez de mostrar 0,41 (T38). Não sabemos o desempenho com alunos reais; isso exige treinar com semestres anteriores.

**Os lembretes funcionam?**
> O mecanismo funciona: 71% dos acompanhamentos terminaram com reação e 68% dos lembretes de prazo foram seguidos de entrega em 7 dias. Mas o efeito do lembrete é programado na simulação, então isso não mede eficácia. Para medir, seria preciso um piloto com um grupo que não recebe lembrete.

**Por que o caso crítico não é enviado automaticamente?**
> Porque é um julgamento sobre a situação do aluno, e não só informação (D9). O sistema recusa até configuração que tente automatizar crítico (T25) e não deixa crítico em decisão em lote (T34). O custo é depender de alguém revisar; por isso a fila é consolidada e priorizada.

**Pergunta para cada integrante:** "qual parte é sua e onde está?". Ver `docs/contribuicoes.md`.
