/**
 * Orquestração da proatividade (v7): transforma sinais em contatos.
 *
 *  - lembretes antecipados de prazo (diários, durante a simulação);
 *  - sinais das regras (frequência, RA, AVA), incentivo pela retomada e risco previsto pela IA;
 *  - cada sinal recebe categoria, nível de autonomia e estratégia do perfil do aluno;
 *  - automáticos saem no canal/horário do aluno (envio SIMULADO); os demais vão para a fila;
 *  - todo contato abre acompanhamento; sem reação, o caso sobe na escada de escalonamento;
 *  - toda semana a tutoria recebe um resumo ("N alunos precisam de você").
 */
const repository = require('../repositories/academic.repository');
const academic = require('./academic.service');
const notificationService = require('./notification.service');
const avaService = require('./ava.service');
const rules = require('./ava-rules');
const proactive = require('./proactive.service');
const writer = require('./writer.service');
const profiles = require('./profiles.service');
const riskModel = require('./risk-model.service');

const br = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—');
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const weekday = (iso) => WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const short = writer.short;

/** "1 atividade", "2 atividades" (em vez de "atividade(s)"). */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function newId(prefix, date, studentId, seq) {
  return `${prefix}${String(date).replace(/-/g, '')}${studentId || ''}${seq}`;
}

function contactDate(n) {
  if (n.status === 'auto_sent') return n.delivery?.date || n.simulatedDate;
  if (['approved', 'adjusted'].includes(n.status)) return n.review?.simulatedDate || n.simulatedDate;
  return null;
}

/** Datas de contato por aluno (para o efeito de "lembrete" na simulação). */
function contactDatesByStudent(data) {
  const map = new Map();
  for (const n of data.notifications || []) {
    const date = contactDate(n);
    if (!date) continue;
    if (!map.has(n.studentId)) map.set(n.studentId, []);
    map.get(n.studentId).push(date);
  }
  return map;
}

function featureRowsById(data, date) {
  try {
    const rows = academic.buildFeatureRows(data.classes[0].id, new Date(`${date}T12:00:00Z`));
    return Object.fromEntries(rows.map((r) => [r.studentId, r]));
  } catch {
    return {};
  }
}

/** Enriquecimento comum: categoria, nível, autonomia, perfil, estratégia e texto final. */
function finalize(data, base, { student, date, featureRow, risk }) {
  const kind = base.kind || proactive.kindOf(base);
  const tier = base.tier || proactive.tierFor(kind, base.level, base.stage);
  const profile = profiles.profileForStudent(data, student.id, featureRow);
  const strategy = profiles.strategyFor(profile.name);
  const subject = data.subjects.find((s) => s.id === base.subjectId) || null;
  const autonomy = base.forceReview ? { auto: false, reason: base.forceReview } : proactive.autonomyFor(data.settings, kind, tier, student);
  const n = {
    createdAt: new Date().toISOString(),
    simulatedDate: date,
    to: student.email,
    studentId: student.id,
    ...base,
    kind,
    tier,
    autonomy,
    baseBody: base.body,
    ai: { risk: risk?.prob ?? null, riskLevel: risk?.level ?? null, profile: strategy.profile, profileSource: profile.source, strategy: strategy.key }
  };
  n.body = writer.composeLocal({ student, notification: n, strategy, support: data.support, subject });
  delete n.forceReview;
  return n;
}

/** Registra um contato automático (envio simulado) e abre o acompanhamento. */
function markAutoSent(data, n, student) {
  n.status = 'auto_sent';
  n.origin = 'automatic_send';
  n.delivery = proactive.scheduleDelivery(student, n.simulatedDate, data.settings);
  n.channel = n.delivery.channel;
  proactive.startFollowUp(n, n.delivery.date, data.settings);
  return n;
}

/**
 * Coloca uma sugestão na fila. Sugestões pendentes mais antigas do mesmo aluno e de nível igual
 * ou menor são SUBSTITUÍDAS pela nova (os motivos antigos são herdados), para a fila não inchar.
 */
