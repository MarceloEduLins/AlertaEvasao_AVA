/**
 * Política de proatividade (v7).
 *
 * Nem toda mensagem precisa da mesma cautela. O sistema classifica cada sinal em um
 * NÍVEL DE AUTONOMIA e decide se ele sai sozinho (envio simulado) ou passa por revisão:
 *
 *   informativo  → fato, sem julgamento sobre o aluno (prazo, margem de faltas)  → automático
 *   incentivo    → reforço positivo (retomou o AVA)                              → automático
 *   atencao      → interpretação de risco (queda, nota baixa, risco previsto)    → revisão rápida
 *   critico      → situação grave (frequência crítica, sumiço prolongado)        → revisão + contato humano
 *   coordenacao  → contato humano sem reação                                     → coordenação do curso
 *
 * Crítico e coordenação NUNCA são automáticos, mesmo que alguém configure o contrário.
 * O aluno pode recusar mensagens automáticas (consentimento), escolher o canal e o horário.
 * Cada contato abre um acompanhamento: sem reação em N dias, o caso sobe um degrau na escada.
 */
const rules = require('./ava-rules');

const TIERS = {
  informativo: { label: 'Informativo', rank: 1, stage: 1 },
  incentivo: { label: 'Incentivo', rank: 1, stage: 1 },
  atencao: { label: 'Atenção', rank: 2, stage: 2 },
  critico: { label: 'Crítico', rank: 3, stage: 3 },
  coordenacao: { label: 'Coordenação', rank: 4, stage: 4 }
};
const NEVER_AUTO = new Set(['critico', 'coordenacao']);

const KINDS = {
  prazo: { label: 'Lembrete de prazo', tier: 'informativo' },
  frequencia_lembrete: { label: 'Lembrete de frequência', tier: 'informativo' },
  retomada: { label: 'Incentivo pela retomada', tier: 'incentivo' },
  frequencia: { label: 'Frequência', tier: 'atencao' },
  nota: { label: 'Resultado de RA', tier: 'atencao' },
  inatividade: { label: 'Tempo sem acesso ao AVA', tier: 'atencao' },
  ava_semana: { label: 'Atividade semanal no AVA', tier: 'atencao' },
  previsao: { label: 'Risco previsto pela IA', tier: 'atencao' },
  escalonamento: { label: 'Sem reação a contato anterior', tier: 'atencao' },
  resumo: { label: 'Resumo de sinais', tier: 'atencao' },
  manual: { label: 'Gerada manualmente', tier: 'atencao' }
};

const STAGES = {
  1: 'Lembrete automático',
  2: 'Sugestão revisada pela tutoria',
  3: 'Contato humano',
  4: 'Coordenação do curso'
};

/** Categoria ("kind") de um sinal candidato, a partir do tipo e nível gerados pelas regras. */
function kindOf(candidate) {
  if (candidate.kind) return candidate.kind;
  if (candidate.type === 'attendance') return candidate.level === 'reminder' ? 'frequencia_lembrete' : 'frequencia';
  if (candidate.type === 'grade') return 'nota';
  if (candidate.type === 'ava') return 'inatividade';
  if (candidate.type === 'ava_semana') return 'ava_semana';
  if (candidate.type === 'digest') return 'resumo';
  return KINDS[candidate.type] ? candidate.type : 'manual';
}

function tierFor(kind, level, stage = null) {
  if (stage >= 4) return 'coordenacao';
  if (stage === 3) return 'critico';
  if (level === 'critical') return 'critico';
  return KINDS[kind]?.tier || 'atencao';
}

function autoKinds(settings) {
  return new Set(settings?.autonomy?.autoKinds || []);
}

/** Decide se o sinal sai automaticamente. Retorna { auto, reason }. */
function autonomyFor(settings, kind, tier, student) {
  if (NEVER_AUTO.has(tier)) return { auto: false, reason: 'Nível crítico: sempre exige revisão e contato humano.' };
  if (!autoKinds(settings).has(kind)) return { auto: false, reason: 'Categoria configurada para revisão humana.' };
  if (student?.preferences?.autoMessages === false) return { auto: false, optOut: true, reason: 'O aluno recusou mensagens automáticas.' };
  return { auto: true, reason: 'Categoria liberada para envio automático.' };
}

const WEEKDAY = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const isWeekend = (iso) => [0, 6].includes(WEEKDAY(iso));

function toMinutes(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return h * 60 + (m || 0);
}

/**
 * Agenda o envio no canal e no horário preferidos do aluno, respeitando o horário de silêncio
 * e (se o aluno pedir) sem fins de semana. Nada é enviado de verdade: o envio é simulado.
 */
function scheduleDelivery(student, date, settings) {
  const pref = student?.preferences || {};
  const sendTimes = settings?.sendTimes || { manha: '09:30', tarde: '14:00', noite: '19:30' };
  const quiet = settings?.quietHours || { start: '21:00', end: '08:00' };
  let time = sendTimes[pref.horario] || sendTimes.manha;
  const t = toMinutes(time);
  if (t >= toMinutes(quiet.start) || t < toMinutes(quiet.end)) time = quiet.end;
  let day = date;
  let shifted = false;
  if (!pref.fimDeSemana) {
    while (isWeekend(day)) { day = rules.addDays(day, 1); shifted = true; }
  }
  return { channel: pref.channel || 'email', date: day, time, sendAt: `${day}T${time}`, shiftedFromWeekend: shifted, simulated: true };
}

