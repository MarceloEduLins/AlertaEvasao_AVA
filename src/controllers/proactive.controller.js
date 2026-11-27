/**
 * Rotas da v7: autonomia em níveis, fila em lote, envios, portal/assistente do aluno,
 * modelos de IA, impacto e configurações.
 */
const repository = require('../repositories/academic.repository');
const proactive = require('../services/proactive.service');
const outreach = require('../services/outreach.service');
const writer = require('../services/writer.service');
const profiles = require('../services/profiles.service');
const support = require('../services/support.service');
const impact = require('../services/impact.service');
const riskModel = require('../services/risk-model.service');
const acceptance = require('../services/acceptance-model.service');

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function getPolicy(_req, res) {
  res.json({ tiers: proactive.TIERS, kinds: proactive.KINDS, stages: proactive.STAGES, neverAuto: [...proactive.NEVER_AUTO], toneGuide: writer.TONE_GUIDE, strategies: profiles.STRATEGIES });
}

function getSettings(_req, res) {
  res.json(repository.getSettings());
}

function updateSettings(req, res) {
  const body = req.body || {};
  const patch = {};
  if (body.autoKinds !== undefined) {
    if (!Array.isArray(body.autoKinds)) return res.status(400).json({ message: 'autoKinds deve ser uma lista de categorias.' });
    const invalid = body.autoKinds.filter((k) => !proactive.KINDS[k]);
    if (invalid.length) return res.status(400).json({ message: `Categoria desconhecida: ${invalid.join(', ')}.` });
    const blocked = body.autoKinds.filter((k) => ['escalonamento', 'manual', 'resumo'].includes(k));
    if (blocked.length) return res.status(400).json({ message: `Estas categorias sempre passam por revisão: ${blocked.join(', ')}.` });
    patch.autonomy = { autoKinds: [...new Set(body.autoKinds)] };
  }
  const intIn = (key, min, max) => {
    if (body[key] === undefined) return true;
    const v = Number(body[key]);
    if (!Number.isInteger(v) || v < min || v > max) { res.status(400).json({ message: `${key} deve ser inteiro entre ${min} e ${max}.` }); return false; }
    patch[key] = v;
    return true;
  };
  if (!intIn('reminderLeadDays', 1, 7) || !intIn('followUpDays', 3, 21)) return undefined;
  if (body.escalation !== undefined) {
    if (typeof body.escalation !== 'boolean') return res.status(400).json({ message: 'escalation deve ser true ou false.' });
    patch.escalation = body.escalation;
  }
  if (body.riskSuggestionThreshold !== undefined) {
    const v = Number(body.riskSuggestionThreshold);
    if (!Number.isFinite(v) || v < 0.2 || v > 0.95) return res.status(400).json({ message: 'riskSuggestionThreshold deve estar entre 0,2 e 0,95.' });
    patch.riskSuggestionThreshold = v;
  }
  if (body.sendTimes !== undefined) {
    const times = body.sendTimes || {};
    if (!['manha', 'tarde', 'noite'].every((k) => times[k] === undefined || HHMM.test(times[k]))) return res.status(400).json({ message: 'Horários devem estar no formato HH:MM.' });
    patch.sendTimes = { ...repository.getSettings().sendTimes, ...times };
  }
  if (body.quietHours !== undefined) {
    const q = body.quietHours || {};
    if (!HHMM.test(q.start || '') || !HHMM.test(q.end || '')) return res.status(400).json({ message: 'Horário de silêncio deve ter início e fim no formato HH:MM.' });
    patch.quietHours = { start: q.start, end: q.end };
  }
  if (!Object.keys(patch).length) return res.status(400).json({ message: 'Nenhuma configuração válida enviada.' });
  res.json(repository.updateSettings(patch));
}

