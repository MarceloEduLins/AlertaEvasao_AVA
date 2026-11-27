const test = require('node:test');
const assert = require('node:assert/strict');
const proactive = require('../src/services/proactive.service');
const profiles = require('../src/services/profiles.service');
const writer = require('../src/services/writer.service');
const support = require('../src/services/support.service');

const settings = {
  autonomy: { autoKinds: ['prazo', 'retomada', 'frequencia_lembrete'] },
  sendTimes: { manha: '09:30', tarde: '14:00', noite: '19:30' },
  quietHours: { start: '21:00', end: '08:00' },
  followUpDays: 7
};
const student = (prefs = {}) => ({ id: 'sx', pseudoId: 'ps-x', name: 'Ana Teste', preferences: { autoMessages: true, channel: 'whatsapp', horario: 'noite', fimDeSemana: false, ...prefs } });

test('T25 níveis de autonomia: informativo sai sozinho; atenção revisa; crítico nunca é automático', () => {
  assert.equal(proactive.tierFor('prazo', 'reminder'), 'informativo');
  assert.equal(proactive.tierFor('retomada', 'reminder'), 'incentivo');
  assert.equal(proactive.tierFor('ava_semana', 'attention'), 'atencao');
  assert.equal(proactive.tierFor('frequencia', 'critical'), 'critico');
  assert.equal(proactive.tierFor('escalonamento', 'critical', 4), 'coordenacao');
  assert.equal(proactive.autonomyFor(settings, 'prazo', 'informativo', student()).auto, true);
  assert.equal(proactive.autonomyFor(settings, 'ava_semana', 'atencao', student()).auto, false);
  const unsafe = { autonomy: { autoKinds: ['frequencia'] } };
  assert.equal(proactive.autonomyFor(unsafe, 'frequencia', 'critico', student()).auto, false, 'nem a configuração libera crítico');
  assert.equal(proactive.kindOf({ type: 'attendance', level: 'reminder' }), 'frequencia_lembrete');
  assert.equal(proactive.kindOf({ type: 'attendance', level: 'attention' }), 'frequencia');
});

test('T26 consentimento: aluno que recusou não recebe automático', () => {
  const r = proactive.autonomyFor(settings, 'prazo', 'informativo', student({ autoMessages: false }));
  assert.equal(r.auto, false);
  assert.equal(r.optOut, true);
});

test('T27 canal e horário: respeita preferência, horário de silêncio e fim de semana', () => {
  const weekday = proactive.scheduleDelivery(student(), '2026-03-11', settings);
  assert.deepEqual([weekday.channel, weekday.date, weekday.time], ['whatsapp', '2026-03-11', '19:30']);
  const saturday = proactive.scheduleDelivery(student(), '2026-03-14', settings);
  assert.equal(saturday.date, '2026-03-16', 'sábado passa para segunda');
  assert.equal(saturday.shiftedFromWeekend, true);
  const okWeekend = proactive.scheduleDelivery(student({ fimDeSemana: true }), '2026-03-14', settings);
  assert.equal(okWeekend.date, '2026-03-14');
  const late = proactive.scheduleDelivery(student({ horario: 'noite' }), '2026-03-11', { ...settings, sendTimes: { noite: '22:30' } });
  assert.equal(late.time, '08:00', 'horário dentro do silêncio vai para o fim da janela');
  assert.equal(proactive.reminderTriggerDate(student(), '2026-03-16', 2), '2026-03-13', 'lembrete de sábado recua para sexta');
});

test('T28 lembrete de prazo só sai sem entrega e sem abrir o material', () => {
  const data = {
    settings: { reminderLeadDays: 2 },
    students: [{ id: 's1', pseudoId: 'ps-1', preferences: { fimDeSemana: true } }, { id: 's2', pseudoId: 'ps-2', preferences: { fimDeSemana: true } }, { id: 's3', pseudoId: 'ps-3', preferences: { fimDeSemana: true } }],
    activities: [{ id: 'a1', subjectId: 'alg', title: 'Atividade 1', dueDate: '2026-03-13' }]
  };
  const index = proactive.buildEventIndex([
    { id: 'e1', aluno: 'ps-2', disciplina: 'alg', data: '2026-03-09', tipo: 'material' },
    { id: 'e2', aluno: 'ps-3', disciplina: 'alg', data: '2026-03-10', tipo: 'entrega', atividade: 'a1' }
  ]);
  const out = proactive.deadlineCandidates(data, '2026-03-11', index);
  assert.deepEqual(out.map((o) => o.student.id), ['s1']);
  assert.equal(proactive.deadlineCandidates(data, '2026-03-10', index).length, 0, 'só no dia do gatilho');
});

