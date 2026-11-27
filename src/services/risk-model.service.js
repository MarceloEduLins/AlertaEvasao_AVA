/**
 * Previsão antecipada: chance de o aluno REDUZIR a atividade no AVA nas próximas 2 semanas.
 *
 * A regra semanal (ava-rules.suggest) só enxerga a queda depois que ela acontece. Este modelo
 * aprende com as trajetórias semanais da própria turma: para cada aluno, disciplina e semana
 * completa t (com atividade média ≥ 3), usa o comportamento até t e verifica t+1 e t+2.
 *
 *   rótulo = 1 se a média de eventos em t+1 e t+2 ficou ≤ metade da média de t-1 e t
 *
 * O risco do aluno é o da disciplina com maior chance de queda.
 * Modelo: regressão logística (ml.js) sem rebalanceamento, para a saída ser uma probabilidade
 * calibrada (quedas são raras: cerca de 8% dos exemplos). Validação temporal: treina nas
 * semanas mais antigas (70%) e mede AUC nas semanas rotuladas mais recentes; depois retreina com tudo
 * para prever a semana atual. Semanas com coleta incompleta ou sem histórico são puladas
 * (dado ausente não vira zero).
 */
const repository = require('../repositories/academic.repository');
const rules = require('./ava-rules');
const ava = require('./ava.service');
const ml = require('./ml');

const FEATURES = [
  ['eventos', 'Eventos na semana (disciplina)'],
  ['base', 'Média das 2 semanas anteriores'],
  ['razao', 'Semana ÷ média anterior'],
  ['tendencia', 'Variação em 2 semanas'],
  ['diasAtivos', 'Dias ativos na semana'],
  ['pendencias', 'Pendências por prazo na disciplina'],
  ['totalAluno', 'Eventos do aluno em todas as disciplinas'],
  ['disciplinasAtivas', 'Disciplinas com atividade']
];
const MIN_EXAMPLES = 60;
const MIN_ACTIVE = 3; // abaixo disso a disciplina já está parada: as regras cuidam, o modelo não prevê

let cache = { key: null, result: null };

function seriesFor(data, agg, student, weeks) {
  const bySubject = {};
  for (const subject of data.subjects) {
    bySubject[subject.id] = weeks.map((week) => {
      const r = ava.weekIndicators(data, agg, student, subject.id, week);
      return r.value ? { week, eventos: r.value.eventos, diasAtivos: r.value.diasAtivos } : null;
    });
  }
  const totals = weeks.map((_, i) => {
    const values = data.subjects.map((s) => bySubject[s.id][i]).filter(Boolean);
    if (!values.length) return null;
    return { total: values.reduce((sum, v) => sum + v.eventos, 0), ativas: values.filter((v) => v.eventos > 0).length };
  });
  return { bySubject, totals };
}

function pendingAt(data, agg, student, subjectId, week) {
  const deliveries = agg.deliveriesByStudent.get(student.pseudoId) || [];
  const activities = (data.activities || []).filter((a) => a.subjectId === subjectId);
  return rules.pendingFromDeadlines(activities, deliveries, rules.weekEnd(week)).count;
}

function featureRow(data, agg, student, subjectId, s, totals, t) {
  const base = (s[t - 1].eventos + s[t - 2].eventos) / 2;
  return [
    s[t].eventos,
    base,
    s[t].eventos / Math.max(1, base),
    s[t].eventos - s[t - 2].eventos,
    s[t].diasAtivos,
    pendingAt(data, agg, student, subjectId, s[t].week),
    totals[t]?.total ?? 0,
    totals[t]?.ativas ?? 0
  ];
}

const nowMean = (s, t) => (s[t - 1].eventos + s[t].eventos) / 2;
function label(s, t) {
  const next = (s[t + 1].eventos + s[t + 2].eventos) / 2;
  return next <= 0.5 * nowMean(s, t) ? 1 : 0;
}

function riskLevel(prob) {
  if (prob >= 0.5) return 'alto';
  if (prob >= 0.25) return 'moderado';
  return 'baixo';
}

