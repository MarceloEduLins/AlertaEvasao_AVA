# Roteiro da demonstração — v7 (até 7 minutos)

Abertura em uma frase: *"O sistema cuida sozinho do que é informativo, prepara o que precisa de julgamento e acompanha cada contato até o aluno reagir; quem decide os casos sérios é sempre uma pessoa."*

## Preparação

```bash
npm run reset-data
npm start
```

Abra http://localhost:3000. Não rode a demonstração sobre uma base já avançada.

## 1. Proatividade automática (informativo)

1. **Início**, 23/02: nada para revisar. Clique em **Avançar 1 semana** duas vezes.
2. **Envios**: os primeiros **lembretes de prazo** saíram sozinhos, cada um com canal, data e horário escolhidos pelo aluno. Abra um e mostre que é só informação ("vence em 2 dias; ainda não encontramos a entrega").
3. Diga: *"isso não passou pela tutoria porque não tem julgamento sobre o aluno; e é simulado, nada sai de verdade."*

## 2. Fila enxuta e decisão humana (atenção e crítico)

4. Avance até **18/05/2026** (12 cliques em "Avançar 1 semana").
5. **Início**: resumo semanal da tutoria ("N alunos precisam de você") e a fila por prioridade.
6. **Revisão**: o primeiro cartão é o **caso crítico** da Ana Ribeiro. Mostre nível, prioridade, perfil, motivos (inclusive os herdados de sugestões anteriores), período e qualidade da coleta. Preencha o responsável e a observação e clique em **Registrar contato humano**.
7. Num cartão de **atenção**: **Ajustar texto → Reescrever com IA** (redator local ou LLM) → **Salvar ajuste**. A mensagem é agendada no canal do aluno.
8. Selecione alguns cartões não críticos e use **Aceitar selecionadas** (lote). Mostre que crítico não tem caixa de seleção.

## 3. IA

9. **Perfis e IA → Agrupamento**: mapa PCA com centros; radar e mapa de calor de cada grupo; cotovelo e silhouette justificam k = 5; "Do perfil à ação" mostra a estratégia usada nas mensagens.
10. **Previsão de queda**: AUC na validação por aluno (cerca de 0,76 em 18/05; acima de 0,7 já ordena bem), peso das variáveis e alunos com risco alto. A validação temporal aparece "inconclusiva" nessa data porque ainda há poucas quedas: explique que isso é honestidade do método. Diga: *"o aluno nunca vê essa probabilidade."*
11. **Aprendizado com a tutoria**: clique em **Simular decisões da tutoria** e mostre aceite por categoria e recomendações.

## 4. Escada e retomada

12. **Aluno → Ana Ribeiro → Contatos e decisões**: lembretes sem reação viraram escalonamento.
13. Avance 3 semanas (08/06): a Ana volta ao AVA e recebe automaticamente **"Que bom ver você de volta ao AVA"** (incentivo).

## 5. Visão do aluno

14. **Aluno → Ver como o aluno vê** (Portal): entregas atrasadas e da semana, plano de 7 dias, mensagens recebidas, apoio disponível e grupo de estudo.
15. Assistente: clique em "Monta um plano de estudo" e pergunte "quantas faltas posso ter?".
16. Preferências: troque o canal para WhatsApp; os próximos lembretes saem por lá.

## 6. Medir e configurar

17. **Impacto**: reação aos contatos por categoria, contatos por semana, descarte por regra e **equidade** (razão abaixo de 0,8 acende alerta).
18. **Proatividade**: níveis de autonomia; crítico e coordenação travados como humanos. Desmarcando tudo, volta ao comportamento da v6.

## Casos limite e de erro (da v6, mantidos)

- Faixa semanal da Ana: **23/03** com hachura (exportação parada), **Descoberta da Computação em 04/05** com hachura (turma sem eventos): dado ausente não é zero.
- **Coleta do AVA → Usar arquivo de exemplo → Validar sem importar**: 5 aceitos, 1 duplicado, 4 rejeitados com motivo.

## O que está pronto, simulado e testado

- **Pronto**: tudo acima.
- **Simulado**: eventos, notas, faltas, falhas de coleta, perfil socioeconômico, envios e o efeito dos lembretes.
- **Testado**: `npm test` (49 testes; cenários T01–T37 em `docs/evidencias.csv`).
- **Limitação**: reação no AVA não é prova de que o apoio funcionou; a previsão estima queda de atividade, não evasão.
