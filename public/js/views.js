import {
  esc, icon, empty, tag, plural, levelTag, weeklyTag, statusTag, tierTag, followTag, weekStrip, pctText,
  dayMonth, shortDate, longDate, weekRange, dateTime, addDays, shortSubject,
  ALERT, TYPE, DECISION, LEVEL, KIND, CHANNEL
} from './ui.js';

export const pageHead = (title, text, actions = '') => `<div class="page-head"><div><h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}</div>${actions}</div>`;
export const panelTitle = (title, text = '', side = '') => `<div class="panel-title"><div><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}</div>${side}</div>`;

/* ——— Relógio do semestre ——— */
export function clock(sim) {
  const s = sim.simulation;
  const start = new Date(`${s.startDate}T12:00:00Z`), end = new Date(`${s.endDate}T12:00:00Z`), now = new Date(`${s.currentDate}T12:00:00Z`);
  const progress = Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100));
  const totalWeeks = Math.ceil((end - start) / (7 * 86400000));
  const next = sim.upcoming?.[0];
  const finished = s.currentDate >= s.endDate;
  return `
    <div class="clock-date">
      <strong>${esc(longDate(s.currentDate))}</strong>
      <span>Semana ${s.week} de ${totalWeeks} · ${esc(sim.class.term)}${next ? ` · próximo marco em ${esc(shortDate(next.date))}: ${esc(next.title)}` : ''}</span>
    </div>
    <div class="clock-track" role="progressbar" aria-label="Progresso do semestre" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${progress}%"></i></div>
    <div class="clock-actions">
      <button class="btn" data-action="advance" data-days="1" ${finished ? 'disabled' : ''}>${icon('step')}Avançar 1 dia</button>
      <button class="btn btn-primary" data-action="advance" data-days="7" ${finished ? 'disabled' : ''}>${icon('step')}Avançar 1 semana</button>
      <button class="btn btn-quiet" data-action="next-event" ${finished ? 'disabled' : ''} title="Avança até a próxima avaliação, liberação de notas ou marco da história">${icon('skip')}Próximo marco</button>
      <button class="btn btn-quiet" data-action="reset" title="Volta ao primeiro dia e apaga eventos e decisões da simulação">${icon('reset')}<span class="visually-hidden">Reiniciar semestre</span></button>
    </div>`;
}

/* ——— Navegação ——— */
export function nav(current, pendingCount) {
  const item = (view, label, ic, count = '') => `<button class="nav-item" data-view="${view}" ${current === view ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span><span class="nav-count">${count}</span></button>`;
  return `
    ${item('overview', 'Início', 'home')}
    ${item('review', 'Revisão', 'review', pendingCount || '')}
    ${item('outbox', 'Envios', 'send')}
    <div class="nav-group-label">Acompanhamento</div>
    ${item('class', 'Turma', 'users')}
    ${item('student', 'Aluno', 'user')}
    ${item('portal', 'Portal do aluno', 'portal')}
    <div class="nav-group-label">Dados e IA</div>
    ${item('clusters', 'Perfis e IA', 'clusters')}
    ${item('impact', 'Impacto', 'chart')}
    ${item('collection', 'Coleta do AVA', 'data')}
    ${item('semester', 'Semestre', 'calendar')}
    <div class="nav-group-label">Sistema</div>
    ${item('settings', 'Proatividade', 'settings')}
    ${item('about', 'Sobre o MVP', 'info')}`;
}

/* ——— Início ——— */
export function overview({ sim, dashboard, ava, pending, risk, digest, impact }) {
  const counts = dashboard.counts;
  const lastWeek = ava.weeks.filter((w) => !w.parcial).at(-1);
  const queue = pending.slice(0, 6);
  const last = sim.simulation.lastAdvance;
  const studentName = (id) => dashboard.students.find((p) => p.student.id === id)?.student.name || id;
  const high = Object.entries(risk?.predictions || {}).filter(([, p]) => p.level === 'alto').sort((a, b) => b[1].prob - a[1].prob);
  const eff = impact?.effectiveness;
  const critical = pending.filter((n) => ['critico', 'coordenacao'].includes(n.tier)).length;
  const lastParts = last ? [
    last.autoSent ? `${plural(last.autoSent, 'lembrete automático enviado', 'lembretes automáticos enviados')} (simulado)` : '',
    last.notificationCount ? `${plural(last.notificationCount, 'sugestão nova', 'sugestões novas')} na fila` : '',
    last.escalations ? `${last.escalations === 1 ? '1 caso subiu' : `${last.escalations} casos subiram`} na escada por falta de reação` : ''
  ].filter(Boolean) : [];
  return `
    ${pageHead('Início', 'O sistema cuida sozinho do que é informativo; aqui aparece o que precisa de uma pessoa.')}
    <div class="facts">
      <div class="fact is-review"><b>${pending.length}</b><span>aguardando revisão</span><small>${critical ? `${critical === 1 ? '1 caso crítico' : `${critical} casos críticos`} primeiro` : 'ordenadas por prioridade'}</small></div>
      <div class="fact is-ok"><b>${impact?.queue?.autoSent ?? 0}</b><span>lembretes automáticos</span><small>informativos e incentivos (simulados)</small></div>
      <div class="fact"><b>${eff?.rate == null ? '—' : pctText(eff.rate)}</b><span>contatos com reação</span><small>${eff?.closed ? `${eff.reacted} de ${eff.closed} em até 7 dias` : 'aparece após o 1º acompanhamento'}</small></div>
      <div class="fact is-risk"><b>${risk?.ready ? high.length : '—'}</b><span>risco alto (IA)</span><small>${risk?.ready ? 'queda prevista em 2 semanas' : 'modelo aguardando histórico'}</small></div>
    </div>
    ${last ? `<div class="notice">${icon('step')}<div><b>${esc(dayMonth(last.from))} → ${esc(dayMonth(last.to))}.</b> ${esc(last.message)}${lastParts.length ? ` ${esc(lastParts.join('; '))}.` : ''}</div></div>` : ''}
    <div class="grid-main">
      <section class="panel">
        ${panelTitle('Para revisar primeiro', 'Ordem por prioridade: nível, risco previsto, escalonamento e tempo na fila.', pending.length ? `<button class="btn btn-sm" data-view="review">Abrir fila completa</button>` : '')}
        ${queue.length ? `<div class="queue">${queue.map((n) => `
          <div class="queue-row">
            <div><strong>${esc(studentName(n.studentId))}</strong><p>${esc(shortSubject(n.mainReason || n.subject))}</p></div>
            <div class="chips">${tierTag(n.tier)}${n.acceptance != null ? `<span class="chip" title="Chance de a tutoria aceitar, estimada pela IA">aceite ${pctText(n.acceptance)}</span>` : ''}<button class="btn btn-sm" data-action="review-one" data-id="${esc(n.id)}">Revisar</button></div>
          </div>`).join('')}</div>`
          : empty('Nenhuma sugestão aguardando você', sim.simulation.currentDate === sim.simulation.startDate ? 'O semestre acabou de começar. Avance o calendário para o sistema acumular atividade no AVA, ou abra direto o cenário da demonstração.' : 'Os lembretes automáticos seguem saindo; nada precisa da sua decisão agora.', sim.simulation.currentDate === sim.simulation.startDate ? '<br><button class="btn btn-primary" data-action="prepare-demo">Abrir cenário da demonstração (18/05)</button> <button class="btn" data-action="advance" data-days="21">Avançar 3 semanas</button>' : '')}
      </section>
      <section class="panel">
        ${panelTitle('Resumo semanal da tutoria', digest ? `Enviado em ${dayMonth(digest.date)} para ${digest.to} (simulado)` : 'Gerado toda segunda-feira.', '<button class="btn btn-sm btn-quiet" data-view="outbox">Ver envios</button>')}
        ${digest ? `<p class="digest-title">${esc(digest.subject)}</p><pre class="message digest">${esc(digest.body)}</pre>` : empty('Ainda sem resumo', 'O primeiro resumo sai na primeira segunda-feira após o início do semestre.')}
      </section>
    </div>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Coleta da última semana completa', lastWeek ? `Semana de ${weekRange(lastWeek.semana, addDays(lastWeek.semana, 6))}` : 'Ainda não há semana completa.')}
        ${lastWeek ? collectionSummary(lastWeek, sim.subjects) : empty('Sem semana completa', 'A primeira análise acontece depois de duas semanas completas.')}
        <div style="margin-top:16px">${panelTitle('Distribuição da turma', 'Nível de atenção geral')}
        ${stackbar([['low', counts.low], ['mid', counts.mid], ['high', counts.high]], { low: LEVEL.low, mid: LEVEL.mid, high: LEVEL.high })}</div>
      </section>
      <section class="panel">
        ${panelTitle('Risco previsto pela IA', risk?.ready ? 'Chance de queda de atividade no AVA nas próximas 2 semanas.' : 'Regressão logística treinada com a própria turma.', '<button class="btn btn-sm btn-quiet" data-action="open-ai-tab" data-tab="risk">Detalhes do modelo</button>')}
        ${risk?.ready ? (high.length ? `<div class="queue">${high.slice(0, 5).map(([id, p]) => `<div class="queue-row"><div><button class="link-btn" data-action="open-student" data-id="${esc(id)}">${esc(studentName(id))}</button><p>Maior risco em ${esc(shortSubject(sim.subjects.find((s) => s.id === p.subjectId)?.name || p.subjectId))}</p></div><div class="chips">${tag('critical', pctText(p.prob))}</div></div>`).join('')}</div>` : '<p class="muted">Nenhum aluno com risco alto nesta semana.</p>') : `<p class="muted small">${esc(risk?.reason || 'Avance o semestre para treinar o modelo.')}</p>`}
      </section>
    </div>
    <section class="panel">
      ${panelTitle('O que aconteceu', 'Linha do tempo do semestre simulado.')}
      ${timeline(sim.recentActivity.filter((i) => i.kind !== 'time').slice(0, 10))}
    </section>`;
}

