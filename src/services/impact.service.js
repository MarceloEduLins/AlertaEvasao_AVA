/**
 * Medir se funciona.
 *
 *  - Efetividade: dos contatos com acompanhamento encerrado, quantos tiveram reação no AVA
 *    dentro do prazo (padrão: 7 dias) e em quanto tempo.
 *  - Taxa de descarte por categoria: regra muito descartada = provável falso positivo.
 *  - Equidade: o sistema sinaliza mais um grupo de alunos do que outro? Compara taxas entre
 *    grupos (trabalha / não trabalha; forma de ingresso) pela razão menor ÷ maior ("regra dos 4/5":
 *    abaixo de 0,8 merece investigação). Os atributos são sintéticos, apenas para o método.
 *  - Série semanal: envios automáticos, sugestões, escalonamentos e reações.
 */
const repository = require('../repositories/academic.repository');
const rules = require('./ava-rules');
const proactive = require('./proactive.service');

const median = (values) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const rate = (num, den) => (den ? num / den : null);

function effectiveness(notifications) {
  const contacts = notifications.filter((n) => n.followUp);
  const closed = contacts.filter((n) => n.followUp.result);
  const groupBy = (keyFn, labelFn) => {
    const map = new Map();
    for (const n of closed) {
      const key = keyFn(n);
      if (!map.has(key)) map.set(key, { key, label: labelFn(key), closed: 0, reacted: 0, days: [] });
      const g = map.get(key);
      g.closed += 1;
      if (n.followUp.result === 'reagiu') { g.reacted += 1; g.days.push(rules.daysBetween(n.followUp.from, n.followUp.reactedOn)); }
    }
    return [...map.values()].map((g) => ({ key: g.key, label: g.label, closed: g.closed, reacted: g.reacted, rate: rate(g.reacted, g.closed), medianDays: median(g.days) })).sort((a, b) => b.closed - a.closed);
  };
  const reacted = closed.filter((n) => n.followUp.result === 'reagiu');
  return {
    contacts: contacts.length,
    open: contacts.length - closed.length,
    closed: closed.length,
    reacted: reacted.length,
    escalated: closed.filter((n) => n.followUp.result === 'escalado').length,
    rate: rate(reacted.length, closed.length),
    medianDays: median(reacted.map((n) => rules.daysBetween(n.followUp.from, n.followUp.reactedOn))),
    byKind: groupBy((n) => n.kind, (k) => proactive.KINDS[k]?.label || k),
    byMode: groupBy((n) => (n.status === 'auto_sent' ? 'auto' : 'revisado'), (k) => (k === 'auto' ? 'Automático' : 'Aprovado pela tutoria'))
  };
}

function discardRates(notifications) {
  const map = new Map();
  for (const n of notifications.filter((x) => x.review)) {
    const key = n.kind || 'manual';
    if (!map.has(key)) map.set(key, { key, label: proactive.KINDS[key]?.label || key, decisions: 0, discarded: 0, adjusted: 0 });
    const g = map.get(key);
    g.decisions += 1;
    if (n.status === 'discarded') g.discarded += 1;
    if (n.status === 'adjusted') g.adjusted += 1;
  }
  return [...map.values()].map((g) => ({ ...g, discardRate: rate(g.discarded, g.decisions) })).sort((a, b) => b.decisions - a.decisions);
}

