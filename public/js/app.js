import { api } from './api.js';
import { state, rememberReviewer } from './state.js';
import { esc, empty, shortSubject } from './ui.js';
import * as views from './views.js';
import * as v7 from './views-v7.js';

const $ = (sel) => document.querySelector(sel);
const viewEl = $('#view');
const navEl = $('#nav');
const clockEl = $('#clock');
const drawerRoot = $('#drawer-root');
const toastEl = $('#toast');
let lastImport = null;

function toast(message, { error = false } = {}) {
  toastEl.textContent = message;
  toastEl.classList.toggle('error', error);
  toastEl.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastEl.classList.remove('show'), error ? 5200 : 3600);
}

async function loadCore() {
  const [simulation, dashboard, avaOverview, pending, risk, impact] = await Promise.all([
    api.simulation(), api.dashboard(state.classId), api.avaOverview(state.classId), api.notifications({ status: 'pending', sort: 'priority' }),
    api.risk().catch(() => null), api.impact().catch(() => null)
  ]);
  Object.assign(state, { simulation, dashboard, avaOverview, pending, risk, impact });
  if (!state.policy) state.policy = await api.policy().catch(() => null);
  if (!state.selectedStudentId) state.selectedStudentId = simulation.focusStudent?.id || dashboard.students[0]?.student.id || null;
}

function studentName(id) { return state.dashboard?.students.find((p) => p.student.id === id)?.student.name || id; }
function subjectName(id) { return state.simulation?.subjects.find((s) => s.id === id)?.name || id; }

function renderChrome() {
  navEl.innerHTML = views.nav(state.view, state.pending.length);
  clockEl.innerHTML = views.clock(state.simulation);
}