function collectionSummary(week, subjects) {
  const c = week.coleta;
  const noLogs = week.disciplinas.filter((d) => d.semLogs);
  const parts = [];
  parts.push(c.status === 'completa'
    ? `<p>${tag('completa', 'Coleta completa')} 7 de 7 dias exportados.</p>`
    : `<p>${tag('incompleta', 'Coleta incompleta')} ${c.collectedDays} de ${c.expectedDays} dias exportados. Sugestões dessa semana ficam como "dados incompletos".</p>`);
  if (noLogs.length) {
    const names = noLogs.map((d) => shortSubject(subjects.find((s) => s.id === d.subjectId)?.name || d.subjectId)).join(', ');
    parts.push(`<p>${tag('incompleto', 'Turma sem eventos')} ${esc(names)}: nenhum aluno registrou atividade. Isso indica falha de coleta, não inatividade.</p>`);
  }
  return parts.join('');
}

function stackbar(entries, labels) {
  const total = Math.max(1, entries.reduce((s, [, v]) => s + v, 0));
  return `<div class="stackbar" role="img" aria-label="${esc(entries.map(([k, v]) => `${labels[k]}: ${v}`).join(', '))}">${entries.map(([k, v]) => `<i class="${k}" style="width:${(v / total) * 100}%"></i>`).join('')}</div>
    <div class="chips">${entries.map(([k, v]) => tag(k, `${labels[k]}: ${v}`)).join('')}</div>`;
}

function timeline(items) {
  if (!items.length) return empty('Nada aconteceu ainda', 'Avance o calendário para ver avaliações, faltas, sinais no AVA e sugestões.');
  return `<ol class="timeline">${items.map((i) => `<li class="${esc(i.tone || '')}"><time>${esc(dayMonth(i.date))}</time><div><b>${esc(i.title)}</b><p>${esc(i.detail)}</p></div></li>`).join('')}</ol>`;
}