function updatePreferences(req, res) {
  const body = req.body || {};
  const patch = {};
  for (const key of ['autoMessages', 'fimDeSemana']) {
    if (body[key] !== undefined && typeof body[key] !== 'boolean') return res.status(400).json({ message: `${key} deve ser true ou false.` });
  }
  if (body.autoMessages !== undefined) patch.autoMessages = body.autoMessages;
  if (body.channel !== undefined) {
    if (!['email', 'push', 'whatsapp'].includes(body.channel)) return res.status(400).json({ message: 'Canal inválido. Use email, push ou whatsapp.' });
    patch.channel = body.channel;
  }
  if (body.horario !== undefined) {
    if (!['manha', 'tarde', 'noite'].includes(body.horario)) return res.status(400).json({ message: 'Horário inválido. Use manha, tarde ou noite.' });
    patch.horario = body.horario;
  }
  if (body.fimDeSemana !== undefined) patch.fimDeSemana = body.fimDeSemana;
  if (!Object.keys(patch).length) return res.status(400).json({ message: 'Nenhuma preferência válida enviada.' });
  const student = repository.updateStudentPreferences(req.params.studentId, patch);
  if (!student) return res.status(404).json({ message: 'Estudante não encontrado.' });
  res.json({ studentId: student.id, preferences: student.preferences });
}

function reviewBatch(req, res) {
  const { ids, decision, reviewer, note } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ message: 'Envie a lista de sugestões (ids).' });
  if (ids.length > 200) return res.status(400).json({ message: 'No máximo 200 sugestões por lote.' });
  if (!ids.every((id) => typeof id === 'string' && id.length <= 80)) return res.status(400).json({ message: 'Cada item de ids deve ser o identificador (texto) de uma sugestão.' });
  if (!['aceitar', 'descartar'].includes(decision)) return res.status(400).json({ message: 'Em lote, use aceitar ou descartar (ajustes são individuais).' });
  const name = String(reviewer || '').trim();
  const obs = String(note || '').trim();
  if (!name) return res.status(400).json({ message: 'Informe o nome do responsável pela revisão.' });
  if (name.length > 80 || obs.length > 500) return res.status(400).json({ message: 'Nome até 80 e observação até 500 caracteres.' });
  if (decision === 'descartar' && !obs) return res.status(400).json({ message: 'Informe o motivo do descarte.' });
  const data = repository.readData();
  const critical = ids.map((id) => data.notifications.find((n) => n.id === id)).filter((n) => n && ['critico', 'coordenacao'].includes(n.tier));
  if (decision === 'aceitar' && critical.length) return res.status(400).json({ message: 'Casos críticos não podem ser aceitos em lote: decida um a um, registrando o contato humano.' });
  const review = { decision, reviewer: name, note: obs || null, decidedAt: new Date().toISOString(), simulatedDate: data.simulation.currentDate, batch: true };
  const result = repository.saveReviews(ids, review, outreach.onReviewed);
  res.json({ decided: result.done.length, skipped: result.skipped, message: `${result.done.length === 1 ? '1 sugestão' : `${result.done.length} sugestões`} ${decision === 'aceitar' ? (result.done.length === 1 ? 'aceita' : 'aceitas') : (result.done.length === 1 ? 'descartada' : 'descartadas')} em lote.` });
}

async function draftNotification(req, res, next) {
  try {
    const data = repository.readData();
    const n = data.notifications.find((item) => item.id === req.params.notificationId);
    if (!n) return res.status(404).json({ message: 'Sugestão não encontrada.' });
    const student = data.students.find((s) => s.id === n.studentId);
    const strategy = profiles.strategyFor(n.ai?.profile || 'Perfil estável');
    const subject = data.subjects.find((s) => s.id === n.subjectId) || null;
    res.json(await writer.draft({ student, notification: n, strategy, support: data.support, subject }));
  } catch (error) { next(error); }
}