// Cada render recebe um número; se outra tela começar a carregar antes desta terminar,
// o resultado antigo é descartado (evita uma tela lenta sobrescrever a que o usuário abriu).
let renderSeq = 0;
async function render({ focus = false, cached = false } = {}) {
  const token = ++renderSeq;
  const view = { set innerHTML(html) { if (token === renderSeq) viewEl.innerHTML = html; } };
  renderChrome();
  try {
    if (state.view === 'overview') {
      const digest = (await api.outbox('tutoria').catch(() => []))[0] || null;
      view.innerHTML = views.overview({ sim: state.simulation, dashboard: state.dashboard, ava: state.avaOverview, pending: state.pending, risk: state.risk, digest, impact: state.impact });
    } else if (state.view === 'review') {
      // Seleção, filtro e agrupamento reaproveitam a lista já carregada (no fim do semestre ela passa de 1 MB).
      const all = cached && state.reviewCache ? state.reviewCache
        : (await api.notifications({ sort: state.reviewOrder === 'priority' ? 'priority' : '' })).filter((n) => n.status !== 'auto_sent');
      state.reviewCache = all;
      const items = state.reviewFilter === 'pending' ? all.filter((n) => n.status === 'pending_review')
        : state.reviewFilter === 'decided' ? all.filter((n) => n.review)
          : state.reviewFilter === 'superseded' ? all.filter((n) => n.status === 'superseded') : all;
      const pendingIds = new Set(all.filter((n) => n.status === 'pending_review').map((n) => n.id));
      [...state.selected].forEach((id) => { if (!pendingIds.has(id)) state.selected.delete(id); });
      view.innerHTML = views.review({
        items, filter: state.reviewFilter, order: state.reviewOrder, group: state.reviewGroup, selected: state.selected,
        reviewer: state.reviewer, studentName, subjectName, editing: state.editing, today: state.simulation.simulation.currentDate,
        counts: { pending: pendingIds.size, decided: all.filter((n) => n.review).length, superseded: all.filter((n) => n.status === 'superseded').length, all: all.length }
      });
    } else if (state.view === 'class') {
      view.innerHTML = views.classView({ dashboard: state.dashboard, ava: state.avaOverview, filter: state.classFilter, search: state.classSearch, risk: state.risk });
    } else if (state.view === 'student') {
      view.innerHTML = '<p class="loading">Carregando aluno…</p>';
      const id = state.selectedStudentId;
      const [profile, weekly, suggestions] = await Promise.all([api.profile(id), api.avaWeekly(id), api.notifications({ studentId: id })]);
      const profileName = suggestions.find((n) => n.ai?.profile)?.ai.profile;
      const strategy = profileName && state.policy ? { profile: profileName, ...state.policy.strategies[profileName] } : null;
      view.innerHTML = views.studentView({ profile, weekly, suggestions, sim: state.simulation, risk: state.risk?.predictions?.[id] || null, strategy });
    } else if (state.view === 'portal') {
      view.innerHTML = '<p class="loading">Carregando portal…</p>';
      state.portalStudentId ||= state.selectedStudentId;
      const data = await api.portal(state.portalStudentId);
      const chat = state.chats[state.portalStudentId] ||= { messages: [], engine: 'local' };
      view.innerHTML = v7.portal({ data, students: state.dashboard.students.map((p) => p.student), chat });
      const log = document.getElementById('chat-log'); if (log) log.scrollTop = log.scrollHeight;
    } else if (state.view === 'outbox') {
      const items = await api.outbox();
      view.innerHTML = v7.outbox({ items, audience: state.outboxAudience, kindFilter: state.outboxKind, today: state.simulation.simulation.currentDate, preview: state.digestPreview });
    } else if (state.view === 'impact') {
      state.impact = await api.impact();
      view.innerHTML = v7.impactView({ impact: state.impact });
    } else if (state.view === 'settings') {
      view.innerHTML = '<p class="loading">Carregando configurações…</p>';
      const [settings, status] = await Promise.all([api.settings(), api.systemStatus().catch(() => null)]);
      view.innerHTML = v7.settingsView({ settings, policy: state.policy, status });
    } else if (state.view === 'collection') {
      view.innerHTML = views.collection({ ava: state.avaOverview, subjects: state.simulation.subjects, importResult: lastImport });
    } else if (state.view === 'semester') {
      view.innerHTML = views.semester({ sim: state.simulation });
    } else if (state.view === 'clusters') {
      view.innerHTML = `<p class="loading">${state.aiTab === 'kmeans' ? 'Executando K-Means em Python…' : 'Treinando o modelo…'}</p>`;
      let clusters = null; let clustersError = null;
      const [status, risk, acceptance, settings] = await Promise.all([api.systemStatus().catch(() => null), api.risk(), api.acceptance(), api.settings()]);
      if (state.aiTab === 'kmeans') { try { clusters = await api.clusters(state.classId); } catch (error) { clustersError = error.message; } }
      view.innerHTML = v7.aiPage({ tab: state.aiTab, clusters, clustersError, status, risk, acceptance, policy: state.policy, studentName, subjects: state.simulation.subjects, settings });
    } else if (state.view === 'about') {
      view.innerHTML = '<p class="loading">Verificando componentes…</p>';
      const status = await api.systemStatus().catch(() => null);
      view.innerHTML = views.about({ status });
    }
  } catch (error) {
    view.innerHTML = empty('Não foi possível carregar esta tela', `${error.message} Se a IA estiver indisponível, rode "python -m pip install -r requirements.txt" e "npm run check:ai".`);
  }
  if (focus && token === renderSeq) viewEl.focus({ preventScroll: true });
}

async function go(view, extra = {}) {
  Object.assign(state, extra);
  state.view = view;
  window.scrollTo({ top: 0 });
  await render({ focus: true });
}

async function refreshAfterChange() {
  await loadCore();
  await render();
}

async function withBusy(button, task) {
  const buttons = document.querySelectorAll('[data-action="advance"],[data-action="next-event"],[data-action="reset"],[data-action="prepare-demo"]');
  buttons.forEach((b) => { b.disabled = true; });
  if (button) button.setAttribute('aria-busy', 'true');
  try { await task(); } catch (error) { toast(error.message, { error: true }); }
  finally { if (button) button.removeAttribute('aria-busy'); }
}

function closeDrawer() { drawerRoot.innerHTML = ''; }

async function decide(button) {
  const id = button.dataset.id;
  const card = document.getElementById(`card-${id}`);
  const decision = button.dataset.decision;
  const reviewer = card.querySelector('[data-reviewer]').value.trim();
  const noteInput = card.querySelector(`#note-${CSS.escape(id)}`);
  const note = noteInput.value.trim();
  if (!reviewer) { toast('Informe seu nome como responsável antes de decidir.', { error: true }); card.querySelector('[data-reviewer]').focus(); return; }
  if (decision === 'descartar' && !note) { toast('Para descartar, escreva o motivo na observação.', { error: true }); noteInput.focus(); return; }
  const payload = { decision, reviewer, note };
  if (decision === 'ajustar') payload.body = card.querySelector(`#edit-${CSS.escape(id)}`).value;
  try {
    await api.review(id, payload);
    rememberReviewer(reviewer);
    state.editing.delete(id);
    const label = { aceitar: 'Sugestão aceita', ajustar: 'Ajuste salvo', descartar: 'Sugestão descartada' }[decision];
    toast(`${label}. ${decision === 'descartar' ? 'Nada será enviado.' : 'Envio agendado (simulado) e acompanhamento aberto.'}`);
    await refreshAfterChange();
  } catch (error) {
    toast(error.message, { error: true });
  }
}