/* ——— Revisão ——— */
export function review({ items, filter, order, group, selected, reviewer, studentName, subjectName, editing, counts, today }) {
  const seg = (action, key, value, label, current) => `<button data-action="${action}" data-${key}="${value}" aria-pressed="${current === value}">${label}</button>`;
  const selectable = items.filter((n) => n.status === 'pending_review' && !['critico', 'coordenacao'].includes(n.tier));
  const LIMIT = 60; // "Todas" e "Substituídas" passam de 400 itens no fim do semestre
  const shown = items.slice(0, LIMIT);
  const cards = (list) => list.map((n) => reviewCard(n, { reviewer, studentName, subjectName, editing: editing.has(n.id), selected: selected.has(n.id), today })).join('');
  const more = items.length > LIMIT ? `<p class="small muted" style="margin-top:12px">Mostrando ${LIMIT} de ${items.length}, ${order === 'priority' ? 'por prioridade' : 'mais recentes primeiro'}. Use os filtros ou abra o aluno para ver o histórico completo.</p>` : '';
  let body;
  if (!items.length) {
    body = empty(filter === 'pending' ? 'Fila vazia' : 'Nada por aqui', filter === 'pending' ? 'Não há sugestões aguardando revisão. Lembretes informativos continuam saindo automaticamente.' : 'Itens aparecem aqui conforme o semestre avança.');
  } else if (group === 'student') {
    const byStudent = new Map();
    shown.forEach((n) => { if (!byStudent.has(n.studentId)) byStudent.set(n.studentId, []); byStudent.get(n.studentId).push(n); });
    body = [...byStudent.entries()].map(([id, list]) => `<section class="student-group"><header><h2><button class="link-btn" data-action="open-student" data-id="${esc(id)}">${esc(studentName(id))}</button></h2><span class="muted">${list.length} item(ns)</span>${list.some((n) => n.status === 'pending_review' && !['critico', 'coordenacao'].includes(n.tier)) ? `<button class="btn btn-sm btn-quiet" data-action="select-student" data-id="${esc(id)}">Selecionar deste aluno</button>` : ''}</header><div class="review-list">${cards(list)}</div></section>`).join('');
  } else {
    body = `<div class="review-list">${cards(shown)}</div>`;
  }
  body += more;
  return `
    ${pageHead('Revisão de sugestões', 'Só chega aqui o que envolve julgamento: atenção (revisão rápida), crítico (contato humano) e coordenação. Lembretes informativos saem sozinhos.')}
    <div class="notice">${icon('shield')}<div>Aceitar uma sugestão de <b>atenção</b> agenda o envio no canal e horário do aluno (simulado, nenhum e-mail real sai). Aceitar um caso <b>crítico</b> registra o contato humano feito por você. Todo contato é acompanhado: sem reação no AVA, o caso sobe um degrau.</div></div>
    <div class="toolbar">
      <div class="segmented" role="group" aria-label="Filtrar">${seg('review-filter', 'filter', 'pending', `Aguardando (${counts.pending})`, filter)}${seg('review-filter', 'filter', 'decided', `Decididas (${counts.decided})`, filter)}${seg('review-filter', 'filter', 'superseded', `Substituídas (${counts.superseded})`, filter)}${seg('review-filter', 'filter', 'all', `Todas (${counts.all})`, filter)}</div>
      <div class="segmented" role="group" aria-label="Ordenar">${seg('review-order', 'order', 'priority', 'Prioridade', order)}${seg('review-order', 'order', 'recent', 'Mais recentes', order)}</div>
      <div class="segmented" role="group" aria-label="Agrupar">${seg('review-group', 'group', 'list', 'Lista', group)}${seg('review-group', 'group', 'student', 'Por aluno', group)}</div>
      ${selectable.length ? `<button class="btn btn-sm btn-quiet" data-action="select-all">Selecionar não críticas (${selectable.length})</button>` : ''}
    </div>
    ${selected.size ? `<div class="batch-bar" role="region" aria-label="Decisão em lote">
      <b>${plural(selected.size, 'selecionada', 'selecionadas')}</b>
      <input class="input" id="batch-reviewer" placeholder="Responsável" value="${esc(reviewer)}" maxlength="80" aria-label="Responsável">
      <input class="input" id="batch-note" placeholder="Motivo (obrigatório para descartar)" maxlength="500" aria-label="Observação">
      <button class="btn btn-primary btn-sm" data-action="batch" data-decision="aceitar">Aceitar selecionadas</button>
      <button class="btn btn-danger btn-sm" data-action="batch" data-decision="descartar">Descartar</button>
      <button class="btn btn-quiet btn-sm" data-action="clear-selection">Limpar</button>
    </div>` : ''}
    ${body}`;
}