function getOutbox(req, res) {
  const data = repository.readData();
  const studentsById = new Map(data.students.map((s) => [s.id, s]));
  const auto = (data.notifications || []).filter((n) => n.status === 'auto_sent' || (['approved', 'adjusted'].includes(n.status) && n.delivery)).map((n) => ({
    id: n.id, audience: 'aluno', studentId: n.studentId, studentName: studentsById.get(n.studentId)?.name, kind: n.kind, tier: n.tier,
    date: n.delivery?.date || n.simulatedDate, time: n.delivery?.time, channel: n.delivery?.channel, subject: n.subject, body: n.finalBody || n.body,
    mode: n.status === 'auto_sent' ? 'automatico' : 'aprovado', followUp: n.followUp || null, shiftedFromWeekend: n.delivery?.shiftedFromWeekend || false
  }));
  const tutor = (data.outbox || []).map((o) => ({ ...o, audience: 'tutoria', mode: 'resumo' }));
  const items = req.query.audience === 'tutoria' ? tutor : req.query.audience === 'aluno' ? auto : [...auto, ...tutor];
  res.json(items.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.time || '').localeCompare(String(a.time || ''))));
}

function tutorDigestPreview(_req, res) {
  const data = repository.readData();
  res.json(outreach.buildTutorDigest(data, data.simulation.currentDate, riskModel.buildModel()));
}

function getPortal(req, res) {
  const result = support.portal(req.params.studentId);
  if (!result) return res.status(404).json({ message: 'Estudante não encontrado.' });
  res.json(result);
}

async function askAssistant(req, res, next) {
  try {
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ message: 'Escreva uma pergunta.' });
    if (message.length > 500) return res.status(400).json({ message: 'A pergunta deve ter até 500 caracteres.' });
    const answer = await support.assistant(req.params.studentId, message);
    if (!answer) return res.status(404).json({ message: 'Estudante não encontrado.' });
    res.json(answer);
  } catch (error) { next(error); }
}

function getStudyGroups(req, res) {
  if (!repository.getClassById(req.params.classId)) return res.status(404).json({ message: 'Turma não encontrada.' });
  res.json(support.studyGroups(req.params.classId));
}

function getRiskModel(_req, res) { res.json(riskModel.buildModel()); }
function getAcceptanceModel(_req, res) { res.json(acceptance.publicSummary()); }
function getImpact(_req, res) { res.json(impact.summary()); }

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * DEMONSTRAÇÃO: decide as sugestões pendentes com uma política fictícia de tutoria, para o
 * modelo de chance de aceite ter dados. As decisões ficam marcadas como simuladas.
 */
function simulateReviews(req, res) {
  const data = repository.readData();
  const pending = data.notifications.filter((n) => n.status === 'pending_review');
  const decisions = { aceitar: [], descartar: [] };
  for (const n of pending) {
    const roll = hash(`${n.id}|demo`);
    let accept;
    if (['critico', 'coordenacao'].includes(n.tier) || n.kind === 'escalonamento') accept = true;
    else if (n.kind === 'nota') accept = n.level !== 'reminder' || roll < 0.35;
    else if (n.kind === 'ava_semana') accept = (n.evidence?.motivos || []).length > 1 || roll < 0.55;
    else if (n.kind === 'previsao') accept = roll < 0.6;
    else accept = roll < 0.85;
    decisions[accept ? 'aceitar' : 'descartar'].push(n.id);
  }
  const reviewBase = { reviewer: 'Tutoria (simulação)', decidedAt: new Date().toISOString(), simulatedDate: data.simulation.currentDate, simulated: true };
  const accepted = repository.saveReviews(decisions.aceitar, { ...reviewBase, decision: 'aceitar', note: 'Decisão simulada para demonstração.' }, outreach.onReviewed);
  const discarded = repository.saveReviews(decisions.descartar, { ...reviewBase, decision: 'descartar', note: 'Decisão simulada: sinal fraco ou já tratado.' }, outreach.onReviewed);
  res.json({ accepted: accepted.done.length, discarded: discarded.done.length, message: `${accepted.done.length} aceitas e ${discarded.done.length} descartadas pela tutoria simulada.` });
}

module.exports = {
  getPolicy, getSettings, updateSettings, updatePreferences, reviewBatch, draftNotification, getOutbox, tutorDigestPreview,
  getPortal, askAssistant, getStudyGroups, getRiskModel, getAcceptanceModel, getImpact, simulateReviews
};
