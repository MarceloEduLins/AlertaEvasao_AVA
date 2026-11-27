require('./helpers/temp-data');
const test = require('node:test');
const assert = require('node:assert/strict');
const repository = require('../src/repositories/academic.repository');
const simulation = require('../src/services/simulation.service');
const controller = require('../src/controllers/academic.controller');
const proactiveController = require('../src/controllers/proactive.controller');
const riskModel = require('../src/services/risk-model.service');
const acceptance = require('../src/services/acceptance-model.service');
const support = require('../src/services/support.service');
const impact = require('../src/services/impact.service');

function call(handler, { params = {}, body = {}, query = {} } = {}) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(payload) { resolve({ status: this.statusCode, body: payload }); return this; }
    };
    Promise.resolve(handler({ params, body, query }, res, reject)).catch(reject);
  });
}

function weeks(n) { for (let i = 0; i < n; i += 1) simulation.advance(7); }

test('T32 semestre semana a semana: lembretes automáticos, fila enxuta, resumo da tutoria e retomada', () => {
  repository.resetData();
  weeks(18);
  const data = repository.readData();
  const auto = data.notifications.filter((n) => n.status === 'auto_sent');
  const pending = data.notifications.filter((n) => n.status === 'pending_review');
  assert.ok(auto.some((n) => n.kind === 'prazo'), 'há lembretes de prazo automáticos');
  assert.ok(auto.every((n) => n.delivery && n.followUp), 'todo automático tem envio agendado e acompanhamento');
  assert.ok(data.notifications.some((n) => n.status === 'superseded'), 'sugestões antigas são substituídas');
  assert.ok(pending.length <= data.students.length * 2, `fila enxuta (${pending.length})`);
  const perStudent = new Map();
  pending.forEach((n) => perStudent.set(n.studentId, (perStudent.get(n.studentId) || 0) + 1));
  assert.ok([...perStudent.values()].every((c) => c <= 2), 'no máximo 2 pendentes por aluno');
  assert.ok(pending.every((n) => (n.evidence?.motivos || []).filter((m) => m.herdado).length <= 5), 'motivos herdados limitados');
  assert.ok(data.outbox.some((o) => o.type === 'tutor_digest'), 'a tutoria recebe resumo semanal');
  assert.ok(data.notifications.some((n) => n.studentId === 's1' && n.kind === 'retomada'), 'Ana recebe incentivo ao retomar');
  assert.ok(data.notifications.some((n) => n.studentId === 's1' && n.origin === 'escalation'), 'Ana sobe na escada após lembretes sem reação');
  assert.ok(!data.notifications.some((n) => ['s13', 's27'].includes(n.studentId) && n.status === 'auto_sent'), 'quem recusou não recebe automático');
  assert.ok(data.notifications.filter((n) => n.followUp?.result === 'reagiu').length > 0, 'há reações medidas');
  assert.ok(!data.notifications.some((n) => /\d+% de chance/.test(n.body || '')), 'a mensagem ao aluno nunca mostra a probabilidade de risco');
});

test('T33 modelo de risco treina com validação temporal e prevê para a turma', () => {
  const model = riskModel.buildModel();
  assert.equal(model.ready, true, model.reason);
  assert.ok(model.examples >= 60 && model.positives >= 5);
  assert.ok(model.holdout === null || (model.holdout.auc >= 0 && model.holdout.auc <= 1));
  const preds = Object.values(model.predictions);
  assert.ok(preds.length > 0);
  preds.forEach((p) => { assert.ok(p.prob >= 0 && p.prob <= 1); assert.ok(['alto', 'moderado', 'baixo'].includes(p.level)); });
});