function enqueueForReview(data, n) {
  n.status = 'pending_review';
  n.origin ||= 'automatic_suggestion';
  const rank = proactive.TIERS[n.tier]?.rank ?? 2;
  const older = (data.notifications || []).filter((o) => o.studentId === n.studentId && o.status === 'pending_review' && (proactive.TIERS[o.tier]?.rank ?? 2) <= rank);
  if (older.length) {
    n.evidence ||= { motivos: [] };
    n.evidence.motivos ||= [];
    // Herda só o que ainda é relevante: motivos dos últimos 21 dias, sem repetir tipo + disciplina
    // já presentes na nova sugestão, no máximo 5. Assim o cartão não acumula o semestre inteiro.
    const keyOf = (m) => `${m.type}|${m.subjectId || ''}`;
    const seen = new Set(n.evidence.motivos.map(keyOf));
    const cutoff = rules.addDays(n.simulatedDate, -21);
    const inherited = [];
    for (const o of [...older].sort((a, b) => String(b.simulatedDate).localeCompare(String(a.simulatedDate)))) {
      o.status = 'superseded';
      o.supersededBy = n.id;
      for (const m of o.evidence?.motivos || [{ type: o.type, level: o.level, summary: o.summary || o.subject }]) {
        const since = m.desde || o.simulatedDate;
        if (since < cutoff || seen.has(keyOf(m)) || inherited.length >= 5) continue;
        inherited.push({ ...m, herdado: true, desde: since });
        seen.add(keyOf(m));
      }
    }
    n.evidence.motivos.push(...inherited);
    n.inherited = older.map((o) => o.id);
  }
  return n;
}

function fingerprints(data) {
  data.simulation.notificationFingerprints ||= [];
  return data.simulation.notificationFingerprints;
}

/* ——— Lembretes de prazo (chamado a cada dia simulado) ——— */

function deadlineMessage(student, activities, data) {
  const subjectName = (id) => short(data.subjects.find((s) => s.id === id)?.name || id);
  const list = activities.map((a) => `${a.title.replace(/^Atividade (\d+) de .*/, 'Atividade $1')} de ${subjectName(a.subjectId)} (${weekday(a.dueDate)}, ${br(a.dueDate)})`);
  const one = activities.length === 1;
  return {
    type: 'prazo',
    kind: 'prazo',
    level: 'reminder',
    subjectId: activities[0].subjectId,
    activityIds: activities.map((a) => a.id),
    reference: `prazo:${activities.map((a) => a.id).join(',')}`,
    subject: one ? `Lembrete: ${list[0]}` : `Lembrete: ${activities.length} entregas nos próximos dias`,
    summary: `${one ? 'Entrega' : `${activities.length} entregas`} em até 2 dias, sem entrega nem acesso ao material no AVA.`,
    body: `Olá, ${student.name.split(' ')[0]}! Lembrete rápido: ${one ? `${list[0]} vence em breve` : `vencem em breve: ${list.join('; ')}`}. Ainda não encontramos a entrega no AVA. O material está na página da disciplina.`,
    evidence: { motivos: activities.map((a) => ({ type: 'prazo', level: 'reminder', subjectId: a.subjectId, summary: `${a.title}: prazo ${br(a.dueDate)}, sem entrega e sem abrir o material` })) }
  };
}

function dailyReminders(data, date, ctx) {
  const fp = fingerprints(data);
  for (const { student, activities } of proactive.deadlineCandidates(data, date, ctx.index)) {
    const fresh = activities.filter((a) => !fp.includes(`prazo|${student.id}|${a.id}`));
    if (!fresh.length) continue;
    fresh.forEach((a) => fp.push(`prazo|${student.id}|${a.id}`));
    const base = deadlineMessage(student, fresh, data);
    const n = finalize(data, { id: newId('p', date, student.id, ctx.seq += 1), ...base }, { student, date, featureRow: ctx.featureRows?.[student.id], risk: null });
    if (n.autonomy.optOut) { ctx.suppressed += 1; continue; }
    if (n.autonomy.auto) {
      markAutoSent(data, n, student);
      ctx.contacts.get(student.id)?.push(n.delivery.date) ?? ctx.contacts.set(student.id, [n.delivery.date]);
      ctx.autoSent += 1;
    } else {
      enqueueForReview(data, n);
    }
    data.notifications.unshift(n);
  }
}