function reviewCard(n, { reviewer, studentName, subjectName, editing, selected, today }) {
  const ev = n.evidence || {};
  const periodo = ev.periodo;
  const reasons = ev.motivos?.length ? ev.motivos : [{ type: n.type, level: n.level, summary: n.summary || n.subject }];
  const decided = Boolean(n.review);
  const pending = n.status === 'pending_review';
  const critical = ['critico', 'coordenacao'].includes(n.tier);
  const flagged = (ev.disciplinas || []).filter((d) => d.estado === 'revisar');
  const incompleteReasons = [...new Set((ev.disciplinas || []).filter((d) => d.estado === 'incompleto').flatMap((d) => d.dadosIncompletos || []))];
  const incompleteCount = (ev.disciplinas || []).filter((d) => d.estado === 'incompleto').length;
  const cell = (w) => (w ? `${w.eventos} ev. · ${w.diasAtivos} d` : '<span class="unknown-cell">ausente</span>');
  const table = flagged.length ? `
    <h4 style="margin-top:14px">Indicadores semanais que geraram o sinal</h4>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Disciplina</th><th class="num">${periodo ? esc(weekRange(periodo.anterior.inicio, periodo.anterior.fim)) : 'Anterior'}</th><th class="num">${periodo ? esc(weekRange(periodo.atual.inicio, periodo.atual.fim)) : 'Atual'}</th><th class="num">Pendências</th><th>Motivo</th></tr></thead>
      <tbody>${flagged.map((d) => `<tr>
        <td>${esc(shortSubject(d.subjectName || subjectName(d.subjectId)))}</td>
        <td class="num">${cell(d.anterior)}</td><td class="num">${cell(d.atual)}</td>
        <td class="num">${d.pendencias == null ? '<span class="unknown-cell">?</span>' : d.pendencias}</td>
        <td>${esc(d.motivos.join(' e '))}</td>
      </tr>`).join('')}</tbody></table></div>` : '';
  const incompleteNote = incompleteCount ? `<div class="notice unknown" style="margin:12px 0 0">${icon('info')}<div><b>Dados incompletos em ${plural(incompleteCount, 'disciplina', 'disciplinas')}</b>, sem sinal automático do AVA: ${esc(incompleteReasons.slice(0, 2).join('; '))}.</div></div>` : '';
  const ai = n.ai || {};
  const shownBody = decided && n.finalBody ? n.finalBody : n.body;
  return `
  <article class="review-card ${selected ? 'is-selected' : ''}" data-tier="${esc(n.tier || '')}" data-level="${esc(n.level)}" id="card-${esc(n.id)}">
    <div class="review-head">
      <div class="review-who">
        ${pending && !critical ? `<input type="checkbox" class="select-box" data-action="toggle-select" data-id="${esc(n.id)}" ${selected ? 'checked' : ''} aria-label="Selecionar para decisão em lote">` : ''}
        <div>
          <h3><button class="link-btn" data-action="open-student" data-id="${esc(n.studentId)}">${esc(studentName(n.studentId))}</button></h3>
          <p>${esc(n.subject)}</p>
          ${n.mainReason && n.mainReason !== n.subject ? `<p class="main-reason">${esc(shortSubject(n.mainReason))}</p>` : ''}
        </div>
      </div>
      <div class="chips">${tierTag(n.tier)}${statusTag(n.status)}</div>
    </div>
    <div class="ai-strip">
      <span>${icon('sparkle')}<b>${esc(KIND[n.kind] || n.kind || '—')}</b></span>
      ${n.priority != null ? `<span title="Nível + risco previsto + escalonamento + tempo na fila">Prioridade <b>${n.priority}</b></span>` : ''}
      ${n.acceptance != null ? `<span title="Estimada por regressão logística treinada com as decisões da tutoria">Chance de aceite <b>${pctText(n.acceptance)}</b></span>` : ''}
      ${n.risk ? `<span title="Chance de queda de atividade nas próximas 2 semanas">Risco previsto <b>${pctText(n.risk.prob)}</b></span>` : ''}
      ${ai.profile ? `<span title="Perfil usado para escolher a abordagem e a oferta de apoio">Perfil <b>${esc(ai.profile)}</b>${ai.profileSource === 'kmeans' ? ' (K-Means)' : ''}</span>` : ''}
      ${n.escalatedFrom ? `<span class="esc">Escalonado de ${plural(n.escalatedFrom.length, 'contato', 'contatos')} sem reação</span>` : ''}
    </div>
    <div class="review-body">
      <div>
        <h4>Por que foi sugerida</h4>
        <ul class="reasons">${reasons.map((r) => `<li>${tag('plain', TYPE[r.type] || r.type)}<span>${esc(shortSubject(r.summary))}${r.herdado ? ` <span class="muted small">(sugestão anterior, ${esc(dayMonth(r.desde))})</span>` : ''}</span></li>`).join('')}</ul>
        <p class="scope-note"><b>O que estes dados permitem concluir:</b> houve mudança na atividade registrada no AVA${periodo ? ` entre ${esc(weekRange(periodo.anterior.inicio, periodo.anterior.fim))} e ${esc(weekRange(periodo.atual.inicio, periodo.atual.fim))}` : ''}, nas disciplinas com coleta completa. Não mostram a causa nem indicam que o aluno vai evadir: por isso quem decide o contato é uma pessoa.</p>
        ${periodo ? `<h4 style="margin-top:14px">Período e qualidade da coleta</h4>
          <div class="chips"><span class="chip">Comparação: ${esc(weekRange(periodo.anterior.inicio, periodo.anterior.fim))} → ${esc(weekRange(periodo.atual.inicio, periodo.atual.fim))}</span>
          ${tag(ev.coleta?.anterior === 'completa' ? 'completa' : 'incompleta', `Semana anterior: coleta ${ev.coleta?.anterior}`)}
          ${tag(ev.coleta?.atual === 'completa' ? 'completa' : 'incompleta', `Semana atual: coleta ${ev.coleta?.atual}`)}</div>` : ''}
        ${table}${incompleteNote}
        ${n.status === 'superseded' ? `<p class="small muted" style="margin-top:12px">${n.expired ? `Expirou em ${esc(dayMonth(n.expired.on))}: o prazo lembrado já passou, nada foi enviado.` : 'Substituída por uma sugestão mais recente do mesmo aluno, que herdou os motivos recentes.'}</p>` : ''}
      </div>
      <div>
        <h4>${critical ? 'Roteiro para o contato humano' : decided && n.finalBody ? 'Mensagem aprovada' : 'Mensagem sugerida'}</h4>
        <p class="message">${esc(shownBody)}</p>
        <p class="small muted" style="margin:8px 0 0">Gerada em ${esc(dayMonth(n.simulatedDate))} (data simulada) · ${critical ? 'contato pela tutoria' : `canal do aluno: ${esc(CHANNEL[n.channel] || n.channel || 'definido ao aprovar')}`}${n.delivery ? ` · envio ${esc(dayMonth(n.delivery.date))} às ${esc(n.delivery.time)}` : ''}</p>
        ${n.followUp ? `<div class="chips" style="margin-top:8px">${followTag(n.followUp, today)}</div>` : ''}
      </div>
    </div>
    ${decided ? decisionBlock(n) : pending ? `
    <div class="review-editor" ${editing ? '' : 'hidden'}>
      <div class="field"><label for="edit-${esc(n.id)}">Texto ajustado</label><textarea class="textarea" id="edit-${esc(n.id)}">${esc(n.body)}</textarea></div>
      <div class="chips"><button class="btn btn-sm" data-action="ai-draft" data-id="${esc(n.id)}">${icon('sparkle')}Reescrever com IA</button><span class="small muted" id="draft-note-${esc(n.id)}"></span></div>
    </div>
    <p class="decision-hint">${critical
      ? '<b>Registrar contato humano</b>: registra que a tutoria falou com o aluno; nada é enviado pelo sistema e, em 7 dias, o acompanhamento verifica se houve atividade no AVA. <b>Descartar</b>: nada acontece; o motivo fica registrado.'
      : '<b>Aceitar</b>: a mensagem sugerida é agendada no canal e horário do aluno (envio simulado) e abre acompanhamento de 7 dias. <b>Ajustar</b>: o seu texto substitui o sugerido e é o que fica registrado e enviado. <b>Descartar</b>: nada é enviado; o motivo fica registrado e ensina o modelo de aceite.'}</p>
    <div class="review-actions">
      <div class="field"><label for="reviewer-${esc(n.id)}">Responsável</label><input class="input" id="reviewer-${esc(n.id)}" data-reviewer value="${esc(reviewer)}" placeholder="Seu nome" autocomplete="name" maxlength="80"></div>
      <div class="field"><label for="note-${esc(n.id)}">Observação <span class="muted">(obrigatória para descartar)</span></label><input class="input" id="note-${esc(n.id)}" placeholder="${critical ? 'Ex.: liguei e combinamos conversa na quinta' : 'Ex.: aluno já procurou a tutoria'}" maxlength="500"></div>
      <div class="btn-row">
        ${editing
          ? `<button class="btn btn-primary" data-action="decide" data-decision="ajustar" data-id="${esc(n.id)}">Salvar ajuste</button><button class="btn btn-quiet" data-action="toggle-edit" data-id="${esc(n.id)}">Cancelar ajuste</button>`
          : `<button class="btn btn-primary" data-action="decide" data-decision="aceitar" data-id="${esc(n.id)}">${critical ? 'Registrar contato humano' : 'Aceitar e agendar envio'}</button><button class="btn" data-action="toggle-edit" data-id="${esc(n.id)}">Ajustar texto</button>`}
        <button class="btn btn-danger" data-action="decide" data-decision="descartar" data-id="${esc(n.id)}">Descartar</button>
      </div>
    </div>` : ''}
  </article>`;
}

function decisionBlock(n) {
  const r = n.review;
  return `<div class="decision">
    <div>${statusTag(n.status)} <strong>${esc(DECISION[r.decision])} por ${esc(r.reviewer)}</strong> <span class="muted">em ${esc(dateTime(r.decidedAt))} · data simulada ${esc(dayMonth(r.simulatedDate))}</span></div>
    ${r.note ? `<div>Observação: ${esc(r.note)}</div>` : ''}
    ${r.decision !== 'descartar' ? `<div class="muted small">${n.humanContact ? 'Contato humano registrado; o acompanhamento verifica a reação do aluno.' : n.delivery ? `Envio simulado por ${esc(CHANNEL[n.delivery.channel] || n.delivery.channel)} em ${esc(dayMonth(n.delivery.date))} às ${esc(n.delivery.time)}.` : 'Aprovada para contato.'}</div>` : ''}
    ${n.followUp ? `<div>${followTag(n.followUp)}</div>` : ''}
  </div>`;
}

