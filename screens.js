/* =========================================================
   Study Cycle — telas
   Cada tela é uma entrada em SC.screens (a ordem aqui é a ordem das abas).
   ========================================================= */
(function () {
  'use strict';
  const SC = window.SC;
  const { state, esc, icon, chip, button, screenHeader, emptyState, tabs, logCard, cardMain, cardList,
    filterBar, applyFilters, subjectFilterOptions, dueBadge, formatDate } = Object.assign({}, SC);

  const STUDY_CATEGORIES = ['Book', 'Video', 'Question'];
  const CATEGORY_LABEL = { Book: 'Livro', Video: 'Vídeo', Question: 'Questões' };
  const CATEGORY_ICON = { Book: 'bookOpen', Video: 'video', Question: 'helpCircle' };

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const excerpt = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);

  // ---------- STUDY CYCLE ----------
  function dashboardScreen(d) {
    const overview = `
      <section class="card cycle-overview">
        <div class="cycle-overview-inner">
          <div class="cycle-info">
            <h3 class="eyebrow">Ciclo atual · iniciado em ${formatDate(state.cycleStartedAt)}</h3>
            <div class="cycle-metric">
              <div class="progress-ring" aria-hidden="true" style="--progress:${d.overallProgress}%"><span>${Math.round(d.overallProgress)}%</span></div>
              <div class="cycle-total">
                <span class="cycle-total-num">${d.totalCompleted}</span>
                <span class="cycle-total-label">/ ${d.totalAllocated} h concluídas · ${d.plannedHours} h planejadas</span>
              </div>
            </div>
          ${!d.minimumFitsBudget ? '<p class="field-help">O mínimo por matéria não cabe no orçamento atual; a divisão foi ajustada para respeitar as horas disponíveis.</p>' : ''}
          </div>
          <div class="cycle-actions">
            ${d.isCycleComplete
              ? button('Reiniciar ciclo', 'rotateCcw', 'reset-cycle')
              : button('Registrar tempo', 'clock', 'modal', { modal: 'logTime' }, 'card-outline')}
            ${state.cycleHistory.length ? button('Ciclos anteriores', 'clock', 'modal', { modal: 'cycleHistory' }, 'card-outline') : ''}
          </div>
        </div>
      </section>`;

    const sequence = d.isCycleComplete ? '' : `
      <section class="card cycle-next">
        <svg class="cycle-orbit" viewBox="0 0 248 172" fill="none" stroke="currentColor" aria-hidden="true">
          <ellipse cx="138" cy="82" rx="108" ry="46" transform="rotate(-28 138 82)"/>
          <ellipse cx="138" cy="82" rx="108" ry="63" transform="rotate(26 138 82)"/>
          <circle cx="138" cy="82" r="67"/><circle cx="204" cy="43" r="5" fill="currentColor"/>
          <circle cx="77" cy="111" r="3" fill="currentColor"/><path d="M169 56v16m-8-8h16M108 76v10m-5-5h10"/>
        </svg>
        <h3 class="eyebrow">Sequência sugerida</h3>
        ${sequenceCard(d)}
      </section>`;

    const subjects = `
      <section class="section">
        <div class="section-header">
          <h3>Suas matérias</h3>
          ${button('Adicionar matéria', 'plus', 'modal', { modal: 'subject' }, 'card-outline')}
        </div>
        <div class="subjects-grid">${subjectCards(d)}</div>
      </section>`;

    const todayPlan = SC.reviewPlan(state);
    const nDue = todayPlan.selected.length;
    const deferred = todayPlan.deferred.length + todayPlan.listDeferredCount;
    const reviews = todayPlan.totalCandidates ? `
      <section class="section cycle-review">
        <div class="section-header"><h3>Revisões de hoje</h3></div>
        <div class="card sequence-card"><div class="sequence-content">
          <p class="log-card-name">${plural(nDue, 'unidade selecionada', 'unidades selecionadas')} · cerca de ${todayPlan.selectedMinutes} min. Orçamento efetivo: ${todayPlan.budgetMinutes} min, após reservar ${todayPlan.contentReserveMinutes} min para conteúdo. ${deferred ? `${deferred} ficam para depois.` : 'Limite respeitado.'}</p>
          ${nDue ? button('Começar revisões', 'repeat', 'start-queue', {}, 'card-outline') : ''}
          ${deferred ? '<button type="button" class="btn-secondary-block" data-action="start-queue-all">Continuar tudo (ignorar limites)</button>' : ''}
        </div></div>
      </section>` : '';
    return `<div class="screen"><div class="screen-header"><div><h2>Study Cycle</h2></div></div><div class="cycle-layout">${sequence}${overview}</div>${reviews}${subjects}</div>`;
  }

  function sequenceCard(d) {
    if (!d.nextStudy) {
      const none = d.allocatedSubjects.length === 0;
      const allPaused = none && d.pausedCount > 0;
      const unconfigured = !allPaused && !none && d.plannedHours <= 0;
      return `
        <div class="sequence-empty">
          ${icon(allPaused ? 'pause' : unconfigured ? 'clock' : 'checkCircle')}
          <p class="sequence-empty-title">${allPaused ? 'Todas as matérias estão pausadas' : none ? 'Adicione matérias para começar' : unconfigured ? 'Defina as horas do ciclo' : 'Tudo em dia!'}</p>
          <p class="sequence-empty-sub">${allPaused ? 'Retome ao menos uma matéria para gerar a sequência.' : none ? 'Defina suas matérias e configurações para gerar a sequência.' : unconfigured ? 'Abra Configurações e informe quantas horas estão disponíveis por semana.' : 'Registre mais tempo ou reinicie o ciclo.'}</p>
          ${none && !allPaused ? button('Adicionar matéria', 'plus', 'modal', { modal: 'subject' }) : ''}
          ${unconfigured ? button('Configurar horas', 'settings', 'modal', { modal: 'settings' }, 'card-outline') : ''}
        </div>`;
    }
    const rest = d.sequence.slice(1, 10);
    const restHtml = rest.map((s) => `<div class="sequence-chip subject-color-${s.colorIndex}">${esc(s.name)}</div>`)
      .join('<div class="sequence-arrow">&rarr;</div>')
      + (d.sequence.length > 10 ? `<div class="sequence-more">+${d.sequence.length - 10} mais</div>` : '');
    return `
      <div class="sequence-content">
        <div class="next-study">
          <span class="next-study-label">Próxima matéria</span>
          <button type="button" class="next-study-chip subject-color-${d.nextStudy.colorIndex}" data-action="modal" data-modal="nextMaterial" data-subject="${esc(d.nextStudy.name)}">
            ${icon('play')}
            <span>
              <span class="next-study-name">${esc(d.nextStudy.name)}</span><br>
              <span class="next-study-duration">1 hora</span>
            </span>
          </button>
        </div>
        <details><summary>Depois:</summary><div class="sequence-rest">${restHtml}</div></details>
      </div>`;
  }

  function subjectCards(d) {
    if (state.subjects.length === 0) {
      return `
        <div class="empty-state">
          <p class="empty-state-title">Nenhuma matéria adicionada</p>
          <p class="empty-state-sub">Toque em "Adicionar matéria" para começar a organizar seus estudos.</p>
        </div>`;
    }
    const stat = (label, value) => `
      <div><div class="subject-stat-label">${label}</div><div class="subject-stat-dots">
        ${[0, 1, 2, 3, 4].map((i) => `<span class="subject-stat-dot${i < value ? ' filled' : ''}"></span>`).join('')}
      </div></div>`;
    // Mantém a ordem em que as matérias foram cadastradas; as pausadas
    // aparecem junto, esmaecidas, com o botão de retomar.
    const byId = {};
    d.allocatedSubjects.forEach((s) => { byId[s.id] = s; });
    return state.subjects.map((subj) => {
      const s = byId[subj.id] || subj;
      const paused = !!subj.paused;
      const pct = !paused && s.allocated > 0 ? Math.min(100, (s.completedHours / s.allocated) * 100) : 0;
      const pauseLabel = paused ? 'Retomar' : 'Pausar';
      return `
      <div class="subject-card${paused ? ' is-paused' : ''}">
        <button type="button" class="subject-edit-btn subject-pause-btn" data-action="toggle-pause" data-id="${s.id}" aria-label="${pauseLabel} ${esc(s.name)}" title="${pauseLabel}">${icon(paused ? 'play' : 'pause')}</button>
        <button type="button" class="subject-edit-btn" data-action="modal" data-modal="subject" data-id="${s.id}" aria-label="Editar ${esc(s.name)}">${icon('edit')}</button>
        <div class="subject-head">
          <span class="subject-dot subject-color-${s.colorIndex}"></span>
          <h4 class="subject-name">${esc(s.name)}</h4>
          ${paused ? `<span class="pill-paused">${icon('pause')}Pausada</span>` : ''}
        </div>
        <div class="subject-hours-row">
          <div>
            <div class="subject-hours">${s.completedHours}<span class="subject-hours-total">${paused ? 'h' : ` / ${s.allocated}h`}</span></div>
            <div class="subject-hours-label">${paused ? 'Concluídas (guardadas)' : 'Concluído'}</div>
          </div>
        </div>
        <div class="subject-progress-track"><div class="subject-progress-fill subject-color-${s.colorIndex}" style="width:${pct}%"></div></div>
        <div class="subject-stats">${stat('Dif.', s.difficulty)}${stat('Cont.', s.content)}${stat('Imp.', s.importance)}</div>
        ${paused ? `<button type="button" class="btn btn-card-outline subject-resume-btn" data-action="toggle-pause" data-id="${s.id}">${icon('play', true)}Retomar matéria</button>` : ''}
      </div>`;
    }).join('');
  }

  // ---------- STUDY LOG ----------
  // Linha de posição: "Capítulo 4 · Página 143", "EP 12 · 12:34" ou "Exercício 27".
  function logDetail(log) {
    const parts = {
      Book: [log.chapter, log.page && `Página ${log.page}`],
      Video: [log.episode && `EP ${log.episode}`, log.timestamp],
      Question: [log.exerciseNumber && `Exercício ${log.exerciseNumber}`],
    }[log.category] || [];
    if (log.lastUnit) parts.push(`Última unidade: ${log.lastUnit}`);
    if (log.lastProgressAt) parts.push(`avanço ${formatDate(log.lastProgressAt)}`);
    return parts.filter(Boolean).join(' · ');
  }

  const categoryTag = (log) =>
    `<span class="log-card-category">${icon(CATEGORY_ICON[log.category] || 'helpCircle')}${esc(CATEGORY_LABEL[log.category] || log.category)}</span>`;

  // Cartão de material. compact = versão do modal "Próxima matéria".
  function studyLogCard(log, compact) {
    const done = log.status === 'completed';
    const meta = [categoryTag(log)];
    if (!compact && log.subject) meta.push(`<span class="log-card-subject">${esc(log.subject)}</span>`);
    if (!compact && done) meta.push(`<span class="pill-completed">${icon('check')}Concluído</span>`);
    const actions = compact
      ? [chip('Continuar', null, 'modal', { modal: 'studyLog', id: log.id }, 'success'),
        !done ? chip('Registrar progresso', 'clock', 'modal', { modal: 'studyProgress', id: log.id }) : '']
      : [
        chip('Editar', 'edit', 'modal', { modal: 'studyLog', id: log.id }),
        !done ? chip('Registrar sessão', 'clock', 'modal', { modal: 'studyProgress', id: log.id }) : '',
        done
          ? chip('Reativar', 'rotateCcw', 'patch', { col: 'studyLogs', id: log.id, set: JSON.stringify({ status: 'active' }) })
          : chip('Concluir', 'check', 'patch', { col: 'studyLogs', id: log.id, set: JSON.stringify({ status: 'completed' }) }, 'success'),
      ];
    return logCard({ cls: !compact && done ? 'is-completed' : '', main: cardMain({ meta, title: log.name, detail: logDetail(log) }), actions });
  }

  // Cartões "Você tem X para revisar" do modal "Próxima matéria": um para
  // questões e outro para listas (só aparece o que tiver pendência).
  // O botão leva à aba Revisão já filtrada por essa matéria.
  function pendingReviewCards(subject) {
    const { lists, questions } = SC.pendingReviews(state, subject);
    const card = (tab, text) => logCard({
      main: cardMain({
        meta: [`<span class="log-card-category">${icon('repeat')}Revisão</span>`],
        title: text,
      }),
      actions: [chip('Revisar', null, 'go-review', { tab, subject })],
    });
    const cards = [];
    if (questions > 0) {
      cards.push(card('questions',
        `Você tem ${questions} ${questions === 1 ? 'questão pendente' : 'questões pendentes'} para revisar`));
    }
    if (lists > 0) {
      cards.push(card('lists',
        `Você tem ${lists} ${lists === 1 ? 'lista' : 'listas'} para revisar`));
    }
    return cards;
  }

  function studyLogScreen() {
    const active = state.studyLogs.filter((l) => l.status === 'active');
    const completed = state.studyLogs.filter((l) => l.status === 'completed');
    const tab = state.ui.studyLogTab;
    const base = tab === 'active' ? active : completed;
    const shown = applyFilters(base, 'log');

    let list;
    if (base.length === 0) {
      list = tab === 'active'
        ? emptyState('bookMarked', 'Nenhum registro ativo', 'Comece a acompanhar o que você está estudando agora.', button('Adicionar registro', 'plus', 'modal', { modal: 'studyLog' }))
        : emptyState('bookMarked', 'Nenhum registro concluído', 'Materiais marcados como concluídos aparecem aqui.');
    } else if (shown.length === 0) {
      list = emptyState('filter', 'Nenhum registro corresponde aos filtros', 'Tente ajustar ou limpar os filtros.');
    } else {
      list = cardList(shown.map((l) => studyLogCard(l)));
    }

    const sessions = state.studySessions || [];
    const minutes = sessions.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
    const uniqueAdvances = new Set(sessions.filter((session) => session.advanced)
      .map((session) => `${session.logId}:${String(session.unit || '').toLocaleLowerCase('pt-BR')}:${String(session.position || '').toLocaleLowerCase('pt-BR')}`)).size;
    const activity = `<div class="study-log-activity card"><strong>Atividade registrada</strong><span>${sessions.length} sessões · ${minutes} min informados · ${uniqueAdvances} unidades/posições diferentes concluídas</span><small>O tempo é anotado manualmente; não representa tempo de tela.</small></div>`;
    const recentSessions = sessions.slice().sort((a, b) => b.endedAt - a.endedAt).slice(0, 10);
    const sessionHistory = recentSessions.length ? `<details class="study-session-history">
      <summary>Sessões recentes</summary>
      ${cardList(recentSessions.map((session) => {
        const log = state.studyLogs.find((item) => item.id === session.logId);
        const date = session.endedAt ? new Date(session.endedAt).toLocaleString('pt-BR') : 'Data desconhecida';
        const detail = [session.unit, session.position, session.minutes ? `${session.minutes} min informados` : 'duração não informada',
          session.advanced ? 'avanço registrado' : 'posição repetida'].filter(Boolean).join(' · ');
        return `<article class="card study-log-session-card"><p class="log-card-name">${esc(log ? log.name : 'Material removido')} · ${esc(session.subject || 'Sem matéria')}</p><p class="log-card-detail">${esc(date)} · ${esc(detail)}</p></article>`;
      }))}
    </details>` : '';
    return `<div class="screen">
      ${screenHeader('Study Log', 'Acompanhe o que você está estudando e onde parou.', button('Adicionar registro', 'plus', 'modal', { modal: 'studyLog' }))}
      ${tabs('studyLogTab', [{ key: 'active', label: 'Ativos', count: active.length }, { key: 'completed', label: 'Concluídos', count: completed.length }])}
      ${base.length ? filterBar('log', [
        { field: 'subject', all: 'Todas as matérias', options: subjectFilterOptions(state.studyLogs).map((s) => [s, s]) },
        { field: 'category', all: 'Todos os materiais', options: STUDY_CATEGORIES.map((c) => [c, CATEGORY_LABEL[c]]) },
      ], shown.length) : ''}
      ${list}
      ${activity}
      ${sessionHistory}
    </div>`;
  }

  // ---------- REVISÃO: LISTAS DE EXERCÍCIOS + QUESTÕES ----------
  const typeTag = (iconName, label) => `<span class="rev-type-tag">${icon(iconName)}${label}</span>`;

  const redoChip = (q) => chip('Refazer', 'repeat', 'modal', { modal: 'redo', id: q.id });
  const listRedoChip = (l) => chip(l.progress ? 'Continuar' : 'Refazer', 'repeat', 'modal', { modal: 'listRedo', id: l.id });

  // " · 21/26 certas · erradas: 3, 7" (vazio se a revisão não registrou placar).
  function scoreText(h) {
    if (!h || typeof h.correct !== 'number') return '';
    const wrong = h.wrong || [];
    const shown = wrong.slice(0, 8).join(', ') + (wrong.length > 8 ? '…' : '');
    return ` · ${h.correct}/${h.total} certas${h.upTo ? ` (até o ex. ${h.upTo})` : ''}` + (wrong.length ? ` · erradas: ${shown}` : '');
  }

  // Cartão de lista: matéria · nº de exercícios · quantos faltam refazer · última vez.
  function listCard(l, { meta, actions }) {
    const last = (l.history || []).slice(-1)[0];
    const lastText = last ? `última vez (${formatDate(l.lastReviewedAt)})${scoreText(last)}` : 'ainda não revisada';
    const d = SC.listDue(l, Date.now(), false, state.settings.listPace);
    const nAns = Object.keys(SC.visibleAnswers(l)).length;
    const scope = SC.listScope(l), nEx = scope.length;
    const linkedSkills = new Set(Object.values(l.skillMap || {})).size;
    const todo = !last || d.early || !d.all.length ? ''
      : (d.today.length < d.all.length
        ? (d.today.length ? `${d.today.length} hoje (${d.all.length} vencidos, limite ${d.limit}/dia)` : `${d.all.length} vencidos · limite de hoje já feito`)
        : `${plural(d.all.length, 'exercício', 'exercícios')} para refazer`);
    return logCard({
      main: cardMain({
        meta,
        title: l.name,
        detail: [l.subject, l.pace ? `ritmo: ${SC.paceOf(l, state.settings.listPace).label}` : '', plural(nEx, 'exercício', 'exercícios'), linkedSkills ? plural(linkedSkills, 'competência vinculada', 'competências vinculadas') : '', todo, l.progress ? 'sessão em andamento' : '', nAns ? `gabarito: ${nAns}` : '', lastText].filter(Boolean).join(' · '),
      }) + (nEx ? `<p class="log-card-detail list-pick"><strong>Exercícios:</strong> ${esc(SC.formatKeys(scope))}</p>` : ''),
      actions: (l.pdf ? [chip('Ver PDF', 'eye', 'modal', { modal: 'listPdf', id: l.id })] : []).concat(actions),
    });
  }

  function questionCard(q, { meta, actions, title }) {
    const skill = q.skillId && state.learningSkills.find((x) => x.id === q.skillId);
    return logCard({
      thumb: q.imageData,
      thumbAlt: q.imageAlt || q.statementText || q.topic || 'Imagem da questão',
      main: cardMain({
        meta,
        title: title || [q.subject, q.topic].filter(Boolean).join(' · ') || 'Questão salva',
        detail: [q.statementText ? excerpt(q.statementText, 90) : '', skill ? `Competência: ${skill.name}${skill.provisionalMastery ? ' · domínio provisório' : ''}` : ''].filter(Boolean).join(' · '),
      }),
      actions,
    });
  }

  // Item da fila "Hoje"/"Próximas": lista ou questão.
  function queueItem(item) {
    if (item.kind === 'list') {
      const list = state.exerciseLists.find((x) => x.id === item.id);
      if (!list) return '';
      return logCard({
        main: cardMain({ meta: [typeTag('bookMarked', 'Exercício de lista'), dueBadge(item.nextReviewAt)],
          title: list.name, detail: [list.subject, `Exercício ${item.key}`, `~${item.minutes} min`].filter(Boolean).join(' · ') }),
        actions: [chip('Refazer', 'repeat', 'modal', { modal: 'listRedo', id: item.id, key: item.key })],
      });
    }
    const question = state.questionBank.find((x) => x.id === item.id);
    if (!question) return '';
    return questionCard(question, { meta: [typeTag('image', 'Questão'), dueBadge(item.nextReviewAt)],
      title: question.topic || (question.statementText ? excerpt(question.statementText, 60) : 'Questão salva'),
      actions: [redoChip(question)] });
  }

  function reviewTodayHtml() {
    const now = Date.now();
    const plan = SC.reviewPlan(state, now);
    const deferred = plan.deferred.length + plan.listDeferredCount;

    return {
      dueCount: plan.selected.length,
      plan,
      html: (plan.totalCandidates === 0
        ? emptyState('checkCircle', 'Nada vencido agora', 'Quando uma unidade vencer, ela aparece aqui com uma estimativa de duração.')
        : `<div class="review-plan-summary card">
            <p><strong>${plan.selected.length}</strong> selecionadas · <strong>~${plan.selectedMinutes} min</strong> estimados · orçamento efetivo ${plan.budgetMinutes} min (limite ${plan.reviewCapMinutes} min, com ${plan.contentReserveMinutes} min reservados para conteúdo).</p>
            ${deferred ? `<p class="field-help">${deferred} unidades adiadas continuam vencidas e aparecem nos próximos dias sem aumentar o limite.</p>` : ''}
            ${plan.selected.length || deferred ? `<div class="plan-actions">${plan.selected.length ? button('Começar revisões', 'repeat', 'start-queue') : ''}${deferred ? '<button type="button" class="btn-secondary-block" data-action="start-queue-all">Continuar tudo (ignorar limites)</button>' : ''}</div>` : ''}
          </div>`
          + (plan.selected.length ? cardList(plan.selected.map(queueItem)) : emptyState('clock', 'Nenhuma unidade cabe no orçamento de revisão', `${plan.totalCandidates} unidades vencidas permanecem para depois. Ajuste o tempo disponível e a reserva para conteúdo em Configurações ou escolha “Continuar tudo”.`))
          + (deferred ? `<p class="field-help">${deferred} unidades aguardam. Elas continuam vencidas; o limite de hoje é ${plan.budgetMinutes} minutos.</p>` : '')),
    };
  }

  function reviewListsHtml() {
    const all = state.exerciseLists;
    const shown = applyFilters(all, 'lists').sort((a, b) => (SC.listNextAt(a, Date.now(), state.settings.listPace) || 8.64e15) - (SC.listNextAt(b, Date.now(), state.settings.listPace) || 8.64e15)); // lista sem exercícios vai para o fim
    let list;
    if (all.length === 0) {
      list = emptyState('bookMarked', 'Nenhuma lista no ciclo', 'Adicione uma lista de exercícios e vá cadastrando os que quiser (na ordem que quiser, pulando os que não fez). Ela volta para você refazer em intervalos crescentes, e a cada vez o app pergunta como foi.', button('Adicionar lista', 'plus', 'modal', { modal: 'exerciseList' }));
    } else if (shown.length === 0) {
      list = emptyState('filter', 'Nenhuma lista corresponde ao filtro');
    } else {
      list = cardList(shown.map((l) => listCard(l, {
        meta: [
          dueBadge(SC.listNextAt(l, Date.now(), state.settings.listPace)),
          `<span class="log-card-subject">${plural((l.history || []).length, 'revisão', 'revisões')}</span>`,
        ],
        actions: [
          listRedoChip(l),
          chip('Editar', 'edit', 'modal', { modal: 'exerciseList', id: l.id }),
          chip('Excluir', 'trash', 'remove', { col: 'exerciseLists', id: l.id, confirm: 'Excluir esta lista e o histórico dela?' }, 'danger'),
        ],
      })));
    }
    return `
      <div class="section-header" style="margin-top:-0.5rem">
        <div>${chip(`Ritmo: ${SC.paceOf(null, state.settings.listPace).label}`, 'clock', 'modal', { modal: 'settings' })}</div>
        ${button('Adicionar lista', 'plus', 'modal', { modal: 'exerciseList' }, 'card-outline')}
      </div>
      ${all.length ? filterBar('lists', [{ field: 'subject', all: 'Todas as matérias', options: subjectFilterOptions(all).map((s) => [s, s]) }], shown.length) : ''}
      ${list}`;
  }

  function reviewQuestionsHtml() {
    const bank = state.questionBank;
    const active = bank.filter((q) => !q.retired).sort((a, b) => (a.nextReviewAt || 0) - (b.nextReviewAt || 0));
    const graduated = bank.filter((q) => q.retired);
    const isActive = state.ui.questionSubTab === 'active';
    const base = isActive ? active : graduated;
    const shown = applyFilters(base, 'questions');

    let list;
    if (base.length === 0) {
      list = isActive
        ? emptyState('image', 'Nenhuma questão salva', 'Guarde o print ou o enunciado de uma questão difícil para o motor te lembrar de refazê-la.', button('Salvar questão', 'plus', 'modal', { modal: 'question' }))
        : emptyState('checkCircle', 'Nenhuma questão graduada ainda', `Uma questão sai da fila ativa sozinha depois de ${SC.GRADUATE_AFTER_N} acertos seguidos ao ser refeita.`);
    } else if (shown.length === 0) {
      list = emptyState('filter', 'Nenhuma questão corresponde ao filtro');
    } else {
      list = cardList(shown.map((q) => questionCard(q, {
        title: q.topic || (q.statementText ? q.statementText.slice(0, 60) : 'Questão salva'),
        meta: [
          isActive ? dueBadge(q.nextReviewAt) : `<span class="pill-completed">${icon('check')}Graduada</span>`,
          q.subject ? `<span class="log-card-subject">${esc(q.subject)}</span>` : '',
        ],
        actions: [
          chip('Editar', 'edit', 'modal', { modal: 'question', id: q.id }),
          isActive ? redoChip(q) : chip('Reativar', 'rotateCcw', 'revive', { id: q.id }),
          chip('Excluir', 'trash', 'remove', { col: 'questionBank', id: q.id, confirm: 'Excluir esta questão (imagem e histórico incluídos)?' }, 'danger'),
        ],
      })));
    }

    return `
      <div class="section-header" style="margin-top:-0.5rem">
        ${tabs('questionSubTab', [{ key: 'active', label: 'Ativas', count: active.length }, { key: 'graduated', label: 'Graduadas', count: graduated.length }])}
        ${button('Salvar questão', 'plus', 'modal', { modal: 'question' }, 'card-outline')}
      </div>
      ${base.length ? filterBar('questions', [{ field: 'subject', all: 'Todas as matérias', options: subjectFilterOptions(bank).map((s) => [s, s]) }]) : ''}
      ${list}`;
  }

  function learningEvidenceHtml() {
    const events = (state.learningEvents || []).slice().sort((a, b) => a.attemptedAt - b.attemptedAt);
    const count = (outcome) => events.filter((event) => event.outcome === outcome).length;
    const refKey = (ref) => ref && ref.kind && ref.id ? `${ref.kind}:${ref.id}:${ref.key || ''}` : '';
    const delayedEligibleAfter = (days) => {
      const eligible = [];
      events.forEach((event, index) => {
        const key = refKey(event.exerciseRef);
        if (!key) return;
        let prior = null;
        for (let i = index - 1; i >= 0; i--) {
          if (events[i].skillId === event.skillId) { prior = events[i]; break; }
        }
        if (prior && event.attemptedAt - prior.attemptedAt >= days * 86400000
          && refKey(prior.exerciseRef) && refKey(prior.exerciseRef) !== key) eligible.push(event);
      });
      return eligible;
    };
    const delayed7 = delayedEligibleAfter(7), delayed30 = delayedEligibleAfter(30);
    const independentCount = (sample) => sample.filter((event) => event.outcome === 'independent').length;
    const delayedIndependent7 = independentCount(delayed7), delayedIndependent30 = independentCount(delayed30);
    const cohorts = {};
    events.forEach((event) => {
      const version = event.schedulerVersion || 'versão desconhecida';
      cohorts[version] = cohorts[version] || { total: 0, delayed7: 0, independent7: 0, delayed30: 0, independent30: 0, seconds: 0, timed: 0 };
      cohorts[version].total++;
      if (event.activeSeconds != null && Number.isFinite(Number(event.activeSeconds)) && Number(event.activeSeconds) >= 0) {
        cohorts[version].seconds += Number(event.activeSeconds);
        cohorts[version].timed++;
      }
    });
    delayed7.forEach((event) => {
      const version = event.schedulerVersion || 'versão desconhecida';
      cohorts[version] = cohorts[version] || { total: 0, delayed7: 0, independent7: 0, delayed30: 0, independent30: 0, seconds: 0, timed: 0 };
      cohorts[version].delayed7++;
      if (event.outcome === 'independent') cohorts[version].independent7++;
    });
    delayed30.forEach((event) => {
      const version = event.schedulerVersion || 'versão desconhecida';
      cohorts[version] = cohorts[version] || { total: 0, delayed7: 0, independent7: 0, delayed30: 0, independent30: 0, seconds: 0, timed: 0 };
      cohorts[version].delayed30++;
      if (event.outcome === 'independent') cohorts[version].independent30++;
    });
    const cohortRows = Object.keys(cohorts).sort().map((version) => {
      const cohort = cohorts[version];
      const minutes = cohort.timed ? `; ${Math.round(cohort.seconds / 60)} min informados em ${cohort.timed} tentativas` : '';
      return `<li>${esc(version)}: ${cohort.total} tentativas; ${cohort.independent7}/${cohort.delayed7} independentes após ≥7 dias; ${cohort.independent30}/${cohort.delayed30} após ≥30 dias${minutes}</li>`;
    }).join('');
    const varied = events.filter((event) => event.representation === 'variant' || event.representation === 'novel').length;
    const confidenceRows = [1, 2, 3].map((level) => {
      const sample = events.filter((event) => event.confidence === level);
      const independent = sample.filter((event) => event.outcome === 'independent').length;
      return sample.length ? `<li>${['', 'Baixa', 'Média', 'Alta'][level]}: ${independent}/${sample.length} independentes</li>` : '';
    }).filter(Boolean).join('');
    const provisional = state.learningSkills.filter((skill) => skill.provisionalMastery).length;
    return `<details class="learning-disclosure">
      <summary>Sinais de aprendizagem</summary>
      <section class="section learning-evidence">
      <div class="card">
        <p>${events.length} tentativas registradas · ${count('independent')} sem ajuda · ${count('assisted')} com ajuda · ${count('fail')} falhas.</p>
        <p>Outro problema: ${delayedIndependent7}/${delayed7.length} independentes após ≥7 dias; ${delayedIndependent30}/${delayed30.length} após ≥30 dias · ${varied} tentativas marcadas como variante/contexto novo · ${provisional} competências com domínio provisório.</p>
        ${cohortRows ? `<p><strong>Por versão do agendador:</strong></p><ul>${cohortRows}</ul>` : ''}
        ${confidenceRows ? `<p><strong>Confiança opcional:</strong></p><ul>${confidenceRows}</ul>` : ''}
        <p class="field-help">${events.length < 20 ? 'Amostra baixa. Estes registros descrevem atividade e respostas; não demonstram efeito causal nem domínio geral.' : 'Tendências descritivas do seu histórico; não demonstram efeito causal nem domínio geral.'} O tempo é opcional e informado pelo usuário; o app não cronometra revisão.</p>
      </div>
      </section>
    </details>`;
  }

  function reviewScreen() {
    const tab = state.ui.reviewTab;
    // A aba Hoje monta um plano global por exercício; as demais só calculam
    // os contadores selecionados e adiados.
    const today = tab === 'today' ? reviewTodayHtml() : null;
    const plan = today ? today.plan : SC.reviewPlan(state);
    const dueCount = today ? today.dueCount : plan.selected.length;
    const activeQuestions = state.questionBank.filter((q) => !q.retired).length;
    const body = tab === 'lists' ? reviewListsHtml() : tab === 'questions' ? reviewQuestionsHtml() : today.html;
    const stat = (num, label, due) => `
      <div class="review-stat-chip${due ? ' is-due' : ''}">
        <span class="review-stat-chip-num">${num}</span>
        <span class="review-stat-chip-label">${label}</span>
      </div>`;

    return `<div class="screen">
      ${screenHeader('Revisão', 'Listas de exercícios e questões voltam em ciclo; toda vez você diz como foi.', tab === 'lists' ? '' : button('Adicionar lista', 'plus', 'modal', { modal: 'exerciseList' }, 'card-outline'))}
      ${tabs('reviewTab', [
        { key: 'today', label: 'Hoje' },
        { key: 'lists', label: 'Listas', count: state.exerciseLists.length },
        { key: 'questions', label: 'Questões', count: activeQuestions },
      ])}
      ${body}
      <div class="review-stats-row">
        ${stat(dueCount, 'Para revisar hoje', dueCount > 0)}
        ${stat(`~${plan.selectedMinutes}`, 'Minutos estimados')}
        ${stat(plan.deferred.length + plan.listDeferredCount, 'Adiadas', plan.deferred.length + plan.listDeferredCount > 0)}
        ${stat(state.exerciseLists.length, 'Listas no ciclo')}
        ${stat(activeQuestions, 'Questões no banco')}
      </div>
      ${learningEvidenceHtml()}
    </div>`;
  }

  // Ordem = ordem das abas de navegação.

  // ---------- SIMULADOS ----------
  function mockScreen() {
    const exams = state.mockExams.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const activeSession = state.activeMockSession;
    const clockText = (seconds) => [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
      .map((n) => String(n).padStart(2, '0')).join(':');
    const remainingSeconds = activeSession ? Math.max(0, activeSession.durationMinutes * 60 - SC.mockElapsedSeconds(activeSession)) : 0;
    const active = activeSession ? `<section class="card active-mock-session">
      <h3>${activeSession.status === 'ready' ? 'Prova encerrada · falta registrar os resultados' : 'Prova cronometrada em andamento'}</h3>
      <p>${esc(activeSession.name)} · ${esc(activeSession.examType || 'Prova sem identificação')} · ${esc(activeSession.phase || 'Fase não informada')}</p>
      ${activeSession.status !== 'ready' ? `<p class="field-help">Tempo restante</p><p class="mock-clock" data-mock-clock data-duration="${activeSession.durationMinutes}">${remainingSeconds ? clockText(remainingSeconds) : 'Tempo encerrado'}</p>
      <p class="field-help">${activeSession.interrupted ? 'Sessão interrompida e pausada. Retome quando estiver pronto.' : activeSession.status === 'paused' ? 'Cronômetro pausado.' : 'O cronômetro é local a este aparelho e pausa quando a página fica oculta.'}</p>` : ''}
      <div class="plan-actions">
        ${activeSession.status === 'running' ? '<button type="button" class="btn-secondary-block" data-action="pause-mock">Pausar</button>' : activeSession.status === 'paused' ? '<button type="button" class="btn-secondary-block" data-action="resume-mock">Retomar cronômetro</button>' : ''}
        ${activeSession.status === 'ready' ? `<button type="button" class="btn btn-primary" data-action="modal" data-modal="mock" data-session-id="${esc(activeSession.id)}">Registrar resultados</button>` : '<button type="button" class="btn-secondary-block" data-action="finish-mock">Finalizar e registrar resultados</button>'}
      </div>
    </section>` : '';
    const pct = (c, t) => (t ? Math.round((100 * c) / t) : 0);
    const rowsOf = (e) => Array.isArray(e.rows) ? e.rows : [];
    const total = (e) => pct(rowsOf(e).reduce((s, r) => s + (+r.correct || 0), 0), rowsOf(e).reduce((s, r) => s + (+r.total || 0), 0));
    const comparable = (a, b) => {
      const norm = (v) => String(v || '').trim().toLocaleLowerCase('pt-BR');
      const scope = (e) => rowsOf(e).map((r) => norm(r.subject)).sort().join('|');
      const yearA = Number(a.sourceYear), yearB = Number(b.sourceYear);
      const yearValid = (year) => Number.isInteger(year) && year >= 1900 && year <= 2100;
      return !!(a.examType && a.phase && yearValid(yearA) && b.examType && b.phase && yearValid(yearB)
        && norm(a.examType) === norm(b.examType) && norm(a.phase) === norm(b.phase)
        && yearA === yearB
        && scope(a) && scope(a) === scope(b));
    };
    const list = exams.length === 0
      ? emptyState('target', 'Nenhum simulado ainda', 'Registre a prova, fase, matérias e acertos. O tempo é opcional e pode ser anotado depois da prova.', button('Registrar simulado', 'plus', 'modal', { modal: 'mock' }))
      : cardList(exams.map((e, i) => {
        const previous = exams.slice(i + 1).find((x) => comparable(e, x));
        const d = previous ? total(e) - total(previous) : null;
        const unknown = !previous && exams.slice(i + 1).length > 0;
        return logCard({
          main: cardMain({
            meta: [`<span class="error-badge error-badge-violet">${total(e)}%</span>`, d === null ? (unknown ? '<span class="log-card-subject">comparabilidade desconhecida</span>' : '') : `<span class="log-card-subject">${d >= 0 ? '+' : ''}${d} pp vs. ${esc(previous.name)}</span>`],
            title: e.name,
            detail: [e.date, e.examType, e.phase, e.sourceYear ? `prova ${e.sourceYear}` : '']
              .concat(rowsOf(e).map((r) => `${r.subject} ${pct(r.correct, r.total)}% (${r.correct}/${r.total})${Array.isArray(r.missedTopics) && r.missedTopics.length ? ` · revisar: ${r.missedTopics.join(', ')}` : ''}`))
              .concat(e.minutes ? [e.minutes + ' min'] : []).filter(Boolean).join(' · '),
          }),
          actions: [chip('Excluir', 'trash', 'remove', { col: 'mockExams', id: e.id, confirm: 'Excluir este simulado?' }, 'danger')],
        });
      }));
    return `<div class="screen">
      ${screenHeader('Simulados', 'Registre prova, ano, fase, escopo e resultados. Só registros identificados com o mesmo ano e cobertura são comparados.',
        button('Registrar simulado', 'plus', 'modal', { modal: 'mock' })
        + (activeSession ? '' : button('Iniciar cronometrada', 'clock', 'modal', { modal: 'mockStart' }, 'card-outline')))}
      ${active}
      ${list}
    </div>`;
  }

  // ---------- METAS / OBJETIVOS ----------
  function goalCard(goal) {
    const target = Number(goal.targetValue);
    const current = Number(goal.currentValue) || 0;
    const measurable = Number.isFinite(target) && target > 0;
    const percent = measurable ? Math.max(0, Math.min(100, Math.round((current / target) * 100))) : null;
    const dueDate = goal.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(goal.targetDate)
      ? (() => { const [y, m, d] = goal.targetDate.split('-').map(Number); return new Date(y, m - 1, d).getTime(); })() : 0;
    const daysLeft = dueDate ? SC.calendarDayDiff(dueDate, Date.now()) : null;
    const dueLabel = !dueDate ? '' : daysLeft < 0 ? `Atrasada ${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'dia' : 'dias'}`
      : daysLeft === 0 ? 'Prazo hoje' : `Prazo em ${daysLeft} ${daysLeft === 1 ? 'dia' : 'dias'}`;
    const status = goal.status || 'active';
    const progress = measurable ? `
      <div class="goal-progress-label"><span>${esc(current)} / ${esc(target)}${goal.unit ? ` ${esc(goal.unit)}` : ''}</span><strong>${percent}%</strong></div>
      <div class="progress-track" role="progressbar" aria-label="Progresso: ${esc(goal.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><div class="progress-fill" style="width:${percent}%"></div></div>`
      : '';
    const actions = status === 'completed'
      ? `<button type="button" class="btn-chip" data-action="patch" data-col="goals" data-id="${esc(goal.id)}" data-set='{"status":"active","completedAt":null}'>Reabrir</button>`
      : `${status === 'active' ? `<button type="button" class="btn-chip" data-action="complete-goal" data-id="${esc(goal.id)}">Concluir</button><button type="button" class="btn-chip" data-action="patch" data-col="goals" data-id="${esc(goal.id)}" data-set='{"status":"paused"}'>Pausar</button>`
        : `<button type="button" class="btn-chip" data-action="patch" data-col="goals" data-id="${esc(goal.id)}" data-set='{"status":"active"}'>Retomar</button>`}
        <button type="button" class="btn-chip" data-action="modal" data-modal="goal" data-id="${esc(goal.id)}">Editar</button>
        <button type="button" class="btn-chip btn-chip-danger" data-action="remove" data-col="goals" data-id="${esc(goal.id)}" data-confirm="Excluir esta meta e seu progresso?">Excluir</button>`;
    return `<article class="card goal-card goal-${esc(status)}">
      <div class="goal-card-head"><div><h3>${esc(goal.title)}</h3>${goal.subject ? `<span class="log-card-subject">${esc(goal.subject)}</span>` : ''}${dueLabel ? `<span class="goal-deadline${daysLeft < 0 && status === 'active' ? ' is-overdue' : ''}">${esc(dueLabel)}${dueDate ? ` · ${formatDate(dueDate)}` : ''}</span>` : ''}</div><span class="goal-status">${status === 'completed' ? 'Concluída' : status === 'paused' ? 'Pausada' : 'Em andamento'}</span></div>
      ${goal.description ? `<p>${esc(goal.description)}</p>` : ''}${progress}
      <div class="goal-actions">${actions}</div>
    </article>`;
  }

  function goalsScreen() {
    const active = (state.goals || []).filter((goal) => (goal.status || 'active') === 'active');
    const paused = (state.goals || []).filter((goal) => goal.status === 'paused');
    const completed = (state.goals || []).filter((goal) => goal.status === 'completed');
    const byDeadline = (a, b) => String(a.targetDate || '9999-12-31').localeCompare(String(b.targetDate || '9999-12-31'));
    active.sort(byDeadline); paused.sort(byDeadline); completed.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    return `<div class="screen">
      ${screenHeader('Metas e objetivos', 'Defina um resultado, um prazo e acompanhe seu progresso.', button('Nova meta', 'plus', 'modal', { modal: 'goal' }))}
      ${active.length ? `<section class="section"><div class="section-header"><h3>Em andamento (${active.length})</h3></div><div class="goal-list">${active.map(goalCard).join('')}</div></section>`
        : emptyState('target', 'Nenhuma meta em andamento', 'Crie uma meta de estudo, defina um prazo ou acompanhe um objetivo mensurável.', button('Criar primeira meta', 'plus', 'modal', { modal: 'goal' }))}
      ${paused.length ? `<section class="section"><div class="section-header"><h3>Pausadas (${paused.length})</h3></div><div class="goal-list">${paused.map(goalCard).join('')}</div></section>` : ''}
      ${completed.length ? `<section class="section"><details class="goal-completed"><summary>Concluídas (${completed.length})</summary><div class="goal-list">${completed.map(goalCard).join('')}</div></details></section>` : ''}
      <aside class="goal-parkinson" role="note"><strong>Lembrete — Lei de Parkinson:</strong> o trabalho pode ocupar todo o prazo disponível. Escolha um limite realista e suficiente; encurtá-lo demais pode prejudicar a qualidade.</aside>
    </div>`;
  }

  SC.screens.dashboard = { label: 'Study Cycle', icon: 'layoutDashboard', render: dashboardScreen };
  SC.screens['study-log'] = { label: 'Study Log', icon: 'bookMarked', render: studyLogScreen };
  SC.screens['question-review'] = { label: 'Revisão', icon: 'repeat', render: reviewScreen };
  SC.screens.mocks = { label: 'Simulados', icon: 'target', render: mockScreen };
  SC.screens.goals = { label: 'Metas', icon: 'checkCircle', render: goalsScreen };

  Object.assign(SC, { plural, STUDY_CATEGORIES, CATEGORY_LABEL, CATEGORY_ICON, scoreText, studyLogCard, pendingReviewCards });
})();