async function batchDecide(decision) {
  const reviewer = $('#batch-reviewer')?.value.trim();
  const note = $('#batch-note')?.value.trim();
  if (!reviewer) { toast('Informe seu nome como responsável.', { error: true }); $('#batch-reviewer')?.focus(); return; }
  if (decision === 'descartar' && !note) { toast('Para descartar em lote, escreva o motivo.', { error: true }); $('#batch-note')?.focus(); return; }
  try {
    const result = await api.reviewBatch({ ids: [...state.selected], decision, reviewer, note });
    rememberReviewer(reviewer);
    state.selected.clear();
    toast(`${result.message}${result.skipped.length ? ` ${result.skipped.length} ${result.skipped.length === 1 ? 'ignorada' : 'ignoradas'}.` : ''}`);
    await refreshAfterChange();
  } catch (error) { toast(error.message, { error: true }); }
}

async function sendChat(text) {
  const message = String(text || '').trim();
  if (!message) return;
  const id = state.portalStudentId;
  const chat = state.chats[id] ||= { messages: [], engine: 'local' };
  chat.messages.push({ from: 'me', text: message });
  chat.messages.push({ from: 'bot', text: '…' });
  await render();
  try {
    const answer = await api.assistant(id, message);
    chat.messages[chat.messages.length - 1] = { from: 'bot', text: answer.answer };
    chat.engine = answer.engine;
  } catch (error) {
    chat.messages[chat.messages.length - 1] = { from: 'bot', text: `Não consegui responder agora (${error.message}).` };
  }
  await render();
  $('#chat-input')?.focus();
}

async function readCsvInput() {
  const file = $('#csv-file')?.files?.[0];
  if (file) return file.text();
  return $('#csv-text')?.value || '';
}