/* ——— Turma ——— */
export function classView({ dashboard, ava, filter, search, risk }) {
  const weeklyById = Object.fromEntries(ava.students.map((s) => [s.studentId, s]));
  const all = dashboard.students.slice().sort((a, b) => b.overallScore - a.overallScore);
  const term = search.trim().toLowerCase();
  const rows = all.filter((p) => {
    const w = weeklyById[p.student.id];
    if (term && !`${p.student.name} ${p.student.registration}`.toLowerCase().includes(term)) return false;
    if (filter === 'high') return p.overallLevel === 'high';
    if (filter === 'revisar') return w?.estado === 'revisar';
    if (filter === 'incompleto') return w?.estado === 'incompleto';
    return true;
  });
  const seg = (value, label, n) => `<button data-action="class-filter" data-filter="${value}" aria-pressed="${filter === value}">${label} (${n})</button>`;
  const subjectRows = dashboard.subjectStats.map((s) => {
    const g = Number(s.avgGrade);
    return `<div class="bar-row"><span>${esc(shortSubject(s.subject.name))}</span><div class="bar-track" title="Referência 7,0"><i class="${g < 7 ? 'below' : ''}" style="width:${Number.isFinite(g) ? g * 10 : 0}%"></i><em></em></div><b>${Number.isFinite(g) ? g.toFixed(1) : '—'}</b></div>`;
  }).join('');
  return `
    ${pageHead('Turma', `${dashboard.class.name}. Clique em um aluno para ver a atividade semanal, as disciplinas e as decisões registradas.`)}
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Sinal semanal no AVA', `Comparação ${dayMonth(ava.periodo.anterior)} → ${dayMonth(ava.periodo.atual)}`)}
        ${stackbar([['sem_sinal', ava.counts.sem_sinal], ['revisar', ava.counts.revisar], ['incompleto', ava.counts.incompleto]], { sem_sinal: 'Sem sinal', revisar: 'Revisar apoio', incompleto: 'Dados incompletos' })}
      </section>
      <section class="panel">
        ${panelTitle('Média da RA atual por disciplina', 'A linha vertical marca a referência 7,0.')}
        <div class="bars">${subjectRows}</div>
      </section>
    </div>
    <section class="panel">
        <div class="toolbar">
          <label class="visually-hidden" for="class-search">Buscar aluno</label>
          <input class="input" id="class-search" type="search" placeholder="Buscar por nome ou matrícula" value="${esc(search)}">
          <div class="segmented" role="group" aria-label="Filtrar alunos">
            ${seg('all', 'Todos', all.length)}${seg('high', 'Atenção alta', dashboard.counts.high)}${seg('revisar', 'Sinal no AVA', ava.counts.revisar)}${seg('incompleto', 'Dados incompletos', ava.counts.incompleto)}
          </div>
        </div>
        ${rows.length ? `<div class="table-wrap"><table class="table students-table">
          <thead><tr><th>Aluno</th><th>Atenção geral</th><th>AVA, semana de ${esc(dayMonth(ava.periodo.atual))}</th><th title="Chance de queda de atividade no AVA nas próximas 2 semanas (regressão logística)">Risco em 2 semanas (IA)</th><th>Principal motivo</th></tr></thead>
          <tbody>${rows.map((p) => {
            const w = weeklyById[p.student.id];
            return `<tr data-action="open-student" data-id="${esc(p.student.id)}" tabindex="0">
              <td><span class="student-name">${esc(p.student.name)}</span><span class="student-sub">${esc(p.student.registration)} · ${esc(p.student.pseudoId)}</span></td>
              <td><span class="score">${levelTag(p.overallLevel)}<span class="score-bar" aria-hidden="true"><i class="${p.overallLevel}" style="width:${p.overallScore}%"></i></span>${p.overallScore}</span></td>
              <td>${w ? weeklyTag(w.estado) : '—'}${w?.estado === 'revisar' ? `<span class="student-sub">${esc(weeklySummary(w.revisar))}</span>` : w?.estado === 'incompleto' ? `<span class="student-sub">${esc(w.incompletos[0] || '')}</span>` : ''}</td>
              <td>${riskCell(risk?.predictions?.[p.student.id], risk)}</td>
              <td class="small">${esc(shortSubject(p.mainReasons[0] || 'Sem fator predominante'))}</td>
            </tr>`;
          }).join('')}</tbody></table></div>` : empty('Nenhum aluno com esse filtro', 'Troque o filtro ou limpe a busca.')}
    </section>`;
}

function riskCell(p, risk) {
  if (!risk?.ready) return '<span class="muted small">—</span>';
  if (!p) return '<span class="muted small" title="Sem disciplina com atividade suficiente para prever">sem base</span>';
  return `<span class="risk-pill ${p.level}" title="${esc(`Maior risco em ${p.subjectId}`)}">${pctText(p.prob)}</span>`;
}

function weeklySummary(list) {
  const drop = list.filter((r) => r.motivos.includes('queda de atividade')).length;
  const pending = list.filter((r) => r.motivos.includes('atividade pendente')).length;
  const parts = [];
  if (drop) parts.push(`queda em ${drop} disciplina${drop > 1 ? 's' : ''}`);
  if (pending) parts.push(`pendência em ${pending} disciplina${pending > 1 ? 's' : ''}`);
  return parts.join(', ').replace(/^./, (c) => c.toUpperCase());
}

