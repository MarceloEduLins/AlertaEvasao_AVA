# Decisões técnicas — v7

D1–D8 vieram da v6; D9–D17 são da v7. D9 revisa D1.

Formato da Aula 11: contexto, alternativas, escolha, consequência.

## D1. Sugestões aguardam revisão humana; o sistema não envia mensagens

- **Contexto.** A v5 marcava e-mails como "enviados automaticamente". Nas Aulas 07–11 o professor pediu sugestão revisável, revisão humana antes de qualquer contato e "não envie mensagens neste ensaio".
- **Alternativas.** (a) manter envio automático com opção de cancelar; (b) gerar rascunho e exigir decisão.
- **Escolha.** (b). Toda sugestão nasce `pending_review`; o responsável aceita, ajusta ou descarta; a decisão é registrada.
- **Consequência.** Nenhum aluno recebe contato sem uma pessoa decidir. Em contrapartida, a fila precisa de alguém que a revise; avançando o semestre inteiro semana a semana, ela chega a cerca de 340 sugestões para 30 alunos.

## D2. Dado ausente gera estado "incompleto", nunca zero

- **Contexto.** "Histórico desconhecido não equivale a zero"; "turma sem logs exige conferir a coleta".
- **Alternativas.** (a) tratar ausência como 0; (b) imputar média; (c) marcar desconhecido e não sugerir.
- **Escolha.** (c). Semanas fora do semestre, antes do histórico do aluno, com coleta incompleta, ou em que a turma inteira não tem eventos na disciplina ficam `null`.
- **Consequência.** Sem falso alarme de "queda" por falha técnica. Perde-se a análise dessas semanas, o que é exibido explicitamente (hachura violeta na interface). Exceção documentada: o K-Means precisa de número; para o aluno sem histórico, "dias sem AVA" é imputado pela média da turma (só no modelo).

## D3. Base mínima de 5 eventos para avaliar queda

- **Contexto.** Com o corte de 50% puro, variações pequenas (3 → 1 evento) marcavam quase toda a turma toda semana.
- **Alternativas.** (a) só o corte de 50%; (b) exigir base mínima na semana anterior; (c) usar dias ativos.
- **Escolha.** (b), com `minBaseline = 5`, parametrizável. O cenário do professor (20 → 10) continua gerando sugestão (T07, T08).
- **Consequência.** Menos ruído. Alunos com atividade muito baixa e constante não geram "queda"; para eles, o sinal vem das pendências. Valor didático, a calibrar com dados reais.

## D4. Pendências calculadas por prazo e entrega

- **Contexto.** "Pendências vêm de atividades previstas e prazos, não da soma dos logs." A v5 incrementava um contador aleatório.
- **Escolha.** 72 atividades previstas no seed; entregas são eventos `entrega` com `atividade`; pendente = prazo vencido sem entrega, dentro de 21 dias.
- **Consequência.** A pendência é explicável ("Atividade 6, prazo 15/05"). A janela de 21 dias é uma escolha nossa para que atividades muito antigas não acumulem indefinidamente.

## D5. Eventos em arquivo próprio e estado de execução fora do Git

- **Contexto.** ~19 mil eventos por semestre; a v5 versionava `academic.json`, que mudava a cada execução.
- **Escolha.** `ava-events.json` separado; `academic.json` e `ava-events.json` são gerados a partir de `*.seed.json` e ficam no `.gitignore`. Leitura com cache por data de modificação, objeto somente leitura; gravação atômica.
- **Consequência.** O repositório não fica "sujo" após uma demonstração e a segunda execução reproduz a primeira. Com o cache de leitura, avançar o semestre inteiro semana a semana levou ~2 s nesta máquina (sem o cache, com o volume de eventos da v6, eram ~40 s). Persistência continua sendo JSON local (ver D6).

## D6. JSON local em vez de banco de dados

- **Contexto.** A oficina precisa de reprodução simples por outra equipe.
- **Escolha.** Manter JSON com gravação atômica.
- **Consequência.** Instalação sem banco. Sem garantia entre múltiplos processos (ver `arquitetura.md`, Concorrência); migração para PostgreSQL está planejada.

## D7. Pseudônimo nos eventos

- **Contexto.** "Use dados fictícios ou exportação autorizada e pseudonimizada"; "sem gravar nome ou dado pessoal".
- **Escolha.** Eventos usam `ps-xxxxxx` (hash do ID interno). A ligação com o nome existe só na base acadêmica, usada pela interface do responsável.
- **Consequência.** O arquivo de eventos e a rota de rastreabilidade não expõem nome nem e-mail.