document.addEventListener('click', async (event) => {
  const viewBtn = event.target.closest('[data-view]');
  if (viewBtn) { await go(viewBtn.dataset.view); return; }

  const el = event.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;

  if (action === 'advance' || action === 'next-event') {
    await withBusy(el, async () => {
      const result = action === 'advance' ? await api.advance(Number(el.dataset.days)) : await api.nextEvent();
      const last = result.simulation.lastAdvance;
      await refreshAfterChange();
      toast(last ? `${last.message}${last.autoSent ? ` ${last.autoSent === 1 ? '1 lembrete automático' : `${last.autoSent} lembretes automáticos`}.` : ''}${last.notificationCount ? ` ${last.notificationCount === 1 ? '1 sugestão' : `${last.notificationCount} sugestões`} para revisar.` : ''}` : 'Calendário atualizado.');
    });
    renderChrome();
  } else if (action === 'reset') {
    if (!confirm('Reiniciar o semestre? A data volta para o primeiro dia e os eventos, sugestões e decisões da simulação são apagados.')) return;
    await withBusy(el, async () => {
      await api.reset();
      state.selectedStudentId = null;
      state.portalStudentId = null;
      state.editing.clear();
      state.selected.clear();
      state.chats = {};
      state.digestPreview = null;
      lastImport = null;
      await refreshAfterChange();
      toast('Semestre reiniciado.');
    });
    renderChrome();
  } else if (action === 'prepare-demo') {
    if (state.simulation.simulation.currentDate !== state.simulation.simulation.startDate && !confirm('Preparar o cenário da demonstração? A base é restaurada e o calendário avança semana a semana até 18/05/2026. Decisões feitas até agora são apagadas.')) return;
    await withBusy(el, async () => {
      await api.prepareDemo();
      state.selectedStudentId = null;
      state.portalStudentId = null;
      state.editing.clear();
      state.selected.clear();
      state.chats = {};
      state.digestPreview = null;
      lastImport = null;
      await refreshAfterChange();
      toast('Cenário da demonstração pronto: 18/05/2026, avançado semana a semana a partir da base restaurada.');
    });
    renderChrome();
  } else if (action === 'review-one') {
    state.reviewFilter = 'pending';
    await go('review');
    document.getElementById(`card-${el.dataset.id}`)?.scrollIntoView({ block: 'start' });
  } else if (action === 'review-filter') {
    state.reviewFilter = el.dataset.filter;
    await render();
  } else if (action === 'toggle-edit') {
    const id = el.dataset.id;
    if (state.editing.has(id)) state.editing.delete(id); else state.editing.add(id);
    await render();
    if (state.editing.has(id)) document.getElementById(`edit-${id}`)?.focus();
  } else if (action === 'decide') {
    await decide(el);
  } else if (action === 'open-student') {
    await go('student', { selectedStudentId: el.dataset.id });
  } else if (action === 'class-filter') {
    state.classFilter = el.dataset.filter;
    await render();
  } else if (action === 'add-absence') {
    try {
      await api.addAbsence(state.selectedStudentId, el.dataset.subject, Number(el.dataset.absences) + 1);
      toast(`Falta registrada em ${shortSubject(subjectName(el.dataset.subject))}. Indicadores recalculados.`);
      await refreshAfterChange();
    } catch (error) { toast(error.message, { error: true }); }
  } else if (action === 'generate-suggestion') {
    try {
      const [preview] = await api.preview(el.dataset.id);
      if (!preview) { toast('Nenhum sinal atual justifica uma sugestão para este aluno.'); return; }
      await api.createSuggestion(preview);
      toast('Sugestão criada e enviada para a fila de revisão.');
      await refreshAfterChange();
    } catch (error) { toast(error.message, { error: true }); }
  } else if (action === 'open-events') {
    try {
      const result = await api.sourceEvents(el.dataset.student, el.dataset.subject, el.dataset.week);
      drawerRoot.innerHTML = views.eventsDrawer(result, shortSubject(subjectName(el.dataset.subject)));
      drawerRoot.querySelector('.drawer button')?.focus();
    } catch (error) { toast(error.message, { error: true }); }
  } else if (action === 'review-order') {
    state.reviewOrder = el.dataset.order; await render();
  } else if (action === 'review-group') {
    state.reviewGroup = el.dataset.group; await render({ cached: true });
  } else if (action === 'toggle-select') {
    const id = el.dataset.id;
    if (el.checked) state.selected.add(id); else state.selected.delete(id);
    await render({ cached: true });
  } else if (action === 'select-all' || action === 'select-student') {
    document.querySelectorAll('.select-box').forEach((box) => {
      const card = box.closest('.review-card');
      if (action === 'select-student' && !card.closest('.student-group')?.querySelector(`[data-action="select-student"][data-id="${CSS.escape(el.dataset.id)}"]`)) return;
      state.selected.add(box.dataset.id);
    });
    await render({ cached: true });
  } else if (action === 'clear-selection') {
    state.selected.clear(); await render({ cached: true });
  } else if (action === 'batch') {
    await batchDecide(el.dataset.decision);
  } else if (action === 'ai-draft') {
    const id = el.dataset.id;
    const note = document.getElementById(`draft-note-${id}`);
    el.setAttribute('aria-busy', 'true');
    try {
      const draft = await api.draft(id);
      const box = document.getElementById(`edit-${id}`);
      if (box) box.value = draft.body;
      if (note) note.textContent = draft.engine === 'llm' ? `Reescrito por ${draft.model}. Revise antes de salvar.` : (draft.note || 'Redator local.');
    } catch (error) { toast(error.message, { error: true }); }
    el.removeAttribute('aria-busy');
  } else if (action === 'ai-tab') {
    state.aiTab = el.dataset.tab; await render();
  } else if (action === 'open-ai-tab') {
    state.aiTab = el.dataset.tab; await go('clusters');
  } else if (action === 'simulate-reviews') {
    try { const r = await api.simulateReviews(); toast(r.message); await refreshAfterChange(); } catch (error) { toast(error.message, { error: true }); }
  } else if (action === 'apply-auto') {
    try {
      const settings = await api.settings();
      const kinds = [...new Set([...(settings.autonomy?.autoKinds || []), el.dataset.kind])];
      await api.saveSettings({ autoKinds: kinds });
      toast('Categoria liberada para envio automático. Casos críticos continuam na revisão.');
      await render();
    } catch (error) { toast(error.message, { error: true }); }
  } else if (action === 'outbox-audience') {
    state.outboxAudience = el.dataset.audience; await render();
  } else if (action === 'digest-preview') {
    try { state.digestPreview = await api.tutorDigest(); await render(); } catch (error) { toast(error.message, { error: true }); }
  } else if (action === 'close-preview') {
    state.digestPreview = null; await render();
  } else if (action === 'open-portal') {
    await go('portal', { portalStudentId: el.dataset.id });
  } else if (action === 'chat-quick') {
    await sendChat(el.dataset.q);
  } else if (action === 'close-drawer') {
    closeDrawer();
  } else if (action === 'load-demo-csv') {
    try { $('#csv-text').value = await api.demoCsv(); const f = $('#csv-file'); if (f) f.value = ''; } catch (error) { toast(error.message, { error: true }); }
  } else if (action === 'import') {
    const csv = await readCsvInput();
    if (!csv.trim()) { toast('Escolha um arquivo CSV ou cole o conteúdo antes.', { error: true }); return; }
    const dry = el.dataset.dry === '1';
    try {
      lastImport = await api.importEvents(csv, dry);
      if (!dry) await loadCore();
    } catch (error) {
      lastImport = { error: error.message };
    }
    await render();
    if (!dry && !lastImport.error) toast(lastImport.mensagem);
  }
});