/* ——— Acompanhamento e escada de escalonamento ——— */

function escalationMessage(student, items, stage, data) {
  const first = student.name.split(' ')[0];
  const last = items.sort((a, b) => String(b.followUp.from).localeCompare(String(a.followUp.from)))[0];
  const activityTitle = (id) => {
    const a = (data.activities || []).find((x) => x.id === id);
    return a ? `a ${a.title.replace(/ de .*/, '')} de ${short(data.subjects.find((s) => s.id === a.subjectId)?.name || a.subjectId)}` : id;
  };
  const topic = (i) => (i.kind === 'prazo' && i.activityIds?.length ? i.activityIds.map(activityTitle).join(', ') : i.subject.replace(/^Lembrete[^:]*: /, '').replace(' • ', ' em '));
  const what = [...new Set(items.map(topic))].join('; ');
  const tutor = data.support?.tutor;
  if (stage === 2) {
    return {
      type: 'escalonamento', kind: 'escalonamento', stage: 2, level: 'attention', subjectId: last.subjectId,
      subject: 'Sem reação ao lembrete automático',
      summary: `Sem reação no AVA ${items.length > 1 ? `a ${items.length} lembretes automáticos` : `ao lembrete automático de ${br(last.followUp.from)}`}: ${what}.`,
      body: `Olá, ${first}. No dia ${br(last.followUp.from)} mandamos ${items.length > 1 ? 'alguns lembretes' : 'um lembrete'} sobre ${what} e não vimos movimento no AVA desde então. Está tudo bem? Se algo estiver atrapalhando, podemos ajudar a reorganizar as entregas.`
    };
  }
  if (stage === 3) {
    return {
      type: 'escalonamento', kind: 'escalonamento', stage: 3, level: 'critical', subjectId: last.subjectId,
      subject: 'Contato humano recomendado',
      summary: `Mensagem aprovada pela tutoria em ${br(last.followUp.from)} sem reação até ${br(last.followUp.checkOn)}.`,
      body: `Olá, ${first}. Tentamos falar com você por mensagem e queremos garantir que está tudo bem. A tutoria gostaria de conversar rapidamente${tutor ? ` (${tutor.horario})` : ''}. Pode responder com um horário bom para você?`
    };
  }
  return {
    type: 'escalonamento', kind: 'escalonamento', stage: 4, level: 'critical', subjectId: last.subjectId,
    subject: 'Encaminhar para a coordenação do curso',
    summary: `Contato humano registrado em ${br(last.followUp.from)} sem reação até ${br(last.followUp.checkOn)}.`,
    body: `Caso para a coordenação: ${student.name} não teve atividade no AVA depois do contato humano da tutoria em ${br(last.followUp.from)}. Sugestão: contato pela coordenação e verificação de trancamento, problema de saúde ou de acesso.`
  };
}