## D8. Testes isolados da demonstração

- **Contexto.** Na v5, `npm test` e `check:ai` reiniciavam a base que estava sendo apresentada.
- **Escolha.** Variável `ALERTA_DATA_DIR`; testes e `check:ai` usam pasta temporária.
- **Consequência.** Rodar a regressão durante a apresentação não apaga o estado da demonstração.

## D9. Autonomia em níveis no lugar de "tudo revisado" (revisa D1)

- **Contexto.** Na v6 tudo passava por revisão. Isso protegia o aluno, mas tirava a proatividade: simulando o semestre semana a semana, a fila chegava a cerca de 340 sugestões para 30 alunos, incluindo avisos puramente informativos ("sua entrega vence em 2 dias").
- **Alternativas.** (a) manter tudo revisado; (b) liberar tudo e permitir cancelar; (c) decidir por nível de risco da mensagem.
- **Escolha.** (c). Informativo e incentivo saem sozinhos; atenção passa por revisão rápida; crítico e coordenação **nunca** são automáticos, nem por configuração. As categorias automáticas são configuráveis em Proatividade; desmarcando todas, o sistema volta ao comportamento da v6.
- **Consequência.** No semestre simulado: 211 contatos automáticos, 31 sugestões pendentes no fim (354 consolidadas). Os envios continuam **simulados**, em linha com "não envie mensagens neste ensaio".

## D10. Lembrete de prazo antecipado, só para quem ainda não abriu o material

- **Contexto.** A regra semanal só reage depois da queda.
- **Escolha.** Todo dia simulado, para atividades com prazo em 2 dias (sexta, se cair no fim de semana e o aluno não aceitar fim de semana), lembrar quem não entregou **e** não abriu material da disciplina desde que a atividade abriu.
- **Consequência.** 182 lembretes no semestre; 68% tiveram a entrega feita em até 7 dias (reação = entrega, não só abrir o AVA).

## D11. Todo contato é acompanhado; sem reação, o caso sobe um degrau

- **Escolha.** Escada: 1 lembrete automático → 2 sugestão para a tutoria → 3 contato humano → 4 coordenação. A verificação acontece após `followUpDays` (7). Para incentivo não há escalonamento.
- **Consequência.** 58 escalonamentos no semestre simulado. A aluna-foco sobe na escada durante o sumiço (10/05–31/05) e recebe incentivo automático ao voltar.

## D12. Fila enxuta: substituir pendências antigas do mesmo aluno

- **Escolha.** Uma sugestão nova substitui as pendentes do mesmo aluno com nível igual ou menor; herda até 5 motivos dos últimos 21 dias que não se repetem. Casos críticos não aceitam decisão em lote.
- **Consequência.** No máximo 2 pendências por aluno; a sugestão substituída fica consultável ("Substituídas") e recusa decisão (409).

## D13. Previsão de queda por regressão logística em JavaScript

- **Contexto.** Antecipar quem vai reduzir a atividade, não só detectar a queda.
- **Alternativas.** (a) scikit-learn via Python; (b) regressão logística própria em JS.
- **Escolha.** (b), para funcionar e ser testável sem Python. Unidade: aluno × disciplina × semana (só com média ≥ 3 eventos); rótulo: média das 2 semanas seguintes ≤ metade da atual; sem rebalanceamento, para a saída ser probabilidade; validação temporal (treino nas semanas antigas, teste nas recentes).
- **Consequência.** Duas validações: **cruzada por aluno** (5 grupos; o aluno avaliado nunca está no treino) e **temporal** (semanas mais recentes fora do treino). A cruzada fica estável ao longo do semestre (AUC 0,76 em 18/05; 0,82 no fim). A temporal só é exibida como número com 10 ou mais quedas no período de teste; em 18/05 há apenas 4 e ela aparece como "inconclusiva" (o valor bruto seria 0,41). No fim do semestre: 1.185 exemplos, 87 quedas, AUC temporal 0,88. A probabilidade **não** aparece para o aluno.

## D14. Aprender com as decisões da tutoria, sem mudar nada sozinho