function buildModel() {
  const data = repository.readData();
  const key = `${repository.readEvents().length}|${data.simulation.currentDate}|${data.simulation.collectionLog?.length}`;
  if (cache.key === key) return cache.result;

  const agg = ava.aggregateAll(data);
  const lastComplete = rules.addDays(rules.weekStart(data.simulation.currentDate), -7);
  const first = rules.weekStart(data.simulation.startDate);
  const weeks = [];
  for (let w = first; w <= lastComplete; w = rules.addDays(w, 7)) weeks.push(w);

  const examples = [];
  const latest = [];
  for (const student of data.students) {
    const { bySubject, totals } = seriesFor(data, agg, student, weeks);
    for (const subject of data.subjects) {
      const s = bySubject[subject.id];
      for (let t = 2; t < s.length; t += 1) {
        if (!s[t] || !s[t - 1] || !s[t - 2] || nowMean(s, t) < MIN_ACTIVE) continue;
        const x = featureRow(data, agg, student, subject.id, s, totals, t);
        if (t + 2 < s.length && s[t + 1] && s[t + 2]) examples.push({ x, y: label(s, t), t, studentIdx: data.students.indexOf(student) });
        // Aluno sem nenhum evento na semana já está parado: as regras (inatividade) cuidam; não há "queda" a prever.
        if (t === s.length - 1 && (totals[t]?.total ?? 0) > 0) latest.push({ studentId: student.id, subjectId: subject.id, x, week: s[t].week });
      }
    }
  }

  const positives = examples.filter((e) => e.y === 1).length;
  const base = { features: FEATURES.map(([k, l]) => ({ key: k, label: l })), examples: examples.length, positives, weeksAvailable: weeks.length, asOfWeek: lastComplete, unit: 'aluno × disciplina × semana' };
  if (examples.length < MIN_EXAMPLES || positives < 5 || positives === examples.length) {
    const result = { ...base, ready: false, reason: examples.length < MIN_EXAMPLES ? `Ainda há poucas semanas completas e comparáveis para treinar (${examples.length} exemplos; mínimo ${MIN_EXAMPLES}). Avance o semestre.` : 'Ainda não há exemplos suficientes de queda e de estabilidade para treinar.', predictions: {} };
    cache = { key, result };
    return result;
  }

  // Validação temporal: as semanas rotuladas mais recentes ficam de fora do treino.
  const ts = [...new Set(examples.map((e) => e.t))].sort((a, b) => a - b);
  const cut = ts[Math.max(1, Math.floor(ts.length * 0.7))] ?? ts.at(-1);
  const train = examples.filter((e) => e.t < cut);
  const test = examples.filter((e) => e.t >= cut);
  let holdout = null;
  if (train.length >= 30 && train.some((e) => e.y) && train.some((e) => !e.y) && test.some((e) => e.y) && test.some((e) => !e.y)) {
    const m = ml.trainLogistic(train.map((e) => e.x), train.map((e) => e.y), { classWeight: 'none' });
    const probs = test.map((e) => ml.predictProba(m, e.x));
    holdout = { fromWeek: weeks[cut], n: test.length, positives: test.filter((e) => e.y).length, auc: ml.auc(test.map((e) => e.y), probs), accuracy: ml.accuracy(test.map((e) => e.y), probs) };
  }

  // Validação cruzada por aluno (5 grupos): o aluno avaliado nunca está no treino. Mais estável que a
  // temporal quando há poucas quedas recentes; as duas são mostradas.
  let crossValidation = null;
  {
    const yAll = [];
    const pAll = [];
    for (let fold = 0; fold < 5; fold += 1) {
      const tr = examples.filter((e) => e.studentIdx % 5 !== fold);
      const te = examples.filter((e) => e.studentIdx % 5 === fold);
      if (!te.length || !tr.some((e) => e.y) || !tr.some((e) => !e.y)) continue;
      const m = ml.trainLogistic(tr.map((e) => e.x), tr.map((e) => e.y), { classWeight: 'none', epochs: 400 });
      te.forEach((e) => { yAll.push(e.y); pAll.push(ml.predictProba(m, e.x)); });
    }
    if (yAll.some(Boolean) && yAll.some((v) => !v)) crossValidation = { folds: 5, n: yAll.length, positives: yAll.filter(Boolean).length, auc: ml.auc(yAll, pAll), accuracy: ml.accuracy(yAll, pAll) };
  }
  if (holdout) holdout.conclusive = holdout.positives >= 10;

  const model = ml.trainLogistic(examples.map((e) => e.x), examples.map((e) => e.y), { classWeight: 'none' });
  const trainProbs = examples.map((e) => ml.predictProba(model, e.x));
  const predictions = {};
  for (const item of latest) {
    const prob = ml.predictProba(model, item.x);
    const current = predictions[item.studentId];
    const entry = { subjectId: item.subjectId, prob: Number(prob.toFixed(3)), features: Object.fromEntries(FEATURES.map(([k], j) => [k, Number(item.x[j].toFixed(2))])) };
    if (!current) predictions[item.studentId] = { prob: entry.prob, level: riskLevel(entry.prob), week: item.week, subjectId: item.subjectId, features: entry.features, subjects: [entry] };
    else {
      current.subjects.push(entry);
      if (entry.prob > current.prob) Object.assign(current, { prob: entry.prob, level: riskLevel(entry.prob), subjectId: item.subjectId, features: entry.features });
    }
  }
  Object.values(predictions).forEach((p) => p.subjects.sort((a, b) => b.prob - a.prob));

  const result = {
    ...base,
    ready: true,
    algorithm: 'Regressão logística (L2)',
    horizon: '2 semanas',
    training: { auc: ml.auc(examples.map((e) => e.y), trainProbs), accuracy: ml.accuracy(examples.map((e) => e.y), trainProbs) },
    holdout,
    crossValidation,
    importance: ml.featureImportance(model, FEATURES.map(([, l]) => l)),
    predictions
  };
  cache = { key, result };
  return result;
}

function predictionFor(studentId) {
  const model = buildModel();
  return model.ready ? model.predictions[studentId] || null : null;
}

module.exports = { buildModel, predictionFor, riskLevel, FEATURES };
