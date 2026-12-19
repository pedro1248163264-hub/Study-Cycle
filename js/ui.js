/* =========================================================
   Study Cycle — peças de interface reutilizáveis

   Tudo que se repetia entre telas/modais mora aqui: botões, cartões,
   barra de filtros, abas, estados vazios, campos de formulário e a
   "cola" dos formulários (validação + salvar). Telas e modais só
   compõem essas peças.

   Registros (cada tela/modal novo é UMA entrada, sem if/switch):
     SC.screens[chave] = { label, icon, render(d) -> html }
     SC.modals[nome]   = (m, d) -> { title, body, wire?() } | null
     SC.actions[nome]  = (el, evento) => ...   (data-action="nome")
   ========================================================= */
(function () {
  'use strict';
  const SC = window.SC;
  const { state, esc, saveState } = SC;

  SC.screens = {};
  SC.modals = {};
  SC.actions = {};

  // ---------- ÍCONES / BOTÕES ----------
  // Nome de ícone desconhecido (dado antigo ou digitação) não pode derrubar a tela.
  const icon = (name, small) => {
    const svg = ICONS[name] || ICONS.helpCircle || '';
    return small ? svg.replace('class="icon"', 'class="icon icon-sm"') : svg;
  };

  // { a: 1, b: 'x' } -> ' data-a="1" data-b="x"'
  const dataAttrs = (o) => Object.keys(o || {})
    .filter((k) => o[k] != null && o[k] !== false)
    .map((k) => ` data-${k}="${esc(o[k])}"`).join('');

  // Botão pequeno de cartão. variant: '' | 'success' | 'danger'.
  const chip = (label, iconName, action, data, variant) =>
    `<button type="button" class="btn-chip${variant ? ' btn-chip-' + variant : ''}" data-action="${action}"${dataAttrs(data)}>${iconName ? icon(iconName, true) : ''}${label}</button>`;

  // Botão grande. kind: 'primary' | 'card-outline'.
  const button = (label, iconName, action, data, kind) =>
    `<button type="button" class="btn btn-${kind || 'primary'}" data-action="${action}"${dataAttrs(data)}>${iconName ? icon(iconName, true) : ''}${label}</button>`;

  // ---------- BLOCOS DE TELA ----------
  const screenHeader = (title, subtitle, actionHtml) => `
    <div class="screen-header">
      <div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div>
      ${actionHtml ? `<div class="screen-actions">${actionHtml}</div>` : ''}
    </div>`;

  const emptyState = (iconName, title, text, actionHtml, style) => `
    <div class="empty-state-block${iconName === 'checkCircle' ? ' is-done' : ''}"${style ? ` style="${style}"` : ''}>
      ${icon(iconName)}
      <h3>${esc(title)}</h3>
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${actionHtml || ''}
    </div>`;

  // Abas. items: [{ key, label, count? }]; `uiKey` é o campo de state.ui que guarda a aba.
  const tabs = (uiKey, items) => `
    <div class="sub-tabs">${items.map((t) => `
      <button type="button" class="sub-tab${state.ui[uiKey] === t.key ? ' active' : ''}" aria-pressed="${state.ui[uiKey] === t.key}" data-action="set" data-key="${uiKey}" data-value="${t.key}">
        ${esc(t.label)}${t.count != null ? ` <span class="sub-tab-count">${t.count}</span>` : ''}
      </button>`).join('')}
    </div>`;

  // Cartão de lista. `main` é o miolo; `actions` a lista de botões.
  const logCard = ({ cls = '', thumb, thumbAlt = '', main, mainCls = 'log-card-main', actions = [] }) => `
    <div class="log-card${cls ? ' ' + cls : ''}">
      ${thumb ? `<img class="log-card-thumb" src="${thumb}" alt="${esc(thumbAlt)}">` : ''}
      <div class="${mainCls}">${main}</div>
      <div class="log-card-actions">${actions.join('')}</div>
    </div>`;

  // Miolo padrão: linha de etiquetas, título e detalhe.
  const cardMain = ({ meta = [], title, detail }) => `
    <div class="log-card-meta">${meta.join('')}</div>
    <p class="log-card-name">${esc(title)}</p>
    ${detail ? `<p class="log-card-detail">${esc(detail)}</p>` : ''}`;

  const cardList = (cards) => `<div class="list-cards">${cards.join('')}</div>`;

  // ---------- FILTROS ----------
  // Matérias cadastradas + as que aparecem nos itens, em ordem alfabética.
  const subjectFilterOptions = (items) =>
    Array.from(new Set(state.subjects.map((s) => s.name).concat(items.map((i) => i.subject).filter(Boolean))))
      .sort((a, b) => String(a).localeCompare(String(b)));

  // Aplica os filtros do grupo: o nome de cada filtro é o campo do item.
  const applyFilters = (list, group) => {
    const f = state.ui.filters[group];
    return list.filter((x) => Object.keys(f).every((k) => !f[k] || x[k] === f[k]));
  };

  // selects: [{ field, all, options: [[valor, rótulo], ...] }]
  function filterBar(group, selects, shownCount) {
    const f = state.ui.filters[group];
    const active = Object.keys(f).some((k) => f[k]);
    return `
      <details class="filter-panel" data-filter-panel="${group}"${active ? ' open' : ''}>
        <summary>Filtrar:</summary>
        <div class="filter-bar">
        ${selects.map((s) => `
          <div class="filter-select-wrap">
            <select class="filter-select" aria-label="${esc(s.all)}" data-filter="${group}.${s.field}">
              <option value="">${esc(s.all)}</option>
              ${s.options.map(([v, label]) => `<option value="${esc(v)}"${f[s.field] === v ? ' selected' : ''}>${esc(label)}</option>`).join('')}
            </select>
            ${icon('chevronDown')}
          </div>`).join('')}
        ${active ? `<button type="button" class="filter-clear" data-action="clear-filters" data-group="${group}">${icon('x')}Limpar</button>` : ''}
        ${active && shownCount != null ? `<span class="filter-result-count">${shownCount} ${shownCount === 1 ? 'resultado' : 'resultados'}</span>` : ''}
        </div>
      </details>`;
  }

  // Selo "Atrasada 2d" / "Hoje" / "Em 3d".
  function dueBadge(nextReviewAt) {
    if (!nextReviewAt) return '';
    const diff = SC.calendarDayDiff(nextReviewAt, Date.now());
    if (diff < 0) return `<span class="due-badge due-badge-overdue">${icon('flame')}Atrasada ${Math.abs(diff)}d</span>`;
    if (diff === 0) return `<span class="due-badge due-badge-today">${icon('flame')}Hoje</span>`;
    return `<span class="due-badge due-badge-upcoming">${icon('clock')}Em ${diff}d</span>`;
  }

  // ---------- CAMPOS DE FORMULÁRIO ----------
  // Cada campo tem `name`; o formulário inteiro é lido de uma vez (readForm).

  // bare: devolve só label + campo (sem a <div class="field"> em volta).
  function inputField({ name, label, value = '', placeholder = '', type = 'text', rows, bold, help, attrs = '', bare }) {
    const id = 'f-' + name;
    const control = rows
      ? `<textarea id="${id}" name="${name}" class="textarea-input" rows="${rows}" placeholder="${esc(placeholder)}" ${attrs}>${esc(value)}</textarea>`
      : `<input id="${id}" name="${name}" class="text-input${bold ? ' font-medium' : ''}" type="${type}" placeholder="${esc(placeholder)}" value="${esc(value)}" ${attrs}>`;
    const inner = `<label for="${id}">${esc(label)}</label>${control}${help ? `<p class="field-help">${esc(help)}</p>` : ''}`;
    return bare ? inner : `<div class="field">${inner}</div>`;
  }

  // options: [[valor, rótulo], ...]
  const selectControl = (name, options, value, extra = '') => `
    <div class="select-wrap">
      <select id="f-${name}" name="${name}" class="select-input" ${extra}>
        ${options.map(([v, label]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(label)}</option>`).join('')}
      </select>
      <span class="select-chevron">${icon('chevronDown')}</span>
    </div>`;

  const selectField = ({ name, label, options, value }) =>
    `<div class="field"><label for="f-${name}">${esc(label)}</label>${selectControl(name, options, value)}</div>`;

  // Escolha de matéria (usada em 5 modais).
  //   none:   texto da opção "sem matéria" (omite a opção se não vier)
  //   custom: permite "Outra (digitar)" — o valor lido já vem resolvido.
  function subjectField({ name = 'subject', label = 'Matéria', value = '', none, custom }) {
    const names = state.subjects.map((s) => s.name);
    const known = names.includes(value);
    const opts = (none != null ? [['', none]] : []).concat(names.map((n) => [n, n]));
    if (value && !known && !custom) opts.push([value, value]);
    if (custom) opts.push(['__custom__', 'Outra (digitar)']);
    const isCustom = !!custom && !!value && !known;
    return `
      <div class="field">
        <label for="f-${name}">${esc(label)}</label>
        ${selectControl(name, opts, isCustom ? '__custom__' : value, custom ? 'data-custom' : '')}
        ${custom ? `<input name="${name}Custom" class="text-input font-medium subject-custom" style="${isCustom ? '' : 'display:none'}" type="text" placeholder="Nome da matéria" value="${isCustom ? esc(value) : ''}">` : ''}
      </div>`;
  }

  // Grupo de botões que grava num <input hidden name=...>.
  //   cumulative: marca todos até o escolhido (notas 1-5); senão só o escolhido.
  function choice({ name, value, options, wrapCls, btnCls, cumulative }) {
    return `
      <input type="hidden" name="${name}" value="${esc(value)}">
      <div class="${wrapCls}">${options.map(([v, html]) => {
        const on = cumulative ? +v <= +value : String(v) === String(value);
        return `<button type="button" class="${btnCls}${on ? ' active' : ''}" aria-pressed="${String(v) === String(value)}" data-choice="${name}" data-value="${esc(v)}"${cumulative ? ' data-cum="1"' : ''}>${html}</button>`;
      }).join('')}</div>`;
  }

  const ratingRow = (name, label, value, low, high) => `
    <div class="rating-row">
      <div class="rating-row-label"><span>${esc(label)}</span></div>
      <div class="rating-row-scale">
        <span class="rating-endpoint low">${esc(low)}</span>
        ${choice({ name, value, options: [1, 2, 3, 4, 5].map((i) => [i, i]), wrapCls: 'rating-buttons', btnCls: 'rating-btn', cumulative: true })}
        <span class="rating-endpoint">${esc(high)}</span>
      </div>
    </div>`;

  // Rodapé padrão dos formulários: caixa de erros + botões.
  //   cancel: mostra "Cancelar"; del: rótulo do botão Excluir (opcional).
  //   saveCls 'btn-primary-block...': botão único de largura total, sem a barra de ações.
  const formActions = ({ save, cancel = true, del, saveCls = 'btn-save-flex' }) => /btn-primary-block/.test(saveCls) ? `
    <div data-error></div>
    <button type="button" class="${saveCls}" data-save disabled>${esc(save)}</button>` : `
    <div data-error></div>
    <div class="modal-form-actions">
      ${del ? `<button type="button" class="btn-delete" data-delete>${esc(del)}</button>` : ''}
      ${cancel ? '<button type="button" class="btn-secondary-block" data-action="close-modal">Cancelar</button>' : ''}
      <button type="button" class="${saveCls}" data-save disabled>${esc(save)}</button>
    </div>`;

  const errorBox = (msg) => `<div class="error-box" role="alert" aria-live="assertive"><p>${esc(msg)}</p></div>`;

  // Lê todos os campos [name] do formulário (texto já aparado). Selects com
  // "Outra (digitar)" devolvem o texto digitado.
  function readForm(root) {
    const v = {};
    root.querySelectorAll('[name]').forEach((el) => {
      if (/Custom$/.test(el.name)) return;
      v[el.name] = el.value.trim();
      if (el.value === '__custom__') {
        const c = root.querySelector(`[name="${el.name}Custom"]`);
        v[el.name] = c ? c.value.trim() : '';
      }
    });
    return v;
  }

  // Liga um formulário de modal:
  //   validate(valores) -> true (ok) | false (desabilita sem avisar) |
  //                        texto/lista de textos (desabilita e mostra o aviso)
  //   onSave(valores), onDelete() opcional.
  // Cuida sozinho de: habilitar/desabilitar Salvar, campo "Outra (digitar)",
  // botões de escolha (notas, categorias, horas) e campos condicionais
  // (data-when="campo=valor").
  function bindForm({ validate, onSave, onDelete }) {
    const root = document.querySelector('.modal-body');
    const saveBtn = root.querySelector('[data-save]');
    const errBox = root.querySelector('[data-error]');
    let validationShown = false;

    function sync() {
      root.querySelectorAll('select[data-custom]').forEach((sel) => {
        const c = root.querySelector(`[name="${sel.name}Custom"]`);
        if (c) c.style.display = sel.value === '__custom__' ? '' : 'none';
      });
      const v = readForm(root);
      root.querySelectorAll('[data-when]').forEach((el) => {
        const [k, val] = el.dataset.when.split('=');
        el.style.display = v[k] === val ? '' : 'none';
      });
      const res = validate ? validate(v) : true;
      const msgs = res === true || res === false ? [] : [].concat(res);
      if (msgs.length) { errBox.innerHTML = errorBox(msgs.join(' ')); validationShown = true; }
      else if (validationShown) { errBox.innerHTML = ''; validationShown = false; }
      saveBtn.disabled = res !== true;
    }

    root.addEventListener('input', sync);
    root.addEventListener('change', sync);
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-choice]');
      if (!b) return;
      const name = b.dataset.choice;
      const value = b.dataset.value;
      root.querySelector(`input[name="${name}"]`).value = value;
      root.querySelectorAll(`[data-choice="${name}"]`).forEach((x) => {
        x.classList.toggle('active', x.dataset.cum ? +x.dataset.value <= +value : x.dataset.value === value);
        x.setAttribute('aria-pressed', String(x.dataset.value === value));
      });
      sync();
    });
    saveBtn.addEventListener('click', () => { const v = readForm(root); if (!saveBtn.disabled) onSave(v); });
    const del = root.querySelector('[data-delete]');
    if (del && onDelete) del.addEventListener('click', onDelete);
    sync();
    // Erros de fora da validação (senha, PDF, imagem) também precisam ser
    // limpos na próxima sincronização: manter a flag evitava erro "preso".
    return { root, sync, showError: (msg) => { errBox.innerHTML = msg ? errorBox(msg) : ''; validationShown = !!msg; } };
  }

  // ---------- MODAL ----------
  const modalShell = (title, body, wide, panel) => `
    <div class="modal-overlay">
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal${wide ? ' modal-wide' : ''}${wide === 'xl' ? ' modal-xl' : ''}${panel ? ' settings-panel' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-header">
          <h2>${esc(title)}</h2>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="Fechar">${icon('x')}</button>
        </div>
        <div class="modal-body">${body}</div>
      </div>
    </div>`;

  // Abre um modal. `props` ficam em state.modal (ex.: { id } para editar).
  let lastFocused = null;
  function openModal(name, props) {
    const active = document.activeElement;
    const root = document.getElementById('modal-root');
    if (active && root && !root.contains(active)) lastFocused = active;
    state.modal = Object.assign({ name }, props);
    render({ modalOnly: true });
  }
  const closeModal = () => { state.modal = null; render({ modalOnly: true }); };

  // Aplica uma alteração e fecha o modal: o fim de quase todo "Salvar".
  function commit(mutate) {
    const inQueue = state.modal && state.modal.queue; // modal aberto por "Começar revisões"
    mutate();
    state.modal = null;
    saveState();
    if (inQueue) { nextInQueue(); return; }
    render();
  }

  // Modo fila: ao terminar uma revisão, abre a próxima vencida; sem pendência, avisa e fecha.
  // queueDone evita voltar a um item já aberto nesta rodada (ex.: fechar e continuar depois).
  function nextInQueue() {
    const next = (state.ui.queuePlan || []).find((x) => !state.ui.queueDone.includes(`${x.kind}:${x.id}:${x.key || ''}`));
    if (!next) { state.ui.queuePlan = []; render(); toast('Revisões selecionadas concluídas ✔'); return; }
    state.ui.queueDone.push(`${next.kind}:${next.id}:${next.key || ''}`);
    openModal(next.kind === 'list' ? 'listRedo' : 'redo', { id: next.id, key: next.key, queue: true });
  }
  function startQueue(continueAll) {
    state.ui.queueDone = [];
    state.ui.queuePlan = SC.reviewPlan(state, Date.now(), !!continueAll).selected;
    nextInQueue();
  }

  // Aviso curto na base da tela.
  function toast(msg) {
    let root = document.getElementById('toast-root');
    if (!root) { root = document.createElement('div'); root.id = 'toast-root'; document.body.appendChild(root); }
    clearTimeout(toast.t);
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    root.innerHTML = `<div class="toast"><span>${esc(msg)}</span></div>`;
    toast.t = setTimeout(() => { root.innerHTML = ''; }, 6000);
  }

  // ---------- CICLO DE VIDA DO MODAL ----------
  // wire() costuma registrar listeners no document (paste, upload etc.). Sem
  // isso, trocar de modal deixava ouvintes presos apontando para o DOM antigo.
  let modalCleanups = [];
  const onModalCleanup = (fn) => { if (typeof fn === 'function') modalCleanups.push(fn); };
  function cleanupModal() {
    const fns = modalCleanups;
    modalCleanups = [];
    fns.forEach((fn) => { try { fn(); } catch (e) { /* melhor esforço */ } });
  }

  // ---------- RENDER ----------
  function applyTheme() {
    document.documentElement.classList.toggle('dark', state.isDark);
    document.querySelector('.header [data-action="theme"]').setAttribute('aria-pressed', String(state.isDark));
    document.querySelectorAll('.theme-option').forEach((el) => {
      el.setAttribute('aria-pressed', String((el.dataset.theme === 'dark') === state.isDark));
    });
    document.querySelector('meta[name="theme-color"]').content = state.isDark ? '#15131C' : '#F6F5FA';
    // Espelho síncrono para o <head> aplicar o tema antes da 1ª pintura.
    try { localStorage.setItem('sc-dark', state.isDark ? '1' : '0'); } catch (e) { /* ignora */ }
  }

  // render({ screenOnly }) / render({ modalOnly }) evitam recriar o que não
  // mudou — importante porque remontar o modal reinicia wire(), PDF e uploads.
  function render(opts) {
    opts = opts || {};
    const d = SC.getDerived(state); // calculado uma vez por redesenho
    if (!opts.modalOnly) {
      const focused = document.activeElement;
      const focusData = focused && focused.dataset;
      const keys = Object.keys(SC.screens);
      if (!SC.screens[state.ui.screen]) state.ui.screen = keys[0];

      document.getElementById('nav-tabs').innerHTML = keys.map((k) => `
        <button type="button" class="nav-tab${state.ui.screen === k ? ' active' : ''}"${state.ui.screen === k ? ' aria-current="page"' : ''} data-action="set" data-key="screen" data-value="${k}">
          ${icon(SC.screens[k].icon)}<span class="nav-label">${esc(SC.screens[k].label)}</span>
        </button>`).join('');
      SC.renderSyncStatus();
      document.getElementById('screen').innerHTML = SC.screens[state.ui.screen].render(d);
      if (focusData && !focused.isConnected) {
        const candidates = document.querySelectorAll('[data-key][data-value], [data-filter], [data-filter-panel] > summary');
        const replacement = Array.from(candidates).find((el) =>
          (focusData.key && el.dataset.key === focusData.key && el.dataset.value === focusData.value)
          || (focusData.filter && el.dataset.filter === focusData.filter)
          || (focusData.group && el.parentElement.dataset.filterPanel === focusData.group));
        if (replacement) {
          if (focusData.filter) replacement.closest('details').open = true;
          replacement.focus({ preventScroll: true });
        }
      }
    }
    if (!opts.screenOnly) {
      const root = document.getElementById('modal-root');
      cleanupModal();
      const m = state.modal;
      const spec = m && SC.modals[m.name] ? SC.modals[m.name](m, d) : null;
      if (!spec) {
        state.modal = null;
        root.innerHTML = '';
        document.getElementById('screen').inert = false;
        document.querySelector('.header').inert = false;
        if (lastFocused) (lastFocused.isConnected ? lastFocused : document.querySelector('.nav-tab.active'))?.focus();
        lastFocused = null;
        return;
      }
      document.getElementById('screen').inert = true;
      document.querySelector('.header').inert = true;
      root.innerHTML = modalShell(spec.title, spec.body, spec.wide, m.name === 'settings');
      if (spec.wire) spec.wire();

      // Foco inicial no campo do formulário + Tab preso dentro do diálogo.
      const dialog = root.querySelector('.modal');
      if (dialog) {
        const focusables = () => Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, a[href], [tabindex]:not([tabindex="-1"])'))
          .filter((el) => el.getClientRects().length > 0);
        const items = focusables();
        const field = items.find((el) => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName));
        if (m.name === 'settings' && items[0]) items[0].focus({ preventScroll: true });
        else if (field || items[0]) (field || items[0]).focus();
        else { dialog.tabIndex = -1; dialog.focus(); }
        const trap = (e) => {
          if (e.key !== 'Tab') return;
          const list = focusables();
          if (!list.length) { e.preventDefault(); return; }
          const first = list[0], last = list[list.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        };
        dialog.addEventListener('keydown', trap);
        onModalCleanup(() => dialog.removeEventListener('keydown', trap));
      }
    }
  }

  Object.assign(SC, {
    icon, chip, button, screenHeader, emptyState, tabs, logCard, cardMain, cardList,
    subjectFilterOptions, applyFilters, filterBar, dueBadge,
    inputField, selectControl, selectField, subjectField, choice, ratingRow, formActions, errorBox,
    bindForm, openModal, closeModal, commit, applyTheme, render, toast, startQueue, onModalCleanup,
  });
})();
