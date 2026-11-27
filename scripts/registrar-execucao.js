// Execução registrada (Aula 12): roda o caso central, o caso de fronteira (histórico ausente),
// o caso de erro (CSV inválido) e a revisão humana numa PASTA TEMPORÁRIA e grava o que foi
// observado em docs/execucao_registrada.md, com versão, dados e procedimento.
// Serve de evidência conferível e de plano B se a demonstração ao vivo falhar.
//
// Uso: npm run evidencias              (inclui npm test, ~2 min)
//      npm run evidencias -- --sem-testes
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
process.env.ALERTA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'alerta-registro-'));

const repository = require('../src/repositories/academic.repository');
const simulation = require('../src/services/simulation.service');
const avaService = require('../src/services/ava.service');
const outreach = require('../src/services/outreach.service');
const riskModel = require('../src/services/risk-model.service');
const impact = require('../src/services/impact.service');

const withTests = !process.argv.includes('--sem-testes');
const started = new Date();
const out = [];
const w = (line = '') => out.push(line);
const br = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
const pct = (num, den) => (den ? `${((num / den) * 100).toFixed(0)}% (${num} de ${den})` : '—');
const short = (name) => String(name || '')
  .replace('Experiência Criativa: Navegando na Computação', 'Experiência Criativa')
  .replace('Descoberta e Evolução da Computação', 'Descoberta da Computação')
  .replace('Modelagem de Fenômenos Físicos', 'Modelagem Física')
  .replace('Leitura e Escrita Acadêmica', 'Leitura e Escrita');
const dec = (v, d = 2) => (v == null ? '—' : Number(v).toFixed(d).replace('.', ','));
const cell = (v) => (v ? `${v.eventos} ev. / ${v.diasAtivos} d` : 'ausente');

