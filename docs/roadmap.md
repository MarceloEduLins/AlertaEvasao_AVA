# Roadmap

## v7 — implementado

- níveis de autonomia: informativo e incentivo automáticos (envio simulado); atenção com revisão; crítico e coordenação sempre humanos;
- lembretes de prazo antecipados para quem não entregou nem abriu o material;
- acompanhamento de todo contato e escada de escalonamento (lembrete → tutoria → contato humano → coordenação);
- fila enxuta: substituição de pendências antigas, prioridade, decisão em lote, agrupamento por aluno, resumo semanal da tutoria;
- IA: previsão de queda em 2 semanas e chance de aceite (regressão logística com validação), estratégias por perfil do K-Means, redator local e LLM opcional sem dados pessoais;
- portal do aluno com plano de 7 dias, assistente, grupos de estudo, monitorias e preferências (consentimento, canal, horário, fim de semana);
- tela Impacto: reação, descarte por regra, equidade e séries semanais;
- gráficos novos nos perfis: PCA com centros, radar por grupo, mapa de calor dos centros, distribuição por variável, cotovelo, silhouette por k e por aluno, cargas do PCA.

## v6 — base mantida

Eventos do AVA com deduplicação, completude da coleta, pendências por prazo, sugestão revisável, revisão humana, importação CSV, matriz T01–T21.

## Próximos passos

| Item | Responsável | Impacto | Próximo passo |
|---|---|---|---|
| Sessões de validação com tutores (Aula 10) | Equipe | Saber se a fila e os níveis fazem sentido para quem revisa | Aplicar `docs/fichas/sessao_usabilidade.md` |
| Canal real de envio | Equipe + instituição | Contato de verdade | SMTP institucional / push no app, com opt-in |
| Medir eficácia do contato | Equipe | Saber se o apoio ajuda, não só se há reação | Comparar com grupo sem lembrete em piloto |
| Treinar previsão com semestres reais | Instituição | Modelo estável desde o início do semestre | Exportação histórica pseudonimizada |
| Calibrar cortes (50%, base 5, risco 0,5) | Equipe + docente | Menos falsos sinais | Usar as recomendações do modelo de aceite |
| Banco de dados com transação | Equipe | Concorrência entre processos | PostgreSQL |
| Autenticação e perfis (tutor, coordenação, aluno) | Equipe | Saber quem decide; portal com login | Login institucional |