- **Escolha.** Com 12+ decisões, regressão logística estima a chance de aceite (usada na ordem da fila) e gera recomendações: liberar envio automático de categorias com aceite ≥ 90% em 8+ decisões; rever regras com descarte ≥ 60% em 5+ decisões. Aplicar depende de uma pessoa.
- **Consequência.** O botão "Simular decisões da tutoria" existe só para demonstração; as decisões ficam marcadas como simuladas.

## D15. Estratégia por perfil e oferta concreta na mensagem

- **Escolha.** Cada perfil do K-Means tem abordagem, tipo de lembrete e oferta (monitoria da disciplina, tutoria, grupo de estudo, plano da semana). Sem Python, aplica-se ao aluno a mesma regra de interpretação do centróide.
- **Consequência.** Mensagens de atenção sempre terminam com uma ajuda concreta e real (dados de `support` na base), sem inventar horários.

## D16. LLM opcional e sem dados pessoais

- **Escolha.** O LLM recebe só sinais agregados e escreve `{{nome}}`, substituído localmente; segue um guia de tom (sem "evasão", "risco" ou "reprovação"; uma oferta concreta; até 90 palavras). Sem chave ou com falha, o redator local responde. Mensagens a crítico não são reescritas automaticamente: o LLM só atua quando o revisor pede.
- **Consequência.** Funciona offline; com chave, melhora o texto sem expor identidade.

## D17. Consentimento, canal, horário e equidade

- **Escolha.** O aluno escolhe receber ou não automáticos, o canal (e-mail, push, WhatsApp institucional), o melhor horário e se aceita fim de semana; nada sai no horário de silêncio. A tela Impacto compara sugestões por aluno entre grupos (trabalha × não trabalha; forma de ingresso) pela razão menor ÷ maior, com alerta abaixo de 0,8.
- **Consequência.** Dois alunos da base recusaram automáticos e não recebem nenhum. No semestre simulado, as razões ficaram em 0,80 e 0,71: a segunda merece investigação (grupos pequenos, dados sintéticos).

## D18. Robustez para a apresentação (revisão de 13/11)

- **Contexto.** Revisão completa antes da apresentação final.
- **Correções.** (1) K-Means no 1º dia: variância zero gerava `NaN` e JSON inválido; agora vira `null` e a tela explica que ainda há um único grupo. (2) Troca rápida de telas: uma tela lenta podia sobrescrever a que o usuário abriu; cada carregamento agora tem um número e o resultado antigo é descartado. (3) Windows: comunicação Node ↔ Python forçada em UTF-8 (nomes com acento) e gravação com novas tentativas se antivírus/OneDrive segurar o arquivo. (4) Preferências e configurações recusam `"false"` em texto (antes virava verdadeiro). (5) Lembrete de prazo parado na fila expira quando o prazo passa. (6) Aluno sem nenhum evento na semana não recebe "risco previsto" (já está parado; as regras cuidam). (7) Validação cruzada por aluno como métrica principal do modelo de risco. (8) Textos sem "(s)", sem datas ISO e sem decimais com ponto; fila e resumo da tutoria mostram o motivo principal.
- **Consequência.** 49 testes; telas verificadas no início, no meio e no fim do semestre sem erro de console.

## D19. Versão de entrega fixada e execução registrada (revisão de 24/11, Aula 12)

- **Contexto.** A Aula 12 pede versão fixada, mesmos números no relatório e no roteiro, um caminho de restauração rápido e uma execução registrada para o caso de a demonstração ao vivo falhar.
- **Escolha.** (1) `prepareDemo` (`npm run demo` e botão "Preparar cenário da demonstração (18/05)") restaura a base e avança **semana a semana**, igual aos cliques do roteiro, para que o resultado seja o mesmo em qualquer forma (T38). (2) `npm run evidencias` gera `docs/execucao_registrada.md` a partir das mesmas funções da API, em pasta temporária, com versão, data e ambiente; as capturas em `docs/execucao_registrada/` vêm dessa mesma execução. (3) Tag `v7-final`: a matriz inteira foi reexecutada nessa versão e a coluna "Commit" aponta para ela. (4) A tela de revisão diz o que os dados permitem concluir e o que muda ao aceitar, ajustar ou descartar (pergunta da banca da trilha). (5) Concorrência coberta por teste (T39) e validação temporal inconclusiva coberta no T38.
- **Consequência.** 51 testes. O relatório, o roteiro e a execução registrada citam os mesmos números. Continuam pendentes as atividades que exigem pessoas (sessão de usabilidade, revisão cruzada, revisão do relatório), com fichas em `docs/fichas/`.