function version() {
  const pkg = require('../package.json');
  try {
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    // Ignora o próprio arquivo gerado: regenerá-lo não deve marcar a versão como alterada.
    const dirty = execFileSync('git', ['status', '--porcelain', '--', '.', ':(exclude)docs/execucao_registrada.md'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    let tag = '';
    try { tag = execFileSync('git', ['describe', '--tags', '--exact-match', 'HEAD'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* sem tag */ }
    return `${pkg.version}, commit ${commit}${tag ? ` (tag ${tag})` : ''}${dirty ? ' (com alterações locais não commitadas)' : ''}`;
  } catch {
    return `${pkg.version} (cópia sem histórico git)`;
  }
}

function weeklyTable(weekly) {
  w('| Disciplina | Semana anterior | Semana atual | Pendências | Estado | Motivo ou dado ausente |');
  w('|---|---|---|---|---|---|');
  for (const s of weekly.subjects) {
    const why = s.resultado.estado === 'incompleto' ? s.dadosIncompletos.join('; ') : (s.resultado.motivos || []).join(' e ') || '—';
    w(`| ${short(s.subjectName)} | ${cell(s.anterior)} | ${cell(s.atual)} | ${s.pendencias ? s.pendencias.count : 'desconhecidas'} | ${s.resultado.estado} | ${why} |`);
  }
}

/* ——— 1. Caso central ——— */
const seed = require('../src/data/academic.seed.json');
w('# Execução registrada');
w();
w(`- **Versão:** ${version()}`);
w(`- **Base:** \`src/data/academic.seed.json\` (meta ${seed.meta?.version}) e \`src/data/ava-events.seed.json\`, restauradas em pasta temporária; a demonstração em \`src/data\` não é alterada.`);
w(`- **Ambiente:** Node.js ${process.version}, ${process.platform}.`);
w(`- **Gerado em:** ${started.toISOString().slice(0, 16).replace('T', ' ')} (UTC) por \`npm run evidencias\`.`);
w('- **Procedimento:** restaurar a base → avançar semana a semana até 18/05/2026 (`simulation.prepareDemo`) → consultar e decidir pelas mesmas funções usadas pela API. As regras de sucesso estão definidas na matriz `docs/evidencias.csv` antes da execução.');
w();

simulation.prepareDemo('2026-05-18');
let data = repository.readData();
const ana = data.students.find((s) => s.id === 's1');
const weekly = avaService.getStudentWeekly('s1');
w('## 1. Caso central: sugestão revisável para a aluna-foco (18/05/2026)');
w();
w(`Aluna **${ana.name}** (pseudônimo \`${ana.pseudoId}\`). Comparação ${br(weekly.periodo.anterior.inicio)}–${br(weekly.periodo.anterior.fim)} → ${br(weekly.periodo.atual.inicio)}–${br(weekly.periodo.atual.fim)}; coleta: anterior **${weekly.coleta.anterior.status}**, atual **${weekly.coleta.atual.status}**. Estado geral: **${weekly.estado}**.`);
w();
weeklyTable(weekly);
w();
const anaPending = data.notifications.filter((n) => n.studentId === 's1' && n.status === 'pending_review');
const anaItem = anaPending[0];
w(`Na fila: **${anaPending.length}** sugestão pendente para a aluna (\`${anaItem?.id}\`, nível **${anaItem?.tier}**). Motivos registrados:`);
w();
(anaItem?.evidence?.motivos || []).forEach((m) => w(`- ${m.summary}${m.herdado ? ` _(herdado de ${br(m.desde)})_` : ''}`));
w();
w('**Alcance:** os dados mostram mudança na atividade registrada no AVA no período, nas disciplinas com coleta completa. Não mostram causa nem indicam evasão.');
w();

/* ——— 2. Revisão humana: o que muda em cada decisão ——— */
w('## 2. Revisão humana: aceitar, ajustar e descartar');
w();
const pending = data.notifications.filter((n) => n.status === 'pending_review');
const attention = pending.filter((n) => n.tier === 'atencao');
const today = data.simulation.currentDate;
const review = (n, decision, note, body) => repository.saveReview(n.id, { decision, reviewer: 'Ensaio registrado', note, decidedAt: new Date().toISOString(), simulatedDate: today }, decision === 'descartar' ? null : body ?? n.body, outreach.onReviewed);
const cases = [
  [anaItem, 'aceitar', 'Contato telefônico registrado no ensaio.'],
  [attention[0], 'ajustar', 'Texto encurtado pelo revisor.', 'Olá! Vimos que algumas entregas ficaram para trás. Quer ajuda para reorganizar a semana? A tutoria atende de segunda a sexta, 13h às 17h.'],
  [attention[1], 'descartar', 'Aluno já procurou a tutoria nesta semana.']
].filter(([n]) => n);
w('| Sugestão | Nível | Decisão | Situação gravada | Envio | Acompanhamento |');
w('|---|---|---|---|---|---|');
for (const [n, decision, note, body] of cases) {
  const r = review(n, decision, note, body).notification;
  const envio = r.humanContact ? 'contato humano registrado (nada enviado pelo sistema)' : r.delivery ? `simulado: ${r.delivery.channel}, ${br(r.delivery.date)} ${r.delivery.time}` : 'nenhum';
  w(`| \`${r.id}\` | ${r.tier} | ${decision} | ${r.status}${r.finalBody && decision === 'ajustar' ? ' (texto final = texto do revisor)' : ''} | ${envio} | ${r.followUp ? `verificar reação até ${br(r.followUp.checkOn)}` : '—'} |`);
}
const again = repository.saveReview(anaItem.id, { decision: 'descartar', reviewer: 'Outra pessoa', note: 'teste', simulatedDate: today }, null);
w();
w(`Segunda decisão sobre \`${anaItem.id}\`: **${again.error === 'already_reviewed' ? 'recusada (a API responde 409)' : 'ACEITA — FALHA'}**; a decisão registrada não é sobrescrita.`);
w();

/* ——— 3. Fronteira: histórico disponível × ausente ——— */
w('## 3. Caso de fronteira: histórico ausente não vira zero');
w();
const late = data.students.find((s) => s.avaHistoryFrom);
const before = avaService.getStudentWeekly(late.id, { referenceDate: '2026-04-13' });
const after = avaService.getStudentWeekly(late.id, { referenceDate: '2026-05-04' });
w(`**${late.name}** tem histórico do AVA só a partir de ${br(late.avaHistoryFrom)}.`);
w();
w(`- Análise em 13/04/2026 (semanas ${br(before.periodo.anterior.inicio)} e ${br(before.periodo.atual.inicio)}): estado **${before.estado}**; motivo: ${[...new Set(before.subjects.flatMap((s) => s.dadosIncompletos))].join('; ')}.`);
w(`- Análise em 04/05/2026 (histórico disponível): estado **${after.estado}**; ${after.subjects.filter((s) => s.atual).length} de ${after.subjects.length} disciplinas com indicadores conhecidos.`);
const march = avaService.getStudentWeekly('s1', { referenceDate: '2026-03-30' });
w(`- Falha de exportação em 25–26/03: análise de ${br(march.periodo.atual.inicio)}–${br(march.periodo.atual.fim)} com coleta **${march.coleta.atual.status}** (${march.coleta.atual.collectedDays} de 7 dias com coleta) → estado **${march.estado}** para a aluna-foco.`);
const decFlag = weekly.subjects.find((s) => s.subjectId === 'dec');
w(`- Disciplina sem nenhum evento da turma (04–10/05): ${short(decFlag.subjectName)} fica **${decFlag.resultado.estado}** ("${decFlag.dadosIncompletos.join('; ')}").`);
w();

/* ——— 4. Caso de erro: importação ——— */
w('## 4. Caso de erro: importação de CSV com linhas inválidas');
w();
const csv = fs.readFileSync(path.join(ROOT, 'dados_demo', 'eventos_ava_demo.csv'), 'utf8');
const imp = avaService.importEvents(csv, { dryRun: true });
w(`Arquivo \`dados_demo/eventos_ava_demo.csv\` (${imp.recebidos} linhas), modo "validar sem importar": **${imp.aceitos} aceitas, ${imp.duplicados.length} ${imp.duplicados.length === 1 ? 'duplicada' : 'duplicadas'}, ${imp.rejeitados.length} rejeitadas**. Nada foi gravado.`);
w();
(imp.rejeitados || []).forEach((r) => w(`- Linha ${r.linha}${r.id ? ` (\`${r.id}\`)` : ''}: ${r.motivo}`));
(imp.duplicados || []).forEach((d) => w(`- Linha ${d.linha} (\`${d.id}\`): ID já recebido, ignorado`));
w();

/* ——— 5. Proatividade e IA em 18/05 ——— */
const fresh = () => { simulation.prepareDemo('2026-05-18'); return repository.readData(); };
data = fresh();
const c = (fn) => data.notifications.filter(fn).length;
const risk = riskModel.buildModel();
w('## 5. Proatividade e modelo de risco em 18/05/2026 (sem decisões humanas)');
w();
w(`- Lembretes automáticos (envio simulado): **${c((n) => n.status === 'auto_sent')}**, dos quais ${c((n) => n.kind === 'prazo' && n.status === 'auto_sent')} de prazo.`);
w(`- Fila de revisão: **${c((n) => n.status === 'pending_review')}** pendentes; ${c((n) => n.status === 'superseded')} consolidadas em sugestões mais novas; ${c((n) => n.status === 'pending_review' && n.tier === 'critico')} em nível crítico.`);
w(`- Modelo de risco: ${risk.examples} exemplos (aluno × disciplina × semana), ${risk.positives} quedas; AUC na validação cruzada por aluno **${dec(risk.crossValidation?.auc)}**; validação temporal ${risk.holdout?.conclusive ? `AUC ${dec(risk.holdout.auc)}` : `inconclusiva (${risk.holdout?.positives ?? 0} quedas no período de teste; mínimo 10)`}.`);
w();

/* ——— 6. Semestre completo ——— */
repository.resetData();
for (let i = 0; i < 30; i += 1) {
  const st = simulation.advance(7);
  if (st.simulation.currentDate >= st.simulation.endDate) break;
}
data = repository.readData();
const sum = impact.summary();
const e = sum.effectiveness;
const prazo = e.byKind.find((k) => k.key === 'prazo');
const riskEnd = riskModel.buildModel();
w(`## 6. Semestre completo até ${br(data.simulation.currentDate)} (semana a semana, sem decisões humanas)`);
w();
w(`- Contatos automáticos: **${c((n) => n.status === 'auto_sent')}**; pendentes no fim: **${c((n) => n.status === 'pending_review')}**; consolidadas: ${c((n) => n.status === 'superseded')}; escalonamentos: ${c((n) => n.origin === 'escalation')}.`);
w(`- Acompanhamentos encerrados com reação no AVA: **${pct(e.reacted, e.closed)}**; mediana até a reação: ${String(e.medianDays).replace('.', ',')} ${Number(e.medianDays) === 1 ? 'dia' : 'dias'}.`);
if (prazo) w(`- Lembrete de prazo seguido de entrega em até 7 dias: **${pct(prazo.reacted, prazo.closed)}**.`);
w(`- Modelo de risco: ${riskEnd.examples} exemplos, ${riskEnd.positives} quedas; AUC validação por aluno ${dec(riskEnd.crossValidation?.auc)}; temporal ${dec(riskEnd.holdout?.auc)} (${riskEnd.holdout?.positives} quedas no teste).`);
w(`- Equidade (sugestões por aluno, razão menor ÷ maior): ${sum.fairness.map((f) => `${f.label.toLowerCase()} ${dec(f.disparityRatio)}${f.alert ? ' (abaixo de 0,80: investigar)' : ''}`).join('; ')}.`);
w();
w('> O efeito dos lembretes na simulação é programado (+0,25 na regularidade por até 6 dias). A taxa de reação mostra que o acompanhamento funciona como mecanismo, não que o apoio é eficaz.');
w();

/* ——— 7. Testes ——— */
w('## 7. Testes automatizados');
w();
if (withTests) {
  const run = spawnSync(process.execPath, ['--test', '--test-concurrency=1'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ALERTA_DATA_DIR: '' } });
  const pick = (k) => (run.stdout.match(new RegExp(`^# ${k} (\\d+)`, 'm')) || [])[1];
  w(`\`npm test\`: **${pick('pass')} de ${pick('tests')} aprovados**, ${pick('fail')} ${Number(pick('fail')) === 1 ? 'falha' : 'falhas'}. Cenários T01–T39 em \`docs/evidencias.csv\`.`);
} else {
  w('Não executados nesta geração (`--sem-testes`). Rode `npm test`.');
}
w();

fs.writeFileSync(path.join(ROOT, 'docs', 'execucao_registrada.md'), `${out.join('\n')}\n`);
fs.rmSync(process.env.ALERTA_DATA_DIR, { recursive: true, force: true });
console.log(`docs/execucao_registrada.md gerado em ${((Date.now() - started) / 1000).toFixed(1)} s.`);