/** Dia em que o lembrete de prazo deve sair: `lead` dias antes; fim de semana recua para sexta. */
function reminderTriggerDate(student, dueDate, lead = 2) {
  let day = rules.addDays(dueDate, -lead);
  if (!student?.preferences?.fimDeSemana) {
    while (isWeekend(day)) day = rules.addDays(day, -1);
  }
  return day;
}

/** Índice de eventos exportados por aluno, usado para lembretes e acompanhamento. */
function buildEventIndex(events) {
  const seen = new Set();
  const byStudent = new Map();
  const bySubject = new Map();
  const material = new Map();
  const deliveries = new Map();
  for (const event of events || []) {
    if (!event?.id || seen.has(event.id)) continue;
    seen.add(event.id);
    addEventToIndex({ byStudent, bySubject, material, deliveries }, event);
  }
  return { byStudent, bySubject, material, deliveries };
}

function push(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

function addEventToIndex(index, event) {
  const day = String(event.data).slice(0, 10);
  push(index.byStudent, event.aluno, day);
  push(index.bySubject, `${event.aluno}|${event.disciplina}`, day);
  if (event.tipo === 'material') push(index.material, `${event.aluno}|${event.disciplina}`, day);
  if (event.tipo === 'entrega' && event.atividade) {
    if (!index.deliveries.has(event.aluno)) index.deliveries.set(event.aluno, new Map());
    const prev = index.deliveries.get(event.aluno).get(event.atividade);
    if (!prev || day < prev) index.deliveries.get(event.aluno).set(event.atividade, day);
  }
}

function anyBetween(dates, fromExclusive, toInclusive) {
  return (dates || []).find((d) => d > fromExclusive && d <= toInclusive) || null;
}

/**
 * Lembretes antecipados de prazo (envio automático, nível informativo).
 * Para o dia `date`: atividades cujo lembrete cai hoje, ainda sem entrega conhecida
 * e sem abertura de material da disciplina desde que a atividade abriu (6 dias antes do prazo).
 */
function deadlineCandidates(data, date, index) {
  const lead = data.settings?.reminderLeadDays ?? 2;
  const out = [];
  for (const student of data.students) {
    if (student.avaHistoryFrom && date < student.avaHistoryFrom) continue;
    const due = [];
    for (const activity of data.activities || []) {
      if (activity.dueDate <= date) continue;
      if (reminderTriggerDate(student, activity.dueDate, lead) !== date) continue;
      if (index.deliveries.get(student.pseudoId)?.has(activity.id)) continue;
      const openedOn = rules.addDays(activity.dueDate, -6);
      const opened = (index.material.get(`${student.pseudoId}|${activity.subjectId}`) || []).some((d) => d >= openedOn && d <= date);
      if (opened) continue;
      due.push(activity);
    }
    if (due.length) out.push({ student, activities: due });
  }
  return out;
}

/**
 * Verifica se houve reação depois de um contato:
 *  - lembrete de prazo: a ENTREGA de alguma atividade lembrada (abrir o AVA não basta);
 *  - contato sobre uma disciplina: atividade nessa disciplina;
 *  - contato geral: qualquer evento no AVA.
 */
function reactionFor(notification, student, index, checkUntil) {
  const from = notification.followUp.from;
  if (notification.kind === 'prazo' && notification.activityIds?.length) {
    return notification.activityIds
      .map((id) => index.deliveries.get(student.pseudoId)?.get(id))
      .filter((d) => d && d >= from && d <= checkUntil)
      .sort()[0] || null;
  }
  if (notification.subjectId && ['nota', 'frequencia', 'frequencia_lembrete'].includes(notification.kind)) {
    return anyBetween(index.bySubject.get(`${student.pseudoId}|${notification.subjectId}`), from, checkUntil);
  }
  return anyBetween(index.byStudent.get(student.pseudoId), from, checkUntil);
}

function startFollowUp(notification, date, settings) {
  const days = settings?.followUpDays ?? 7;
  const stage = TIERS[notification.tier]?.stage ?? 2;
  notification.followUp = { from: date, checkOn: rules.addDays(date, days), stage, result: null, reactedOn: null };
  return notification;
}

/** Pontuação de prioridade para ordenar a fila de revisão (maior primeiro). */
function priorityScore(notification, { risk = null, today = null } = {}) {
  const tierWeight = { coordenacao: 100, critico: 80, atencao: 50, incentivo: 10, informativo: 10 }[notification.tier] ?? 40;
  const age = today && notification.simulatedDate ? Math.max(0, rules.daysBetween(notification.simulatedDate, today)) : 0;
  const riskPart = Number.isFinite(risk) ? risk * 30 : 0;
  const escalated = notification.escalatedFrom ? 15 : 0;
  return Math.round(tierWeight + riskPart + escalated + Math.min(age, 10));
}

module.exports = {
  TIERS,
  KINDS,
  STAGES,
  NEVER_AUTO,
  kindOf,
  tierFor,
  autonomyFor,
  scheduleDelivery,
  reminderTriggerDate,
  buildEventIndex,
  addEventToIndex,
  deadlineCandidates,
  reactionFor,
  startFollowUp,
  priorityScore,
  isWeekend
};