function processFollowUps(data, date, index, ctx) {
  const studentsById = new Map(data.students.map((s) => [s.id, s]));
  const expiredByStudent = new Map();
  for (const n of data.notifications || []) {
    const f = n.followUp;
    if (!f || f.result || f.checkOn > date) continue;
    const student = studentsById.get(n.studentId);
    if (!student) continue;
    const reacted = proactive.reactionFor(n, student, index, f.checkOn);
    if (reacted) { f.result = 'reagiu'; f.reactedOn = reacted; continue; }
    if (n.kind === 'retomada' || !data.settings?.escalation || f.stage >= 4) { f.result = 'sem_reacao'; continue; }
    if (!expiredByStudent.has(n.studentId)) expiredByStudent.set(n.studentId, []);
    expiredByStudent.get(n.studentId).push(n);
  }
  const created = [];
  for (const [studentId, items] of expiredByStudent) {
    const student = studentsById.get(studentId);
    const stage = Math.min(4, Math.max(...items.map((i) => i.followUp.stage)) + 1);
    const base = escalationMessage(student, items, stage, data);
    const n = finalize(data, {
      id: newId('e', date, studentId, ctx.seq += 1),
      ...base,
      origin: 'escalation',
      escalatedFrom: items.map((i) => i.id),
      reference: `escalonamento:${items.map((i) => i.id).join(',')}`,
      evidence: { motivos: items.map((i) => ({ type: 'escalonamento', level: base.level, subjectId: i.subjectId, summary: `${i.subject}: contato em ${br(i.followUp.from)}, sem reação até ${br(i.followUp.checkOn)}` })) },
      forceReview: 'Escalonamento: contato anterior sem reação exige decisão humana.'
    }, { student, date, featureRow: ctx.featureRows?.[studentId], risk: ctx.risk?.predictions?.[studentId] });
    items.forEach((i) => { i.followUp.result = 'escalado'; i.followUp.escalatedTo = n.id; });
    enqueueForReview(data, n);
    data.notifications.unshift(n);
    created.push(n);
  }
  return created;
}

/* ——— Novos sinais por aluno ——— */

function hadRecentConcern(data, studentId, date, days = 28) {
  const since = rules.addDays(date, -days);
  return (data.notifications || []).some((n) => n.studentId === studentId && n.simulatedDate >= since && ['atencao', 'critico', 'coordenacao'].includes(n.tier) && n.status !== 'discarded');
}

function recoveryCandidate(data, student, weekly, date) {
  if (!weekly?.periodo) return null;
  const known = weekly.subjects.filter((s) => s.anterior && s.atual);
  if (!known.length) return null;
  const prev = known.reduce((sum, s) => sum + s.anterior.eventos, 0);
  const cur = known.reduce((sum, s) => sum + s.atual.eventos, 0);
  if (cur < 8 || cur < 2 * Math.max(prev, 1)) return null;
  if (!hadRecentConcern(data, student.id, date)) return null;
  const p = weekly.periodo.atual;
  return {
    type: 'retomada', kind: 'retomada', level: 'reminder', subjectId: null,
    reference: `retomada:${p.inicio}`,
    subject: 'Que bom ver você de volta ao AVA',
    summary: `Atividade subiu de ${prev} para ${cur} eventos na semana de ${br(p.inicio)}.`,
    body: `Olá, ${student.name.split(' ')[0]}! Vimos que você voltou a acessar o AVA na semana de ${br(p.inicio)} a ${br(p.fim)} (${cur} atividades registradas). Continue assim! Se quiser ajuda para colocar alguma entrega em dia, é só chamar.`,
    evidence: { periodo: weekly.periodo, motivos: [{ type: 'retomada', level: 'reminder', summary: `Retomada: ${prev} → ${cur} eventos por semana` }] }
  };
}

function predictionCandidate(data, student, weekly, risk, date) {
  const threshold = data.settings?.riskSuggestionThreshold ?? 0.5;
  if (!risk || risk.prob < threshold) return null;
  const since = rules.addDays(date, -14);
  if ((data.notifications || []).some((n) => n.studentId === student.id && n.kind === 'previsao' && n.simulatedDate >= since)) return null;
  const pct = Math.round(risk.prob * 100);
  return {
    type: 'previsao', kind: 'previsao', level: 'reminder', subjectId: null,
    reference: `previsao:${risk.week}`,
    subject: 'Prevenção: ritmo no AVA mudando',
    studentSummary: 'Notamos uma mudança no seu ritmo no AVA nas últimas semanas e queremos ajudar antes que as entregas acumulem.',
    summary: `IA: ${pct}% de chance de queda de atividade nas próximas 2 semanas, principalmente em ${short(data.subjects.find((s) => s.id === risk.subjectId)?.name || risk.subjectId)} (semana de ${br(risk.week)}: ${risk.features.eventos} eventos; média anterior ${risk.features.base}).`,
    body: `Olá, ${student.name.split(' ')[0]}. Passando para saber como está o semestre. Percebemos uma mudança no seu ritmo no AVA nas últimas semanas e queremos ajudar antes que as entregas acumulem.`,
    evidence: { periodo: weekly?.periodo || null, coleta: weekly ? { anterior: weekly.coleta.anterior.status, atual: weekly.coleta.atual.status } : null, motivos: [{ type: 'previsao', level: 'reminder', summary: `Chance estimada de queda nas próximas 2 semanas: ${pct}%` }] }
  };
}