document.addEventListener('change', async (event) => {
  const el = event.target;
  if (el.id === 'outbox-kind') { state.outboxKind = el.value; await render(); }
  if (el.id === 'portal-student') { state.portalStudentId = el.value; await render(); }
  if (el.name?.startsWith('auto-')) { const label = el.parentElement.querySelector('span'); if (label) label.textContent = el.checked ? 'Automático' : 'Revisão humana'; }
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  if (form.dataset.form === 'chat') {
    const input = form.querySelector('#chat-input');
    const text = input.value;
    input.value = '';
    await sendChat(text);
  } else if (form.dataset.form === 'prefs') {
    const fd = new FormData(form);
    try {
      await api.savePreferences(state.portalStudentId, { autoMessages: fd.get('autoMessages') === 'on', channel: fd.get('channel'), horario: fd.get('horario'), fimDeSemana: fd.get('fimDeSemana') === 'on' });
      toast('Preferências salvas. Valem para os próximos lembretes.');
      await render();
    } catch (error) { toast(error.message, { error: true }); }
  } else if (form.dataset.form === 'settings') {
    const fd = new FormData(form);
    const autoKinds = [...fd.keys()].filter((k) => k.startsWith('auto-')).map((k) => k.slice(5));
    const payload = {
      autoKinds,
      reminderLeadDays: Number(fd.get('reminderLeadDays')),
      followUpDays: Number(fd.get('followUpDays')),
      riskSuggestionThreshold: Number(fd.get('riskSuggestionThreshold')),
      escalation: fd.get('escalation') === 'on',
      sendTimes: { manha: fd.get('time-manha'), tarde: fd.get('time-tarde'), noite: fd.get('time-noite') },
      quietHours: { start: fd.get('quiet-start'), end: fd.get('quiet-end') }
    };
    try { await api.saveSettings(payload); toast('Configurações salvas.'); await render(); } catch (error) { toast(error.message, { error: true }); }
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && drawerRoot.innerHTML) closeDrawer();
  const row = event.target.closest?.('tr[data-action="open-student"]');
  if (row && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); row.click(); }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'class-search') {
    state.classSearch = event.target.value;
    clearTimeout(document.searchTimer);
    document.searchTimer = setTimeout(async () => {
      const pos = event.target.selectionStart;
      await render();
      const input = $('#class-search');
      input?.focus();
      input?.setSelectionRange(pos, pos);
    }, 180);
  }
});

async function init() {
  try {
    await api.health();
    state.classes = await api.classes();
    state.classId = state.classes[0]?.id;
    if (!state.classId) throw new Error('Nenhuma turma cadastrada na base.');
    await loadCore();
    await render();
  } catch (error) {
    viewEl.innerHTML = `<div class="empty"><b>Não foi possível iniciar</b>${esc(error.message)}<br>Na pasta do projeto, rode <code>npm install</code> e depois <code>npm start</code>.</div>`;
  }
}

init();