function fairness(data) {
  const notifications = data.notifications || [];
  const byStudent = new Map(data.students.map((s) => [s.id, { review: 0, auto: 0, reacted: 0, closed: 0 }]));
  for (const n of notifications) {
    const s = byStudent.get(n.studentId);
    if (!s) continue;
    if (n.origin !== 'automatic_send' && n.status !== 'auto_sent') s.review += 1;
    if (n.status === 'auto_sent') s.auto += 1;
    if (n.followUp?.result) { s.closed += 1; if (n.followUp.result === 'reagiu') s.reacted += 1; }
  }
  const dims = [
    { key: 'trabalha', label: 'Trabalha', groupOf: (s) => (s.perfil?.trabalha ? 'Trabalha' : 'Não trabalha') },
    { key: 'ingresso', label: 'Forma de ingresso', groupOf: (s) => s.perfil?.ingresso || 'Não informado' }
  ];
  return dims.map((dim) => {
    const groups = new Map();
    for (const student of data.students) {
      const g = dim.groupOf(student);
      if (!groups.has(g)) groups.set(g, { group: g, students: 0, flagged: 0, suggestions: 0, auto: 0, reacted: 0, closed: 0 });
      const row = groups.get(g);
      const s = byStudent.get(student.id);
      row.students += 1;
      if (s.review > 0) row.flagged += 1;
      row.suggestions += s.review;
      row.auto += s.auto;
      row.reacted += s.reacted;
      row.closed += s.closed;
    }
    const list = [...groups.values()].map((g) => ({ ...g, flagRate: rate(g.flagged, g.students), suggestionsPerStudent: rate(g.suggestions, g.students), reactionRate: rate(g.reacted, g.closed) }));
    const rates = list.map((g) => g.suggestionsPerStudent).filter((v) => v !== null);
    const raw = rates.length > 1 && Math.max(...rates) > 0 ? Math.min(...rates) / Math.max(...rates) : null;
    const ratio = raw === null ? null : Number(raw.toFixed(2)); // o alerta usa o mesmo valor mostrado na tela
    return {
      key: dim.key,
      label: dim.label,
      groups: list,
      disparityRatio: ratio,
      alert: ratio !== null && ratio < 0.8,
      note: list.some((g) => g.students < 5) ? 'Há grupos com menos de 5 alunos: diferenças podem ser acaso.' : null
    };
  });
}

function weeklySeries(data) {
  const notifications = data.notifications || [];
  const start = rules.weekStart(data.simulation.startDate);
  const current = rules.weekStart(data.simulation.currentDate);
  const weeks = [];
  for (let w = start; w <= current; w = rules.addDays(w, 7)) weeks.push(w);
  const idx = (date) => (date ? weeks.indexOf(rules.weekStart(date)) : -1);
  const series = { weeks, auto: weeks.map(() => 0), review: weeks.map(() => 0), escalations: weeks.map(() => 0), reactions: weeks.map(() => 0) };
  for (const n of notifications) {
    const i = idx(n.simulatedDate);
    if (i >= 0) {
      if (n.status === 'auto_sent') series.auto[i] += 1;
      else if (n.origin === 'escalation') series.escalations[i] += 1;
      else series.review[i] += 1;
    }
    const r = idx(n.followUp?.reactedOn);
    if (r >= 0) series.reactions[r] += 1;
  }
  return series;
}

function summary() {
  const data = repository.readData();
  const notifications = data.notifications || [];
  const pending = notifications.filter((n) => n.status === 'pending_review');
  const today = data.simulation.currentDate;
  return {
    date: today,
    queue: {
      pending: pending.length,
      superseded: notifications.filter((n) => n.status === 'superseded').length,
      autoSent: notifications.filter((n) => n.status === 'auto_sent').length,
      decided: notifications.filter((n) => n.review).length,
      averageAgeDays: pending.length ? Number((pending.reduce((s, n) => s + rules.daysBetween(n.simulatedDate, today), 0) / pending.length).toFixed(1)) : null,
      byTier: Object.keys(proactive.TIERS).map((tier) => ({ tier, label: proactive.TIERS[tier].label, pending: pending.filter((n) => n.tier === tier).length, total: notifications.filter((n) => n.tier === tier).length }))
    },
    effectiveness: effectiveness(notifications),
    discard: discardRates(notifications),
    fairness: fairness(data),
    series: weeklySeries(data)
  };
}

module.exports = { summary, effectiveness, discardRates, fairness, weeklySeries };