function lastReviewDate(data, studentId, before) {
  // Sugestões criadas neste mesmo avanço (ex.: escalonamento) não contam: a nova as substitui e herda os motivos.
  return (data.notifications || [])
    .filter((n) => n.studentId === studentId && n.origin !== 'automatic_send' && n.simulatedDate && n.simulatedDate < before)
    .map((n) => n.simulatedDate).sort().at(-1) || null;
}

function processStudentSignals(data, date, ctx) {
  const fp = fingerprints(data);
  const created = [];
  for (const student of data.students) {
    const profile = academic.getStudentProfile(student.id, new Date(`${date}T12:00:00Z`));
    const weekly = avaService.getStudentWeekly(student.id, { referenceDate: date });
    const risk = ctx.risk?.predictions?.[student.id] || null;
    const raw = notificationService.buildCandidates(student, profile, weekly);
    const extra = [recoveryCandidate(data, student, weekly, date), predictionCandidate(data, student, weekly, risk, date)].filter(Boolean).map((c) => ({ ...c, studentId: student.id }));
    const fpOf = (c) => [student.id, c.subjectId, c.type, c.level, c.reference || ''].join('|');
    const candidates = [...raw, ...extra].filter((c) => !fp.includes(fpOf(c)));
    if (!candidates.length) continue;

    const opts = { student, date, featureRow: ctx.featureRows?.[student.id], risk };
    const withPolicy = candidates.map((c) => {
      const kind = proactive.kindOf(c);
      const tier = proactive.tierFor(kind, c.level);
      return { c, kind, tier, autonomy: proactive.autonomyFor(data.settings, kind, tier, student) };
    });

    // 1) Automáticos (informativo/incentivo liberados): um envio por categoria.
    for (const kind of [...new Set(withPolicy.filter((w) => w.autonomy.auto).map((w) => w.kind))]) {
      const group = withPolicy.filter((w) => w.autonomy.auto && w.kind === kind).map((w) => w.c);
      const merged = group.length === 1 ? group[0] : {
        ...group[0],
        subject: `${proactive.KINDS[kind].label}: ${group.length} avisos`,
        summary: group.map((g) => g.summary).join(' '),
        body: `Olá, ${student.name.split(' ')[0]}! ${group.map((g) => writer.stripGreeting(g.body)).join(' ')}`
      };
      const n = finalize(data, { id: newId('a', date, student.id, ctx.seq += 1), ...merged, evidence: merged.evidence || { motivos: group.map((g) => ({ type: g.type, level: g.level, subjectId: g.subjectId, summary: g.summary })) } }, opts);
      markAutoSent(data, n, student);
      group.forEach((g) => fp.push(fpOf(g)));
      data.notifications.unshift(n);
      created.push(n);
      ctx.autoSent += 1;
    }
    withPolicy.filter((w) => w.autonomy.optOut).forEach((w) => { fp.push(fpOf(w.c)); ctx.suppressed += 1; });

    // 2) Para revisão: consolida em uma sugestão (como na v6), com cooldown de 5 dias.
    const review = withPolicy.filter((w) => !w.autonomy.auto && !w.autonomy.optOut).map((w) => w.c);
    if (!review.length) continue;
    const digest = notificationService.buildDigestNotification(student, review, date);
    const tier = review.length === 1 ? proactive.tierFor(proactive.kindOf(review[0]), review[0].level) : (digest.level === 'critical' ? 'critico' : 'atencao');
    const last = lastReviewDate(data, student.id, date);
    if (tier !== 'critico' && last && rules.daysBetween(last, date) < 5) continue;
    review.forEach((c) => fp.push(fpOf(c)));
    const n = finalize(data, {
      id: newId('n', date, student.id, ctx.seq += 1),
      ...digest,
      kind: review.length === 1 ? proactive.kindOf(review[0]) : 'resumo',
      tier,
      subjectId: digest.subjectId || review[0]?.subjectId || null,
      evidence: { ...notificationService.buildEvidence(weekly, review) },
      forceReview: undefined
    }, opts);
    if (n.autonomy.auto) n.autonomy = { auto: false, reason: 'Vários sinais juntos: revisão humana.' };
    enqueueForReview(data, n);
    data.notifications.unshift(n);
    created.push(n);
  }
  return created;
}