test('T29 acompanhamento: reação no prazo encerra; sem reação habilita o escalonamento', () => {
  const n = proactive.startFollowUp({ tier: 'informativo', kind: 'prazo', subjectId: 'alg', activityIds: ['a1'] }, '2026-03-11', settings);
  assert.deepEqual([n.followUp.stage, n.followUp.checkOn], [1, '2026-03-18']);
  const s = student();
  const reacted = proactive.buildEventIndex([{ id: 'e', aluno: 'ps-x', disciplina: 'alg', data: '2026-03-12', tipo: 'entrega', atividade: 'a1' }]);
  assert.equal(proactive.reactionFor(n, s, reacted, '2026-03-18'), '2026-03-12');
  const silent = proactive.buildEventIndex([{ id: 'e', aluno: 'ps-x', disciplina: 'alg', data: '2026-03-12', tipo: 'acesso' }]);
  assert.equal(proactive.reactionFor(n, s, silent, '2026-03-18'), null, 'só abrir o AVA não conta como reação ao lembrete de prazo');
  assert.ok(proactive.priorityScore({ tier: 'critico' }) > proactive.priorityScore({ tier: 'atencao' }));
});

test('T30 perfil vira estratégia e o redator inclui uma oferta concreta', () => {
  assert.equal(profiles.profileForRow({ avgAttendance: 70, avgGrade: 7.5, avgInactiveDays: 1, pendingActivities: 0, avgExamGrade: 7.5, avgProjectGrade: 7.5 }), 'Risco por frequência');
  assert.equal(profiles.profileForRow({ avgAttendance: 95, avgGrade: 6, avgInactiveDays: 1, pendingActivities: 0, avgExamGrade: 5, avgProjectGrade: 7.5 }), 'Dificuldade em provas');
  assert.equal(profiles.strategyFor('Dificuldade em provas 2').key, 'provas');
  const supportData = { tutor: { horario: 'seg a sex', email: 't@x' }, monitoria: [{ subjectId: 'alg', monitor: 'Monitoria de Algoritmos', dia: 'Terça', horario: '13:30', local: 'Lab 3' }] };
  const body = writer.composeLocal({ student: { name: 'Ana Teste' }, notification: { tier: 'atencao', body: 'Olá, Ana. Sua nota ficou abaixo de 7.' }, strategy: profiles.strategyFor('Dificuldade em provas'), support: supportData, subject: { id: 'alg', name: 'Raciocínio Algorítmico' } });
  assert.match(body, /^Olá, Ana\./);
  assert.match(body, /Monitoria de Algoritmos \(terça, 13:30, Lab 3\)/);
  assert.equal((body.match(/Olá/g) || []).length, 1, 'sem saudação duplicada');
  const light = writer.composeLocal({ student: { name: 'Ana Teste' }, notification: { tier: 'informativo', body: 'Olá, Ana! Lembrete rápido.' }, strategy: profiles.strategyFor('Perfil estável'), support: supportData });
  assert.equal(light, 'Olá, Ana! Lembrete rápido.');
});

test('T31 assistente reconhece a intenção da pergunta', () => {
  assert.equal(support.detectIntent('O que vence essa semana?'), 'prazos');
  assert.equal(support.detectIntent('estou atrasado em quê?'), 'atrasadas');
  assert.equal(support.detectIntent('Quantas faltas eu ainda posso ter'), 'faltas');
  assert.equal(support.detectIntent('monta um plano de estudo'), 'plano');
  assert.equal(support.detectIntent('to muito desanimado'), 'emocional');
  assert.equal(support.detectIntent('xyz'), 'ajuda_geral');
});