/* ——— Aluno ——— */
export function studentView({ profile, weekly, suggestions, sim, risk, strategy }) {
  const s = profile.student;
  const periodo = weekly.periodo;
  return `
    <button class="btn btn-quiet btn-sm back" data-view="class">← Voltar para a turma</button>
    <div class="profile-head">
      <div>
        <h1>${esc(s.name)}</h1>
        <p>${esc(s.registration)} · pseudônimo nos eventos do AVA: <code>${esc(s.pseudoId)}</code>${s.avaHistoryFrom ? ` · histórico do AVA a partir de ${esc(shortDate(s.avaHistoryFrom))}` : ''}</p>
        <div class="chips" style="margin-top:10px">${(profile.mainReasons.length ? profile.mainReasons : ["Sem fator predominante"]).map((r) => `<span class="chip">${esc(shortSubject(r))}</span>`).join('')}</div>
      </div>
      <div class="profile-score">${levelTag(profile.overallLevel)}<b style="margin-top:8px">${profile.overallScore}</b><span>score de atenção (0–100)</span><br><button class="btn btn-sm" style="margin-top:10px" data-action="generate-suggestion" data-id="${esc(s.id)}">Gerar sugestão agora</button> <button class="btn btn-sm btn-quiet" style="margin-top:10px" data-action="open-portal" data-id="${esc(s.id)}">Ver como o aluno vê</button></div>
    </div>

    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Previsão da IA', 'Chance de queda de atividade no AVA nas próximas 2 semanas, por disciplina.')}
        ${risk ? `<div class="risk-head"><span class="risk-pill big ${risk.level}">${pctText(risk.prob)}</span><span>${esc({ alto: 'Risco alto', moderado: 'Risco moderado', baixo: 'Risco baixo' }[risk.level])} · semana-base ${esc(dayMonth(risk.week))}</span></div>
          <div class="hbars compact">${risk.subjects.map((x) => `<div class="hbar"><span>${esc(shortSubject(sim.subjects.find((sub) => sub.id === x.subjectId)?.name || x.subjectId))}</span><div class="hbar-track"><i style="width:${(x.prob * 100).toFixed(0)}%;background:${x.prob >= 0.5 ? '#b0392f' : x.prob >= 0.25 ? '#c4862d' : '#1f6b5a'}"></i></div><b>${pctText(x.prob)}</b></div>`).join('')}</div>`
          : '<p class="muted small">Sem previsão: o modelo ainda não tem histórico suficiente ou a atividade do aluno já está muito baixa (as regras cuidam desse caso).</p>'}
      </section>
      <section class="panel">
        ${panelTitle('Estratégia de apoio', strategy ? `Perfil: ${strategy.profile}` : '')}
        ${strategy ? `<ul class="state-list"><li><b>Abordagem</b><span>${esc(strategy.abordagem)}</span></li><li><b>Lembretes</b><span>${esc(strategy.lembrete)}</span></li><li><b>Ação</b><span>${esc(strategy.acao)}</span></li><li><b>Preferências</b><span>${esc(CHANNEL[s.preferences?.channel] || '—')}, ${esc({ manha: 'manhã', tarde: 'tarde', noite: 'noite' }[s.preferences?.horario] || '—')}${s.preferences?.fimDeSemana ? ', aceita fim de semana' : ', sem fim de semana'}${s.preferences?.autoMessages === false ? ' · <b>recusou mensagens automáticas</b>' : ''}</span></li></ul>` : '<p class="muted small">Abra "Perfis e IA" para calcular o perfil.</p>'}
      </section>
    </div>

    <section class="panel">
      ${panelTitle('Atividade semanal no AVA', 'Eventos únicos por disciplina e semana (segunda a domingo). Clique numa semana para ver os eventos de origem.', weeklyTag(weekly.estado))}
      ${weekStrip(weekly.history, { periodo, studentId: s.id })}
    </section>

    <section class="panel">
      ${panelTitle('Sinal da semana', periodo ? `Semana de ${weekRange(periodo.atual.inicio, periodo.atual.fim)} comparada com ${weekRange(periodo.anterior.inicio, periodo.anterior.fim)}. Pendências contam prazos vencidos sem entrega.` : '')}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Disciplina</th><th class="num">Semana anterior</th><th class="num">Semana atual</th><th>Pendências por prazo</th><th>Leitura</th></tr></thead>
        <tbody>${weekly.subjects.map((d) => `<tr>
          <td>${esc(shortSubject(d.subjectName))}</td>
          <td class="num">${d.anterior ? `${d.anterior.eventos} eventos<br><span class="small muted">${plural(d.anterior.diasAtivos, 'dia ativo', 'dias ativos')}</span>` : '<span class="unknown-cell">ausente</span>'}</td>
          <td class="num">${d.atual ? `${d.atual.eventos} eventos<br><span class="small muted">${plural(d.atual.diasAtivos, 'dia ativo', 'dias ativos')}</span>` : '<span class="unknown-cell">ausente</span>'}</td>
          <td>${d.pendencias == null ? '<span class="unknown-cell">desconhecidas</span>' : d.pendencias.count ? d.pendencias.items.map((p) => `<div class="small">${esc(p.title)}, prazo ${esc(dayMonth(p.dueDate))}</div>`).join('') : '<span class="small muted">nenhuma</span>'}</td>
          <td>${weeklyTag(d.resultado.estado)}<div class="small" style="margin-top:4px">${d.resultado.estado === 'incompleto' ? esc(d.dadosIncompletos.join('; ')) : esc(d.resultado.motivos.join(' e ') || 'Atividade estável e sem pendências')}</div></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </section>

    <section class="panel">
      ${panelTitle('Disciplinas', 'Frequência acumulada, tempo sem acesso e resultados de RA.')}
      <div class="subject-list">${profile.subjects.map((item) => subjectLine(item)).join('')}</div>
    </section>

    <section class="panel">
      ${panelTitle('Contatos e decisões', 'Lembretes automáticos, sugestões revisadas e o acompanhamento de cada contato (escada: lembrete → tutoria → contato humano → coordenação).')}
      ${suggestions.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Data</th><th>Nível</th><th>Contato</th><th>Situação</th><th>Acompanhamento</th></tr></thead>
        <tbody>${suggestions.map((n) => `<tr><td>${esc(dayMonth(n.simulatedDate))}</td><td>${tierTag(n.tier)}</td><td>${esc(n.subject)}${n.delivery ? `<div class="small muted">${esc(CHANNEL[n.delivery.channel] || n.delivery.channel)}, ${esc(dayMonth(n.delivery.date))} ${esc(n.delivery.time)}</div>` : ''}</td><td>${statusTag(n.status)}${n.review ? `<div class="small muted">${esc(n.review.reviewer)}${n.review.note ? `: ${esc(n.review.note)}` : ''}</div>` : ''}</td><td>${n.status === 'pending_review' ? `<button class="btn btn-sm" data-action="review-one" data-id="${esc(n.id)}">Revisar</button>` : followTag(n.followUp, sim.simulation.currentDate) || '<span class="muted small">—</span>'}</td></tr>`).join('')}</tbody>
      </table></div>` : empty('Nenhum contato com este aluno', sim.simulation.currentDate === sim.simulation.startDate ? 'Avance o calendário para gerar dados.' : 'Ainda não surgiram sinais nem prazos que justifiquem contato.')}
    </section>`;
}

function subjectLine(item) {
  const a = item.attendance, ava = item.ava, current = item.assessments[0];
  const remaining = a.remainingAbsences > 1 ? `${a.remainingAbsences} faltas restantes` : a.remainingAbsences === 1 ? '1 falta restante' : 'sem margem';
  const done = Object.fromEntries(item.assessments.map((x) => [x.name, x]));
  return `<div class="subject-line">
    <div><h3>${esc(shortSubject(item.subject.name))}</h3><p>${esc(item.mainReason)}</p>
      <div class="ra-row">${(item.subject.ras || []).map((ra) => { const r = done[ra.id]; return r ? `<span class="ra ${r.grade < 7 ? 'below' : ''}" title="${esc(r.weakest ? `Componente mais fraco: ${r.weakest.type} (${r.weakest.grade.toFixed(1)})` : '')}">${esc(ra.id)} ${r.grade.toFixed(1)}</span>` : `<span class="ra future">${esc(ra.id)} em ${esc(dayMonth(ra.date))}</span>`; }).join('')}</div>
    </div>
    <div class="kv"><b>${a.currentAttendance}%</b><span>frequência · ${esc(remaining)}</span></div>
    <div class="kv"><b>${ava.inactiveDays == null ? '<span class="unknown-cell">?</span>' : `${ava.inactiveDays} d`}</b><span>sem acesso ao AVA</span></div>
    <div class="kv"><b>${current ? current.grade.toFixed(1) : '—'}</b><span>${current ? `${esc(current.name)}${current.weakest ? ` · menor: ${esc(current.weakest.type)}` : ''}` : 'sem RA liberada'}</span></div>
    <div class="chips">${levelTag(item.level)}<button class="btn btn-sm btn-quiet" data-action="add-absence" data-subject="${esc(item.subject.id)}" data-absences="${a.absences}">Registrar falta</button></div>
  </div>`;
}

/* ——— Coleta do AVA ——— */
export function collection({ ava, subjects, importResult }) {
  const st = ava.stats;
  const weeks = ava.weeks;
  return `
    ${pageHead('Coleta do AVA', 'De onde vêm os indicadores: eventos exportados do AVA, deduplicados pelo ID e agregados por aluno, disciplina e semana.')}
    <div class="facts">
      <div class="fact"><b>${st.rawEvents.toLocaleString('pt-BR')}</b><span>eventos recebidos</span><small>exportação diária + importações</small></div>
      <div class="fact"><b>${st.uniqueEvents.toLocaleString('pt-BR')}</b><span>eventos únicos</span><small>usados nos agregados</small></div>
      <div class="fact is-review"><b>${st.duplicatesIgnored}</b><span>duplicados ignorados</span><small>mesmo ID recebido de novo</small></div>
      <div class="fact is-unknown"><b>${ava.weeks.filter((w) => !w.parcial && w.coleta.status !== 'completa').length}</b><span>semanas com coleta incompleta</span><small>análise fica "dados incompletos"</small></div>
    </div>
    <section class="panel">
      ${panelTitle('Eventos da turma por semana', 'Total de eventos únicos de todos os alunos. Hachura: coleta incompleta. Vermelho tracejado: turma inteira sem eventos (conferir integração).')}
      ${weeks.length ? `<div class="table-wrap"><table class="table heat">
        <thead><tr><th>Disciplina</th>${weeks.map((w) => `<th class="week">${esc(dayMonth(w.semana))}<br><span class="coverage ${w.coleta.status !== 'completa' && !w.parcial ? 'bad' : ''}">${w.parcial ? 'em curso' : `${w.coleta.collectedDays}/7 dias`}</span></th>`).join('')}</tr></thead>
        <tbody>${subjects.map((s) => `<tr><td style="white-space:nowrap">${esc(shortSubject(s.name))}</td>${weeks.map((w) => {
          const d = w.disciplinas.find((x) => x.subjectId === s.id);
          const incomplete = w.coleta.status !== 'completa' && !w.parcial;
          const intensity = Math.min(1, d.eventos / 220);
          const cls = d.semLogs && !w.parcial ? 'nolog' : incomplete ? 'unknown' : '';
          const style = cls ? '' : `style="background:rgba(31,107,90,${(0.08 + intensity * 0.55).toFixed(2)})"`;
          return `<td class="hcell ${cls}" ${style} title="${esc(`${shortSubject(s.name)}, semana de ${dayMonth(w.semana)}: ${d.eventos} eventos${incomplete ? ' (coleta incompleta)' : ''}${d.semLogs ? ' — nenhum evento da turma' : ''}`)}">${d.eventos}</td>`;
        }).join('')}</tr>`).join('')}</tbody></table></div>` : empty('Sem semanas', 'Avance o calendário para receber eventos.')}
    </section>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Ocorrências de coleta conhecidas', 'Configuradas na base de demonstração para testar como o sistema reage.')}
        <ul class="state-list">${ava.incidents.map((i) => `<li><span>${esc(dayMonth(i.from))}${i.to !== i.from ? ` a ${esc(dayMonth(i.to))}` : ''}</span><span>${esc(i.note)}${i.subjectId ? ` <span class="chip">${esc(shortSubject(subjects.find((s) => s.id === i.subjectId)?.name || i.subjectId))}</span>` : ''}</span></li>`).join('')}</ul>
      </section>
      <section class="panel">
        ${panelTitle('Importar eventos (CSV)', 'Colunas: id, aluno (pseudônimo), disciplina, data, tipo, atividade. Valide antes de importar.')}
        <div class="dropzone">
          <div class="field"><label for="csv-file">Arquivo CSV</label><input id="csv-file" class="input" type="file" accept=".csv,text/csv"></div>
          <div class="field"><label for="csv-text">Ou cole o conteúdo</label><textarea id="csv-text" class="textarea" style="min-height:90px" placeholder="id,aluno,disciplina,data,tipo,atividade"></textarea></div>
          <div class="chips">
            <button class="btn btn-sm btn-quiet" data-action="load-demo-csv">Usar arquivo de exemplo</button>
            <button class="btn btn-sm" data-action="import" data-dry="1">Validar sem importar</button>
            <button class="btn btn-sm btn-primary" data-action="import">${icon('upload')}Importar</button>
          </div>
        </div>
        <div class="import-result">${importResult ? importView(importResult) : ''}</div>
      </section>
    </div>`;
}

function importView(r) {
  if (r.error) return `<div class="notice warn">${icon('alert')}<div>${esc(r.error)}</div></div>`;
  return `<div class="notice ${r.rejeitados.length ? 'warn' : ''}">${icon(r.dryRun ? 'shield' : 'upload')}<div><b>${r.dryRun ? 'Validação concluída, nada foi gravado.' : 'Importação concluída.'}</b> ${esc(r.mensagem)}</div></div>
    ${r.rejeitados.length || r.duplicados.length ? `<table class="table"><thead><tr><th>Linha</th><th>ID</th><th>Resultado</th></tr></thead><tbody>
      ${r.duplicados.map((d) => `<tr><td>${d.linha}</td><td><code>${esc(d.id)}</code></td><td>Duplicado: já recebido, contado uma vez</td></tr>`).join('')}
      ${r.rejeitados.map((d) => `<tr><td>${d.linha}</td><td><code>${esc(d.id || '—')}</code></td><td>Rejeitado: ${esc(d.motivo)}</td></tr>`).join('')}
    </tbody></table>` : ''}`;
}

/* ——— Semestre ——— */
export function semester({ sim }) {
  const subjects = Object.fromEntries(sim.subjects.map((s) => [s.id, s]));
  const days = sim.timetable;
  return `
    ${pageHead('Semestre', 'Grade semanal, calendário de avaliações e próximos marcos da simulação.', '<button class="btn" data-action="prepare-demo" title="Restaura a base e avança semana a semana até 18/05/2026 (mesmo estado do roteiro)">Preparar cenário da demonstração (18/05)</button>')}
    <div class="grid-main">
      <section class="panel">
        ${panelTitle('Grade semanal', `${sim.class.lessonsPerDay} aulas por dia, de segunda a sexta.`)}
        <div class="table-wrap"><table class="timetable"><thead><tr><th></th>${days.map((d) => `<th>${esc(d.label)}</th>`).join('')}</tr></thead>
        <tbody>${(days[0]?.times || []).map((time, i) => `<tr><td class="time">${esc(time)}</td>${days.map((d) => { const s = subjects[d.periods[i]]; return `<td style="--sub:${esc(s?.color)}">${esc(shortSubject(s?.name || d.periods[i]))}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      </section>
      <section class="panel">
        ${panelTitle('Próximos marcos', '')}
        ${sim.upcoming.length ? `<ol class="timeline">${sim.upcoming.slice(0, 8).map((e) => `<li><time>${esc(dayMonth(e.date))}</time><div><b>${esc(e.title)}</b><p>${esc(e.detail || '')}</p></div></li>`).join('')}</ol>` : empty('Semestre encerrado', 'Reinicie a simulação para recomeçar.')}
      </section>
    </div>
    <section class="panel">
      ${panelTitle('Avaliações por disciplina', 'Cada RA tem componentes e pesos próprios; a média de referência é 7,0.')}
      <div class="plan">${sim.subjects.map((s) => `<div class="plan-item"><h3><i style="background:${esc(s.color)}"></i>${esc(s.name)}</h3>
        ${s.ras.map((ra) => `<div class="small"><b>${esc(ra.id)}</b> em ${esc(dayMonth(ra.date))}, notas em ${esc(dayMonth(ra.releaseDate))}: ${esc(ra.components.map((c) => `${c.type} ${Math.round(c.weight * 100)}%`).join(', '))}</div>`).join('')}</div>`).join('')}</div>
    </section>`;
}

/* ——— Sobre ——— */
export function about({ status }) {
  const s = status?.data?.summary;
  const states = [
    ['Implementado', 'Agregação semanal com deduplicação; pendências por prazo; completude da coleta; níveis de autonomia; lembretes antecipados; acompanhamento e escada de escalonamento; fila priorizada com revisão em lote; resumo da tutoria; portal e assistente do aluno; grupos de estudo; previsão de queda e chance de aceite (regressão logística); estratégias por perfil do K-Means; métricas de impacto e equidade.'],
    ['Verificado', 'Testes automatizados T01–T36 (npm test), validação da base e integração com Python.'],
    ['Simulado', 'Eventos do AVA, notas, faltas, falhas de coleta, perfil socioeconômico e o efeito dos lembretes são sintéticos. Nenhuma mensagem real é enviada: os envios são agendados e registrados.'],
    ['Opcional', `Reescrita com LLM e assistente com LLM: ${status?.llm?.enabled ? `ativos (${status.llm.model})` : 'desativados; usando o redator local (defina ANTHROPIC_API_KEY no .env)'}.`],
    ['Planejado', 'Integração autorizada com o AVA real e com canais reais (SMTP, push, WhatsApp), calibração dos cortes com a equipe pedagógica, autenticação e banco de dados.']
  ];
  return `
    ${pageHead('Sobre o MVP', 'Como os componentes conversam e em que estado cada parte está.')}
    <section class="panel">
      ${panelTitle('Fluxo principal', 'Do evento bruto ao contato acompanhado.')}
      <div class="flow flow-6">
        <div class="flow-node"><b>Eventos do AVA</b><span>exportação diária ou CSV, com pseudônimo</span></div>
        <div class="flow-node"><b>Agregados e qualidade</b><span>dedup por ID, coleta completa, prazos</span></div>
        <div class="flow-node"><b>Sinais e IA</b><span>regras, risco previsto, perfil K-Means</span></div>
        <div class="flow-node"><b>Nível de autonomia</b><span>informativo sai sozinho; atenção e crítico revisam</span></div>
        <div class="flow-node"><b>Contato</b><span>canal e horário do aluno; tutoria ou coordenação</span></div>
        <div class="flow-node"><b>Acompanhamento</b><span>reação em 7 dias? senão, sobe um degrau</span></div>
      </div>
    </section>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Estado de cada parte', 'Classificação da Aula 11.')}
        <ul class="state-list">${states.map(([k, v]) => `<li><b>${k}</b><span>${esc(v)}</span></li>`).join('')}</ul>
      </section>
      <section class="panel">
        ${panelTitle('Verificação ao vivo', '')}
        <ul class="state-list">
          <li><b>Base</b><span>${status?.data?.ok ? tag('completa', 'válida') : tag('critical', 'com erro')} ${s ? `${s.students} alunos, ${s.subjects} disciplinas, ${s.enrollments} matrículas, ${s.activities} atividades previstas` : ''}</span></li>
          <li><b>K-Means</b><span>${status?.ai?.ok ? `${tag('completa', 'pronto')} ${esc(status.ai.command)}, scikit-learn ${esc(status.ai.scikitLearn)}` : `${tag('incompleto', 'indisponível')} ${esc(status?.ai?.message || '')}`}</span></li>
          <li><b>LLM</b><span>${status?.llm?.enabled ? tag('completa', `ativo: ${status.llm.model}`) : tag('plain', 'desativado (redator local)')}</span></li>
          <li><b>Mensagens</b><span>${esc(status?.notifications?.description || '')}</span></li>
          <li><b>Limitação</b><span>Um sinal de atividade não comprova evasão. O ensaio usa alunos fictícios e não mede capacidade de prever evasão real.</span></li>
        </ul>
      </section>
    </div>`;
}

/* ——— Painel de eventos de origem ——— */
export function eventsDrawer(result, subjectName) {
  return `<div class="drawer-backdrop" data-action="close-drawer"></div>
  <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
    <header><div><h2 id="drawer-title">Eventos de origem</h2><p>${esc(subjectName)}, semana de ${esc(weekRange(result.semana, addDays(result.semana, 6)))}. Aluno <code>${esc(result.aluno)}</code>. ${plural(result.unicos, 'evento único', 'eventos únicos')} de ${plural(result.total, 'recebido', 'recebidos')}.</p></div>
      <button class="btn btn-quiet btn-sm" data-action="close-drawer" aria-label="Fechar">${icon('close')}</button></header>
    <div class="drawer-body">
      ${result.eventos.length ? `<table class="table"><thead><tr><th>Data</th><th>Tipo</th><th>ID</th></tr></thead><tbody>
        ${result.eventos.map((e) => `<tr class="${e.duplicado ? 'dup' : ''}"><td>${esc(dayMonth(e.data))}</td><td>${esc(e.tipo)}${e.atividade ? ` <span class="small muted">${esc(e.atividade)}</span>` : ''}</td><td><code>${esc(e.id)}</code>${e.duplicado ? ' <span class="small">duplicado, ignorado</span>' : ''}</td></tr>`).join('')}
      </tbody></table>` : empty('Nenhum evento nesta semana', 'Com a coleta completa, isso é um zero registrado, não um dado ausente.')}
    </div>
  </aside>`;
}