/**
 * Lembrete de prazo que ficou na fila (quando a categoria está em revisão humana) perde o sentido
 * depois do prazo: sai da fila como "expirado", sem envio.
 */
function expireStaleReminders(data, date) {
  for (const n of data.notifications || []) {
    if (n.status !== 'pending_review' || n.kind !== 'prazo' || !n.activityIds?.length) continue;
    const dues = n.activityIds.map((id) => (data.activities || []).find((a) => a.id === id)?.dueDate).filter(Boolean);
    if (dues.length && dues.every((d) => d < date)) {
      n.status = 'superseded';
      n.expired = { on: date, reason: 'O prazo lembrado já passou.' };
    }
  }
}

/** Motivo mais relevante de uma sugestão, em uma linha (para fila e resumo da tutoria). */
function mainReason(n) {
  const motivos = (n.evidence?.motivos || []).filter((m) => !m.herdado);
  const order = { critical: 3, attention: 2, reminder: 1 };
  const best = [...motivos].sort((a, b) => (order[b.level] || 0) - (order[a.level] || 0))[0];
  const text = best?.summary || n.summary || n.subject;
  return text.length > 140 ? `${text.slice(0, 137)}…` : text;
}

/* ——— Resumo semanal da tutoria ——— */

function buildTutorDigest(data, date, risk) {
  const studentsById = new Map(data.students.map((s) => [s.id, s]));
  const pending = (data.notifications || []).filter((n) => n.status === 'pending_review');
  const byStudent = new Map();
  for (const n of pending) {
    const score = proactive.priorityScore(n, { risk: risk?.predictions?.[n.studentId]?.prob, today: date });
    const prev = byStudent.get(n.studentId);
    if (!prev || score > prev.score) byStudent.set(n.studentId, { n, score, count: (prev?.count || 0) + 1 });
    else prev.count += 1;
  }
  const top = [...byStudent.values()].sort((a, b) => b.score - a.score);
  const weekAgo = rules.addDays(date, -7);
  const autoLastWeek = (data.notifications || []).filter((n) => n.status === 'auto_sent' && n.simulatedDate > weekAgo && n.simulatedDate <= date).length;
  const reacted = (data.notifications || []).filter((n) => n.followUp?.reactedOn && n.followUp.reactedOn > weekAgo).length;
  const highRisk = Object.entries(risk?.predictions || {}).filter(([, p]) => p.level === 'alto').map(([id]) => studentsById.get(id)?.name).filter(Boolean);
  const lines = top.slice(0, 6).map(({ n, count }) => `• ${studentsById.get(n.studentId)?.name} [${proactive.TIERS[n.tier]?.label}]: ${mainReason(n)}${count > 1 ? ` (+${count - 1} item)` : ''}`);
  const critical = top.filter(({ n }) => ['critico', 'coordenacao'].includes(n.tier)).length;
  return {
    id: `t${date.replace(/-/g, '')}`,
    type: 'tutor_digest',
    audience: 'tutoria',
    date,
    to: data.support?.tutor?.email || 'tutoria',
    channel: 'email',
    subject: top.length ? `${top.length === 1 ? '1 aluno precisa' : `${top.length} alunos precisam`} de você esta semana` : 'Semana tranquila: nenhuma sugestão pendente',
    body: [
      `Resumo da semana de ${br(date)}.`,
      top.length ? `${plural(top.length, 'aluno', 'alunos')} com sugestão aguardando decisão${critical ? `, ${critical} em nível crítico` : ''}:` : 'Nenhuma sugestão aguardando decisão.',
      ...lines,
      top.length > 6 ? `• e mais ${plural(top.length - 6, 'aluno', 'alunos')} na fila.` : '',
      `Na última semana o sistema enviou ${plural(autoLastWeek, 'lembrete automático', 'lembretes automáticos')}, e ${reacted === 1 ? '1 contato teve' : `${reacted} contatos tiveram`} reação no AVA.`,
      highRisk.length ? `A IA estima chance alta de queda nas próximas 2 semanas para: ${highRisk.slice(0, 5).join(', ')}${highRisk.length > 5 ? '…' : ''}.` : ''
    ].filter(Boolean).join('\n'),
    stats: { studentsWaiting: top.length, critical, autoLastWeek, reacted, highRisk: highRisk.length },
    students: top.slice(0, 10).map(({ n, score }) => ({ studentId: n.studentId, notificationId: n.id, score, tier: n.tier, subject: n.subject }))
  };
}

