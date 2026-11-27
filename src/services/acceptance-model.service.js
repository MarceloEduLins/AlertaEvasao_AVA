/**
 * Aprender com as decisões da tutoria.
 *
 * Cada "aceitar/ajustar" (1) ou "descartar" (0) é um rótulo. Com decisões suficientes, uma
 * regressão logística estima a CHANCE DE ACEITE das sugestões pendentes. Isso serve para:
 *   1. ordenar a fila (o que provavelmente vira contato aparece antes);
 *   2. apontar regras com muito descarte (provável falso positivo);
 *   3. recomendar liberar o envio automático de categorias que a tutoria sempre aceita
 *      (nunca para crítico/coordenação). A recomendação só vale depois que uma pessoa aplica.
 */
const repository = require('../repositories/academic.repository');
const proactive = require('./proactive.service');
const ml = require('./ml');

const KIND_KEYS = ['frequencia_lembrete', 'frequencia', 'nota', 'inatividade', 'ava_semana', 'previsao', 'escalonamento', 'resumo', 'manual'];
const LEVELS = ['reminder', 'attention', 'critical'];
const FEATURE_NAMES = [
  'Nível de autonomia', 'Sinal de lembrete', 'Sinal de atenção', 'Sinal crítico', ...KIND_KEYS.map((k) => `Categoria: ${proactive.KINDS[k]?.label || k}`),
  'Quantidade de motivos', 'Coleta da semana completa', 'Veio de escalonamento', 'Risco previsto (IA)'
];
const MIN_DECISIONS = 12;
const ACCEPTED = new Set(['approved', 'adjusted']);

function features(n) {
  return [
    proactive.TIERS[n.tier]?.rank ?? 2,
    ...LEVELS.map((l) => (n.level === l ? 1 : 0)),
    ...KIND_KEYS.map((k) => (n.kind === k ? 1 : 0)),
    (n.evidence?.motivos || []).length || 1,
    n.evidence?.coleta?.atual === 'completa' ? 1 : 0,
    n.escalatedFrom ? 1 : 0,
    Number.isFinite(n.ai?.risk) ? n.ai.risk : 0.3
  ];
}

function isReviewed(n) { return Boolean(n.review) && n.origin !== 'automatic_send'; }

let cache = { key: null, result: null };

function buildModel() {
  const data = repository.readData();
  const decided = (data.notifications || []).filter(isReviewed);
  const key = `${decided.length}|${decided[0]?.id || ''}|${(data.settings?.autonomy?.autoKinds || []).join(',')}`;
  if (cache.key === key) return cache.result;

  const y = decided.map((n) => (ACCEPTED.has(n.status) ? 1 : 0));
  const positives = y.filter(Boolean).length;
  const byKind = {};
  decided.forEach((n, i) => {
    const k = n.kind || 'manual';
    byKind[k] ||= { kind: k, label: proactive.KINDS[k]?.label || k, decisions: 0, accepted: 0, discarded: 0 };
    byKind[k].decisions += 1;
    if (y[i]) byKind[k].accepted += 1; else byKind[k].discarded += 1;
  });
  const kinds = Object.values(byKind).map((k) => ({ ...k, acceptanceRate: k.decisions ? k.accepted / k.decisions : null })).sort((a, b) => b.decisions - a.decisions);

  const autoKinds = new Set(data.settings?.autonomy?.autoKinds || []);
  const recommendations = [];
  for (const k of kinds) {
    const tier = proactive.KINDS[k.kind]?.tier;
    if (k.decisions >= 8 && k.acceptanceRate >= 0.9 && !autoKinds.has(k.kind) && tier && !proactive.NEVER_AUTO.has(tier) && k.kind !== 'escalonamento' && k.kind !== 'manual') {
      recommendations.push({ type: 'liberar_auto', kind: k.kind, label: k.label, text: `A tutoria aceitou ${Math.round(k.acceptanceRate * 100)}% de ${k.decisions} sugestões de "${k.label}". Dá para liberar o envio automático dessa categoria (situações críticas continuam na revisão).` });
    }
    if (k.decisions >= 5 && k.acceptanceRate <= 0.4) {
      recommendations.push({ type: 'revisar_regra', kind: k.kind, label: k.label, text: `"${k.label}" foi descartada em ${Math.round((1 - k.acceptanceRate) * 100)}% de ${k.decisions} decisões. Vale revisar o critério dessa regra com a equipe pedagógica.` });
    }
  }

  const base = { decisions: decided.length, accepted: positives, discarded: decided.length - positives, kinds, recommendations, minDecisions: MIN_DECISIONS };
  if (decided.length < MIN_DECISIONS || positives === 0 || positives === decided.length) {
    const result = { ...base, ready: false, reason: decided.length < MIN_DECISIONS ? `O modelo aprende depois de ${MIN_DECISIONS} decisões (há ${decided.length}).` : 'Ainda não há decisões dos dois tipos (aceite e descarte) para aprender a diferença.' };
    cache = { key, result };
    return result;
  }
  const X = decided.map(features);
  const model = ml.trainLogistic(X, y, { epochs: 500 });
  const probs = X.map((row) => ml.predictProba(model, row));
  const result = {
    ...base,
    ready: true,
    algorithm: 'Regressão logística (L2, classes balanceadas)',
    training: { accuracy: ml.accuracy(y, probs), auc: ml.auc(y, probs) },
    importance: ml.featureImportance(model, FEATURE_NAMES).slice(0, 6),
    model
  };
  cache = { key, result };
  return result;
}

/** Chance de aceite de uma sugestão pendente (null enquanto o modelo não tem dados). */
function acceptanceFor(notification, built = buildModel()) {
  if (!built.ready) return null;
  return Number(ml.predictProba(built.model, features(notification)).toFixed(3));
}

function publicSummary(built = buildModel()) {
  const { model, ...rest } = built;
  return rest;
}

module.exports = { buildModel, acceptanceFor, publicSummary, features, FEATURE_NAMES };