test('T34 revisão: aprovar agenda envio e acompanhamento; lote recusa crítico; aprende com decisões', async () => {
  const pending = repository.listNotifications().filter((n) => n.status === 'pending_review');
  const attention = pending.find((n) => n.tier === 'atencao');
  const critical = pending.find((n) => n.tier === 'critico');
  assert.ok(attention && critical, 'há pendências de atenção e críticas');

  const ok = await call(controller.reviewNotification, { params: { notificationId: attention.id }, body: { decision: 'aceitar', reviewer: 'Tutora' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.delivery?.simulated && ok.body.followUp, 'aprovação agenda envio simulado e abre acompanhamento');

  const batchCritical = await call(proactiveController.reviewBatch, { body: { ids: [critical.id], decision: 'aceitar', reviewer: 'Tutora' } });
  assert.equal(batchCritical.status, 400, 'crítico não é aceito em lote');
  const human = await call(controller.reviewNotification, { params: { notificationId: critical.id }, body: { decision: 'aceitar', reviewer: 'Tutora' } });
  assert.ok(human.body.humanContact && !human.body.delivery, 'crítico aprovado = contato humano');

  const superseded = repository.listNotifications().find((n) => n.status === 'superseded');
  const late = await call(controller.reviewNotification, { params: { notificationId: superseded.id }, body: { decision: 'aceitar', reviewer: 'Tutora' } });
  assert.equal(late.status, 409, 'substituída não pode ser decidida');

  const demo = await call(proactiveController.simulateReviews);
  assert.ok(demo.body.accepted + demo.body.discarded > 0);
  weeks(1);
  await call(proactiveController.simulateReviews);
  const model = acceptance.buildModel();
  assert.ok(model.decisions >= 12);
  assert.equal(model.ready, true, model.reason);
  const next = repository.listNotifications().find((n) => n.status === 'pending_review');
  if (next) { const p = acceptance.acceptanceFor(next, model); assert.ok(p >= 0 && p <= 1); }

  const queue = await call(controller.listNotifications, { query: { status: 'pending', sort: 'priority' } });
  const scores = queue.body.map((n) => n.priority);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a), 'fila ordenada por prioridade');
});

test('T35 portal e assistente do aluno usam só os dados dele e não mostram risco', async () => {
  const p = support.portal('s1');
  assert.equal(p.student.id, 's1');
  assert.ok(Array.isArray(p.deadlines.upcoming) && Array.isArray(p.plan.days) && p.plan.days.length === 7);
  assert.ok(p.messages.every((m) => m.subject && m.date));
  assert.equal(JSON.stringify(p).includes('"prob"'), false, 'portal sem pontuação de risco');
  const answer = await support.assistant('s1', 'Quantas faltas posso ter?');
  assert.equal(answer.intent, 'faltas');
  assert.match(answer.answer, /Filosofia/);
  const plan = await call(proactiveController.askAssistant, { params: { studentId: 's1' }, body: { message: '' } });
  assert.equal(plan.status, 400);
  const groups = support.studyGroups('cc1a');
  assert.equal(groups.length, 6);
  groups.forEach((g) => g.groups.forEach((grp) => assert.ok(grp.members.length >= 1 && grp.members.length <= 3)));
});

test('T36 preferências e configurações validadas; impacto e equidade calculados', async () => {
  assert.equal((await call(proactiveController.updatePreferences, { params: { studentId: 's2' }, body: { channel: 'pombo' } })).status, 400);
  assert.equal((await call(proactiveController.updatePreferences, { params: { studentId: 's2' }, body: { autoMessages: 'false' } })).status, 400, 'texto "false" não vira verdadeiro');
  assert.equal((await call(proactiveController.reviewBatch, { body: { ids: [{ a: 1 }], decision: 'aceitar', reviewer: 'T' } })).status, 400);
  const pref = await call(proactiveController.updatePreferences, { params: { studentId: 's2' }, body: { channel: 'push', autoMessages: false } });
  assert.equal(pref.body.preferences.channel, 'push');
  assert.equal((await call(proactiveController.updateSettings, { body: { autoKinds: ['escalonamento'] } })).status, 400);
  assert.equal((await call(proactiveController.updateSettings, { body: { autoKinds: ['inexistente'] } })).status, 400);
  const saved = await call(proactiveController.updateSettings, { body: { autoKinds: ['prazo', 'retomada'], followUpDays: 5 } });
  assert.deepEqual(saved.body.autonomy.autoKinds, ['prazo', 'retomada']);
  assert.equal(saved.body.followUpDays, 5);

  const summary = impact.summary();
  assert.ok(summary.effectiveness.contacts > 0);
  assert.ok(summary.effectiveness.rate === null || (summary.effectiveness.rate >= 0 && summary.effectiveness.rate <= 1));
  assert.equal(summary.fairness.length, 2);
  summary.fairness.forEach((dim) => assert.ok(dim.disparityRatio === null || (dim.disparityRatio >= 0 && dim.disparityRatio <= 1)));
  assert.equal(summary.series.weeks.length, summary.series.auto.length);
  repository.resetData();
});

