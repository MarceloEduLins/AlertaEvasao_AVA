/**
 * Proatividade voltada ao próprio aluno: portal, plano de estudo, assistente e grupos de estudo.
 *
 * Princípio: o aluno vê os PRÓPRIOS dados (prazos, pendências, frequência, mensagens recebidas)
 * e nunca vê pontuação de risco, perfil do K-Means ou chance de aceite. Esses são instrumentos
 * da tutoria, não rótulos para o aluno.
 */
const repository = require('../repositories/academic.repository');
const academic = require('./academic.service');
const ava = require('./ava.service');
const rules = require('./ava-rules');
const writer = require('./writer.service');

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const weekday = (iso) => WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const br = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const short = writer.short;

/** "1 atividade", "2 atividades" (em vez de "atividade(s)"). */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function deliveriesOf(data, student) {
  const agg = ava.aggregateAll(data);
  return new Map((agg.deliveriesByStudent.get(student.pseudoId) || []).map((e) => [e.atividade, e.data.slice(0, 10)]));
}

/** Prazos do aluno: atrasadas (até 21 dias) e próximas (até `days` dias), com situação da entrega. */
function deadlinesFor(data, student, days = 14) {
  const today = data.simulation.currentDate;
  const delivered = deliveriesOf(data, student);
  const known = !student.avaHistoryFrom || today >= student.avaHistoryFrom;
  const subjectName = (id) => short(data.subjects.find((s) => s.id === id)?.name || id);
  const items = (data.activities || []).map((a) => ({
    id: a.id,
    title: a.title,
    subjectId: a.subjectId,
    subjectName: subjectName(a.subjectId),
    dueDate: a.dueDate,
    deliveredOn: delivered.get(a.id) || null
  }));
  const upcoming = items.filter((a) => a.dueDate >= today && a.dueDate <= rules.addDays(today, days)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdue = known
    ? items.filter((a) => a.dueDate < today && !a.deliveredOn && rules.daysBetween(a.dueDate, today) <= 21).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    : [];
  return { today, known, upcoming, overdue };
}

/** Plano dos próximos 7 dias: atrasadas primeiro, depois por prazo; no máximo 2 blocos por dia. */
function studyPlan(data, student) {
  const { today, upcoming, overdue } = deadlinesFor(data, student, 7);
  const tasks = [
    ...overdue.map((a) => ({ ...a, kind: 'atrasada', latest: rules.addDays(today, 3) })),
    ...upcoming.filter((a) => !a.deliveredOn).map((a) => ({ ...a, kind: 'prazo', latest: rules.addDays(a.dueDate, -1) }))
  ];
  const days = [];
  for (let i = 1; i <= 7; i += 1) {
    const date = rules.addDays(today, i);
    const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
    days.push({ date, weekday: weekday(date), weekend, items: [] });
  }
  const unplaced = [];
  for (const task of tasks) {
    const slot = days.find((d) => d.date <= (task.latest < days[0].date ? days[0].date : task.latest) && d.items.length < (d.weekend ? 1 : 2));
    if (slot) slot.items.push({ title: task.title, subjectName: task.subjectName, dueDate: task.dueDate, kind: task.kind, minutes: task.kind === 'atrasada' ? 60 : 45 });
    else unplaced.push(task);
  }
  return { from: rules.addDays(today, 1), days, unplaced, total: tasks.length };
}

/**
 * Grupos de estudo por disciplina: alunos com pendência ou nota abaixo de 7 + um colega de
 * referência (nota ≥ 8, sem pendência). É só uma sugestão: os colegas recebem convite e escolhem.
 */
function studyGroups(classId) {
  const data = repository.readData();
  const profiles = repository.listStudents(classId).map((s) => academic.getStudentProfile(s.id));
  const result = [];
  for (const subject of data.subjects) {
    const rows = profiles.map((p) => {
      const item = p.subjects.find((x) => x.subject.id === subject.id);
      return { studentId: p.student.id, name: p.student.name, grade: item?.assessments[0]?.grade ?? null, pending: item?.ava.pendingActivities ?? 0 };
    });
    const need = rows.filter((r) => r.pending > 0 || (r.grade !== null && r.grade < 7)).sort((a, b) => (b.pending - a.pending) || ((a.grade ?? 10) - (b.grade ?? 10)));
    const peers = rows.filter((r) => r.grade !== null && r.grade >= 8 && r.pending === 0).sort((a, b) => b.grade - a.grade);
    const groups = [];
    for (let i = 0; i < need.length; i += 3) {
      const members = need.slice(i, i + 3);
      const peer = peers[groups.length] || null;
      groups.push({ id: `${subject.id}-g${groups.length + 1}`, peer, members });
    }
    result.push({
      subjectId: subject.id,
      subjectName: short(subject.name),
      monitoria: (data.support?.monitoria || []).find((m) => m.subjectId === subject.id) || null,
      needCount: need.length,
      peerCount: peers.length,
      groups
    });
  }
  return result;
}

function messagesFor(data, studentId) {
  return (data.notifications || [])
    .filter((n) => n.studentId === studentId && ['auto_sent', 'approved', 'adjusted'].includes(n.status))
    .map((n) => {
      const human = ['critico', 'coordenacao'].includes(n.tier);
      return {
        id: n.id,
        date: n.delivery?.date || n.review?.simulatedDate || n.simulatedDate,
        time: n.delivery?.time || null,
        channel: human ? 'contato humano' : n.delivery?.channel || 'email',
        subject: n.subject,
        body: human ? 'A tutoria entrou em contato com você pessoalmente.' : (n.finalBody || n.body),
        auto: n.status === 'auto_sent',
        kind: n.kind
      };
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function portal(studentId) {
  const data = repository.readData();
  const student = data.students.find((s) => s.id === studentId);
  if (!student) return null;
  const profile = academic.getStudentProfile(studentId);
  const deadlines = deadlinesFor(data, student, 14);
  const groups = studyGroups(student.classId);
  const myGroups = groups.flatMap((g) => g.groups
    .filter((grp) => grp.members.some((m) => m.studentId === studentId) || grp.peer?.studentId === studentId)
    .map((grp) => ({ subjectId: g.subjectId, subjectName: g.subjectName, monitoria: g.monitoria, role: grp.peer?.studentId === studentId ? 'referencia' : 'participante', colegas: [grp.peer, ...grp.members].filter((m) => m && m.studentId !== studentId).map((m) => m.name.split(' ')[0]) })));
  return {
    student: { id: student.id, name: student.name, firstName: student.name.split(' ')[0], email: student.email, preferences: student.preferences || {} },
    today: data.simulation.currentDate,
    deadlines,
    plan: studyPlan(data, student),
    subjects: profile.subjects.map((s) => ({
      subjectId: s.subject.id,
      subjectName: short(s.subject.name),
      attendance: s.attendance.currentAttendance,
      remainingAbsences: s.attendance.remainingAbsences,
      lastGrade: s.assessments[0] ? { name: s.assessments[0].name, grade: s.assessments[0].grade, weakest: s.assessments[0].weakest?.type || null } : null,
      monitoria: (data.support?.monitoria || []).find((m) => m.subjectId === s.subject.id) || null
    })),
    history: ava.getStudentHistory(studentId, 6),
    messages: messagesFor(data, studentId),
    support: data.support,
    groups: myGroups
  };
}

/* ——— Assistente ——— */

const normalize = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const INTENTS = [
  ['emocional', /(desanim|cansad|ansios|triste|sobrecarreg|nao aguento|desistir|estressad)/],
  ['saudacao', /^(oi|ola|bom dia|boa tarde|boa noite|e ai)\b/],
  ['atrasadas', /(atras|pendent|devendo|acumul|perdi|esqueci)/],
  ['prazos', /(prazo|entreg|vence|semana|proxim|agenda)/],
  ['faltas', /(falta|frequen|presenc)/],
  ['notas', /(nota|\bra\d?\b|media|prova|resultado)/],
  ['plano', /(plano|organiz|estud|cronograma|rotina|comecar|por onde)/],
  ['apoio', /(ajuda|monitor|tutor|grupo|duvida|professor|apoio)/]
];

function detectIntent(message) {
  const text = normalize(message).trim();
  return INTENTS.find(([, re]) => re.test(text))?.[0] || 'ajuda_geral';
}

function localAnswer(intent, p) {
  const list = (items) => items.map((a) => `• ${a.title.replace(/ de .*/, '')} de ${a.subjectName} — ${weekday(a.dueDate)}, ${br(a.dueDate)}${a.deliveredOn ? ' (entregue)' : ''}`).join('\n');
  const pendingUpcoming = p.deadlines.upcoming.filter((a) => !a.deliveredOn);
  switch (intent) {
    case 'saudacao':
      return `Oi, ${p.student.firstName}! Posso te mostrar o que vence nesta semana, o que está atrasado, sua margem de faltas, suas notas ou montar um plano de estudo para os próximos 7 dias.`;
    case 'prazos': {
      const week = pendingUpcoming.filter((a) => a.dueDate <= rules.addDays(p.today, 7));
      return week.length ? `Nos próximos 7 dias você tem ${plural(week.length, 'entrega', 'entregas')}:\n${list(week)}` : 'Nenhuma entrega pendente nos próximos 7 dias. Bom momento para adiantar algo ou revisar conteúdo.';
    }
    case 'atrasadas':
      if (!p.deadlines.known) return 'Ainda não tenho seu histórico completo do AVA, então não consigo dizer o que está atrasado. Confira direto na página das disciplinas.';
      return p.deadlines.overdue.length ? `Você tem ${plural(p.deadlines.overdue.length, 'atividade', 'atividades')} com prazo vencido e sem entrega registrada:\n${list(p.deadlines.overdue)}\nMuitas disciplinas aceitam entrega atrasada: vale perguntar ao professor. Quer que eu monte um plano para colocar em dia?` : 'Nada atrasado por aqui. Continue assim!';
    case 'faltas': {
      const tight = [...p.subjects].sort((a, b) => a.remainingAbsences - b.remainingAbsences);
      return `Sua margem de faltas por disciplina:\n${tight.map((s) => `• ${s.subjectName}: ${String(s.attendance).replace('.', ',')}% de frequência, ${s.remainingAbsences > 0 ? `${s.remainingAbsences === 1 ? 'resta 1 falta' : `restam ${s.remainingAbsences} faltas`}` : 'sem margem'}`).join('\n')}${tight[0]?.remainingAbsences <= 3 ? `\nAtenção a ${tight[0].subjectName}. Se houver motivo para as faltas, a tutoria orienta sobre justificativas.` : ''}`;
    }
    case 'notas': {
      const graded = p.subjects.filter((s) => s.lastGrade);
      if (!graded.length) return 'Ainda não há notas de RA liberadas neste semestre.';
      return `Suas últimas notas:\n${graded.map((s) => `• ${s.subjectName}: ${s.lastGrade.name} = ${s.lastGrade.grade.toFixed(1).replace('.', ',')}${s.lastGrade.grade < 7 && s.lastGrade.weakest ? ` (ponto mais fraco: ${s.lastGrade.weakest})` : ''}`).join('\n')}`;
    }
    case 'plano': {
      const days = p.plan.days.filter((d) => d.items.length);
      if (!days.length) return 'Sem entregas para os próximos 7 dias. Uma sugestão: reserve 2 blocos de 45 min para revisar a disciplina em que você tem menos segurança.';
      return `Plano sugerido para os próximos 7 dias:\n${days.map((d) => `• ${d.weekday} (${br(d.date)}): ${d.items.map((i) => `${i.title.replace(/ de .*/, '')} de ${i.subjectName} (${i.minutes} min${i.kind === 'atrasada' ? ', atrasada' : ''})`).join(' + ')}`).join('\n')}${p.plan.unplaced.length ? `\n${p.plan.unplaced.length === 1 ? 'Uma tarefa não coube' : `${p.plan.unplaced.length} tarefas não couberam`}: vale conversar com a tutoria.` : ''}`;
    }
    case 'apoio': {
      const t = p.support?.tutor;
      const mon = p.subjects.filter((s) => s.monitoria).slice(0, 3).map((s) => `• ${s.monitoria.monitor}: ${s.monitoria.dia.toLowerCase()}, ${s.monitoria.horario}, ${s.monitoria.local}`);
      const groups = p.groups.slice(0, 2).map((g) => `• Grupo de estudo em ${g.subjectName}${g.colegas.length ? ` com ${g.colegas.join(', ')}` : ''}`);
      return [`Você pode contar com:`, t ? `• Tutoria: ${t.horario} (${t.email})` : '', ...mon, ...groups].filter(Boolean).join('\n');
    }
    case 'emocional':
      return `Sinto muito que esteja pesado, ${p.student.firstName}. Você não precisa resolver tudo de uma vez: dá para começar por uma única tarefa pequena. A tutoria (${p.support?.tutor?.email || 'do curso'}) pode conversar com você e ajudar a reorganizar o semestre. Se estiver muito difícil, procure também o apoio psicopedagógico da instituição.`;
    default:
      return 'Posso ajudar com: "o que vence esta semana?", "estou atrasado em quê?", "quantas faltas posso ter?", "minhas notas", "monta um plano de estudo" ou "onde consigo ajuda?".';
  }
}

async function assistant(studentId, message) {
  const p = portal(studentId);
  if (!p) return null;
  const intent = detectIntent(message);
  const local = localAnswer(intent, p);
  const suggestions = ['O que vence esta semana?', 'Estou atrasado em quê?', 'Monta um plano de estudo', 'Onde consigo ajuda?'];
  if (!writer.llmConfig().enabled || intent === 'emocional') return { intent, answer: local, engine: 'local', suggestions };
  try {
    const context = {
      hoje: p.today,
      proximasEntregas: p.deadlines.upcoming.filter((a) => !a.deliveredOn).map((a) => ({ atividade: a.title, disciplina: a.subjectName, prazo: a.dueDate })),
      atrasadas: p.deadlines.overdue.map((a) => ({ atividade: a.title, disciplina: a.subjectName, prazo: a.dueDate })),
      frequencia: p.subjects.map((s) => ({ disciplina: s.subjectName, percentual: s.attendance, faltasRestantes: s.remainingAbsences })),
      notas: p.subjects.filter((s) => s.lastGrade).map((s) => ({ disciplina: s.subjectName, ra: s.lastGrade.name, nota: s.lastGrade.grade })),
      plano: p.plan.days.filter((d) => d.items.length).map((d) => ({ dia: `${d.weekday} ${d.date}`, tarefas: d.items.map((i) => `${i.title} (${i.minutes} min)`) })),
      apoio: { tutoria: p.support?.tutor, monitorias: p.subjects.map((s) => s.monitoria).filter(Boolean) }
    };
    const { text, model } = await writer.callLlm(
      'Você é o assistente acadêmico do aluno. Responda em português do Brasil, em até 120 palavras, só com base nos dados fornecidos. Seja acolhedor e prático. Não fale de risco, evasão nem de outros alunos.',
      `Dados do aluno (JSON):\n${JSON.stringify(context)}\n\nPergunta: ${String(message).slice(0, 500)}`
    );
    return { intent, answer: text, engine: 'llm', model, suggestions };
  } catch (error) {
    return { intent, answer: local, engine: 'local', note: `LLM indisponível (${error.message}).`, suggestions };
  }
}

module.exports = { portal, studyPlan, studyGroups, deadlinesFor, assistant, detectIntent, localAnswer };