/**
 * Executado depois que o calendário avança: acompanhamentos, novos sinais e resumo semanal.
 * `ctx` traz contadores dos lembretes diários.
 */
function afterAdvance(from, to, ctx = {}) {
  const risk = riskModel.buildModel();
  const data = repository.readDataForUpdate();
  data.notifications ||= [];
  data.outbox ||= [];
  const run = { seq: ctx.seq || 0, autoSent: ctx.autoSent || 0, suppressed: ctx.suppressed || 0, risk, featureRows: featureRowsById(data, to) };
  const index = proactive.buildEventIndex(repository.readEvents());
  expireStaleReminders(data, to);
  const escalations = processFollowUps(data, to, index, run);
  const created = processStudentSignals(data, to, run);

  let digest = null;
  if (rules.weekStart(to) > rules.weekStart(from)) {
    digest = buildTutorDigest(data, to, risk);
    data.outbox = [digest, ...data.outbox.filter((o) => o.id !== digest.id)].slice(0, 40);
  }
  repository.writeData(data);
  return {
    data,
    created,
    escalations,
    digest,
    autoSent: run.autoSent,
    suppressed: run.suppressed,
    reviewCreated: created.filter((n) => n.status === 'pending_review').length + escalations.length
  };
}

/** Ao aprovar/ajustar: atenção sai no canal do aluno (simulado); crítico é contato humano. Ambos abrem acompanhamento. */
function onReviewed(data, n) {
  if (!['approved', 'adjusted'].includes(n.status)) return n;
  const student = data.students.find((s) => s.id === n.studentId);
  const date = n.review.simulatedDate;
  if (['critico', 'coordenacao'].includes(n.tier)) {
    n.humanContact = { date, by: n.review.reviewer, note: 'Contato feito pela tutoria/coordenação, fora do sistema.' };
  } else if (student) {
    n.delivery = proactive.scheduleDelivery(student, date, data.settings);
    n.channel = n.delivery.channel;
  }
  proactive.startFollowUp(n, n.delivery?.date || date, data.settings);
  return n;
}

module.exports = {
  mainReason,
  afterAdvance,
  dailyReminders,
  onReviewed,
  buildTutorDigest,
  contactDatesByStudent,
  featureRowsById,
  finalize,
  enqueueForReview,
  markAutoSent
};