test('T37 modo "tudo revisado" (sem categorias automáticas): nada sai sozinho e lembrete vencido expira da fila', () => {
  repository.resetData();
  repository.updateSettings({ autonomy: { autoKinds: [] } });
  weeks(8);
  const data = repository.readData();
  assert.equal(data.notifications.filter((n) => n.status === 'auto_sent').length, 0, 'como na v6, nada é automático');
  const today = data.simulation.currentDate;
  const dueOf = (id) => data.activities.find((a) => a.id === id)?.dueDate;
  const stale = data.notifications.filter((n) => n.status === 'pending_review' && n.kind === 'prazo' && n.activityIds.every((id) => dueOf(id) < today));
  assert.equal(stale.length, 0, 'nenhum lembrete de prazo vencido continua na fila');
  assert.ok(data.notifications.some((n) => n.expired), 'lembretes vencidos ficam registrados como expirados');
  repository.resetData();
});

test('T38 cenário da demonstração é reproduzível: restaura e avança semana a semana até 18/05', async () => {
  const first = simulation.prepareDemo();
  assert.equal(first.simulation.currentDate, '2026-05-18');
  const snapshot = (d) => ({ auto: d.notifications.filter((n) => n.status === 'auto_sent').length, pending: d.notifications.filter((n) => n.status === 'pending_review').map((n) => n.id).sort().join(','), events: repository.readEvents().length });
  const a = snapshot(repository.readData());
  simulation.prepareDemo();
  assert.deepEqual(snapshot(repository.readData()), a, 'mesma data, mesmo resultado');
  repository.resetData();
  for (let i = 0; i < 12; i += 1) simulation.advance(7);
  assert.deepEqual(snapshot(repository.readData()), a, 'igual a clicar 12 vezes em "Avançar 1 semana"');
  // Na data da demonstração há poucas quedas recentes: a validação temporal não pode virar número.
  const risk = riskModel.buildModel();
  assert.ok(risk.ready);
  assert.ok(risk.holdout && risk.holdout.positives < 10 && risk.holdout.conclusive === false, 'temporal inconclusiva com menos de 10 quedas');
  assert.ok(risk.crossValidation && risk.crossValidation.auc > 0.7, 'validação por aluno é a métrica exibida');
  const invalid = await call(controller.prepareDemo, { body: { date: '2027-01-01' } });
  assert.equal(invalid.status, 400);
  repository.resetData();
});

test('T39 duas decisões simultâneas sobre a mesma sugestão: só a primeira é registrada', async () => {
  simulation.prepareDemo();
  const target = repository.listNotifications().find((n) => n.status === 'pending_review' && n.tier === 'atencao');
  const [a, b] = await Promise.all([
    call(controller.reviewNotification, { params: { notificationId: target.id }, body: { decision: 'aceitar', reviewer: 'Tutora A' } }),
    call(controller.reviewNotification, { params: { notificationId: target.id }, body: { decision: 'descartar', reviewer: 'Tutor B', note: 'outro motivo' } })
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409], 'uma decisão vale, a outra recebe 409');
  const saved = repository.readData().notifications.find((n) => n.id === target.id);
  assert.equal(saved.review.reviewer, 'Tutora A', 'a primeira decisão é a que fica gravada');
  assert.equal(saved.status, 'approved');
  repository.resetData();
});
