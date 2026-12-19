/* =========================================================
   Study Cycle — modais
   Cada modal é uma entrada em SC.modals: (m, d) => { title, body, wire }.
     m = state.modal ({ name, id?, ...dados do botão })
     d = dados derivados do ciclo
   Para abrir um modal a partir de qualquer botão:
     data-action="modal" data-modal="nome" data-id="..." (+ outros data-*)
   ========================================================= */
(function () {
  'use strict';
  const SC = window.SC;
  const { state, esc, uid, col, icon, inputField, selectField, subjectField, choice, ratingRow,
    formActions, bindForm, commit, closeModal, emptyState, button, cardList, studyLogCard, plural } = Object.assign({}, SC);

  const int = (v, fallback) => parseInt(v, 10) || fallback || 0;
  const pick = (obj, keys) => keys.reduce((o, k) => { o[k] = obj[k]; return o; }, {});

  // ---------- SINCRONIZAÇÃO (senha) ----------
  SC.modals.sync = () => ({
    title: 'Sincronização',
    body: `
      <p class="field-help" data-intro>Verificando…</p>
      ${inputField({ name: 'code', label: 'Senha de sincronização', type: 'password', placeholder: 'Digite sua senha', attrs: 'autocomplete="off"' })}
      ${formActions({ save: 'Verificando…', cancel: false, saveCls: 'btn-primary-block' })}`,
    wire() {
      const root = document.querySelector('.modal-body');
      const intro = root.querySelector('[data-intro]');
      const btn = root.querySelector('[data-save]');
      let mode = 'checking'; // 'create' | 'enter'

      const form = bindForm({
        validate: (v) => mode !== 'checking' && !!v.code,
        onSave(v) {
          const proceed = () => {
            SC.sync.setCode(v.code);
            state.modal = null;
            SC.render();
            SC.performSync(v.code);
          };
          btn.disabled = true;
          // Se outro aparelho acabou de registrar a senha, tenta usá-la assim
          // mesmo; se estiver errada, performSync reabre este modal com aviso.
          if (mode === 'create') SC.sync.claimCode(v.code).then(proceed).catch(proceed);
          else proceed();
        },
      });
      if (state.sync.error) { form.showError(state.sync.error); state.sync.error = null; }

      const ready = (exists, text) => {
        mode = exists ? 'enter' : 'create';
        intro.textContent = text;
        btn.textContent = exists ? 'Sincronizar' : 'Criar senha e sincronizar';
        form.sync();
      };
      SC.sync.codeExists()
        .then((exists) => ready(exists, exists
          ? 'Digite a senha de sincronização que você configurou antes neste ou em outro aparelho.'
          : 'Ainda não há uma senha configurada. Escolha uma agora — você vai digitar a mesma nos seus outros aparelhos.'))
        .catch(() => ready(true, 'Não foi possível verificar (sem internet?). Se você já tem uma senha, digite-a abaixo.'));

      const input = root.querySelector('[name="code"]');
      input.focus();
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); });
    },
  });

  // ---------- CONFIGURAÇÕES DO CICLO ----------
  // [campo, rótulo, mín, máx, ajuda]
  const SETTINGS_FIELDS = [
    ['weeklyHours', 'Horas disponíveis por semana', 1, 168, 'Orçamento semanal do ciclo atual. O ciclo é reiniciado manualmente.'],
    ['minHoursPerSubject', 'Mínimo de horas por matéria', 1, 20],
    ['streakHours', 'Horas seguidas por matéria', 1, 12, 'Quantas horas seguidas o ciclo tenta manter na mesma matéria antes de trocar. Use 1 para nunca repetir a matéria em seguida.'],
    ['windowHours', 'Faixa de horas (diversidade)', 0, 48, 'Opcional. Dentro de uma faixa de X horas seguidas, limita quantas matérias diferentes podem aparecer. Deixe 0 para desativar.'],
    ['maxSubjectsPerWindow', 'Máx. de matérias diferentes na faixa', 0, 20, 'Ex.: faixa de 6 horas com no máximo 2 matérias diferentes. Deixe 0 para desativar.'],
    ['dailyAvailableMinutes', 'Tempo total disponível por dia (minutos)', 15, 960, 'Orçamento para todo o estudo no dia. A tela Hoje respeita este total.'],
    ['dailyContentMinutes', 'Reservar para avançar conteúdo (minutos)', 0, 960, 'Este tempo fica protegido para estudar material novo; a revisão usa apenas o restante.'],
    ['dailyReviewMinutes', 'Orçamento diário para revisão (minutos)', 5, 480, 'A tela Hoje seleciona exercícios até este limite. Atrasos continuam visíveis, sem aumentar a meta de amanhã.'],
    ['reviewMinutesPerItem', 'Estimativa por exercício (minutos)', 1, 60, 'Estimativa inicial ajustável; cada exercício de lista e cada questão contam como uma unidade.'],
  ];

  const settingError = (name) => `<p class="settings-error" id="err-${name}" data-setting-error="${name}" aria-live="polite"></p>`;
  const settingHelp = (help, id) => `<details class="settings-help"><summary>Como funciona</summary><p class="field-help" id="${id}">${esc(help)}</p></details>`;
  const settingsFields = (from, to) => SETTINGS_FIELDS.slice(from, to).map(([name, label, min, max, help]) => `
    <div class="field">
      ${inputField({ name, label, type: 'number', value: state.settings[name], attrs: `min="${min}" max="${max}" aria-describedby="err-${name}"`, bare: true })}
      ${settingError(name)}
      ${help ? settingHelp(help, `help-${name}`) : ''}
    </div>`).join('');

  SC.modals.settings = () => ({
    title: 'Configurações',
    body: `
      <section class="card settings-section">
        <h3 id="theme-title">Aparência</h3>
        <div class="theme-options" role="group" aria-labelledby="theme-title">
          ${[['light', 'Claro'], ['dark', 'Escuro']].map(([theme, label]) => `
            <button type="button" class="theme-option" data-action="theme" data-theme="${theme}" aria-pressed="${(theme === 'dark') === state.isDark}">
              <span class="theme-preview${theme === 'dark' ? ' is-dark' : ''}" aria-hidden="true"></span>${label}
            </button>`).join('')}
        </div>
      </section>
      <section class="card settings-section">
        <h3>Ciclo de estudo</h3>
        <div class="settings-grid">${settingsFields(0, 3)}</div>
        <details class="settings-advanced"><summary>Avançado</summary><div class="settings-grid">${settingsFields(3, 5)}</div></details>
      </section>
      <section class="card settings-section">
        <h3>Dia a dia e revisão</h3>
        <div class="settings-grid">
          ${settingsFields(5, 8)}
          <div class="field settings-wide">
            <label for="f-listPace">Ritmo padrão das listas</label>
            ${SC.selectControl('listPace', Object.keys(SC.LIST_PACES).map((k) => [k, `${SC.LIST_PACES[k].label} — ${SC.LIST_PACES[k].hint}`]), state.settings.listPace, 'aria-describedby="err-listPace"')}
            ${settingError('listPace')}
            ${settingHelp('Errar sempre volta no dia seguinte; o ritmo muda só o espaçamento dos acertos. Cada lista pode ter um ritmo próprio em “Editar lista”.', 'help-listPace')}
          </div>
        </div>
        <details class="settings-advanced"><summary>Avançado</summary><div class="settings-grid">${settingsFields(8, 9)}</div></details>
      </section>
      <section class="card settings-section backup-tools">
        <h3>Dados e backup</h3>
        <p class="field-help">O arquivo inclui os dados e imagens do app. PDFs privados continuam no Supabase.</p>
        <div class="backup-actions">
          <button type="button" class="btn-secondary-block" data-backup-export>Exportar backup JSON</button>
          <button type="button" class="btn-secondary-block" data-action="modal" data-modal="localArchives">Ver cópias locais de segurança</button>
        </div>
        <div class="field"><label for="f-backup-file">Restaurar de um backup JSON</label><input id="f-backup-file" class="text-input" type="file" accept="application/json,.json" aria-describedby="err-backup-file">${settingError('backup-file')}</div>
        <button type="button" class="btn-secondary-block" data-backup-restore disabled>Restaurar backup selecionado</button>
      </section>
      <footer class="settings-footer">${formActions({ save: 'Salvar configurações', cancel: false, saveCls: 'btn-primary-block settings-save' })}</footer>`,
    wire() {
      const n = state.subjects.filter((s) => !s.paused).length;
      const root = document.querySelector('.settings-panel');
      const showFieldError = (name, msg) => {
        const control = root.querySelector(`#f-${name}`);
        const slot = root.querySelector(`[data-setting-error="${name}"]`);
        control.setAttribute('aria-invalid', String(!!msg));
        if (slot.textContent !== msg) slot.textContent = msg;
      };
      bindForm({
        validate(v) {
          const weekly = int(v.weeklyHours), minH = int(v.minHoursPerSubject), streak = int(v.streakHours);
          const win = int(v.windowHours), maxS = int(v.maxSubjectsPerWindow);
          const errors = new Map();
          const add = (name, msg) => errors.set(name, errors.has(name) ? `${errors.get(name)} ${msg}` : msg);
          // Respeita os limites declarados em SETTINGS_FIELDS (min/max dos inputs).
          SETTINGS_FIELDS.forEach(([name, label, min, max]) => {
            const raw = String(v[name] == null ? '' : v[name]).trim();
            if (!raw) return;
            const num = Number(raw);
            if (!Number.isFinite(num) || num < min || num > max) add(name, `${label}: use um valor entre ${min} e ${max}.`);
          });
          if (n * minH > weekly) add('weeklyHours', `Com ${n} matérias ativas e um mínimo de ${minH}h cada, você precisa de pelo menos ${n * minH}h. Aumente o total de horas semanais ou diminua o mínimo.`);
          if (int(v.dailyContentMinutes) > int(v.dailyAvailableMinutes)) add('dailyContentMinutes', 'A reserva para conteúdo não pode superar o tempo total disponível por dia.');
          if (streak < 1) add('streakHours', 'Horas seguidas por matéria precisa ser pelo menos 1.');
          if ((win > 0) !== (maxS > 0)) add(win > 0 ? 'maxSubjectsPerWindow' : 'windowHours', 'Para usar a regra de diversidade, preencha tanto a faixa de horas quanto o número máximo de matérias (ou deixe as duas em 0 para desativar).');
          else if (win > 0 && win <= streak) add('windowHours', 'A faixa de horas precisa ser maior que as horas seguidas por matéria para fazer diferença.');
          if (!SC.LIST_PACES[v.listPace]) add('listPace', 'Ritmo das listas inválido.');
          SETTINGS_FIELDS.forEach(([name]) => showFieldError(name, errors.get(name) || ''));
          showFieldError('listPace', errors.get('listPace') || '');
          return errors.size === 0;
        },
        onSave: (v) => commit(() => {
          const contentMinutesRaw = String(v.dailyContentMinutes == null ? '' : v.dailyContentMinutes).trim();
          state.settings = {
            weeklyHours: int(v.weeklyHours), minHoursPerSubject: int(v.minHoursPerSubject), streakHours: int(v.streakHours, 1),
            windowHours: int(v.windowHours), maxSubjectsPerWindow: int(v.maxSubjectsPerWindow),
            listPace: v.listPace, dailyReviewMinutes: int(v.dailyReviewMinutes, 30),
            dailyAvailableMinutes: int(v.dailyAvailableMinutes, 120), dailyContentMinutes: contentMinutesRaw ? parseInt(contentMinutesRaw, 10) : 60,
            reviewMinutesPerItem: int(v.reviewMinutesPerItem, 3),
          };
        }),
      });
      const file = document.querySelector('[data-backup-restore]');
      const picker = document.getElementById('f-backup-file');
      let parsed = null;
      picker.addEventListener('change', async () => {
        parsed = null;
        file.disabled = true;
        showFieldError('backup-file', '');
        if (!picker.files || !picker.files[0]) return;
        try {
          parsed = JSON.parse(await picker.files[0].text());
          SC.validateBackup(parsed);
          file.disabled = false;
        } catch (err) {
          const msg = err.message || 'Não consegui ler o backup.';
          showFieldError('backup-file', msg);
          SC.toast(msg);
        }
      });
      document.querySelector('[data-backup-export]').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(SC.exportBackup(), null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `study-cycle-backup-${SC.localDateValue()}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      });
      file.addEventListener('click', async () => {
        if (!parsed || !confirm('Substituir os dados deste aparelho pelo backup? Uma cópia atual será arquivada antes da restauração.')) return;
        file.disabled = true;
        try {
          await SC.restoreBackup(parsed);
          state.modal = null;
          SC.applyTheme();
          SC.render();
          SC.toast('Backup restaurado neste aparelho.');
        } catch (err) {
          file.disabled = false;
          SC.toast(err.message || 'Não foi possível restaurar o backup.');
        }
      });
    },
  });

  SC.modals.localArchives = () => ({
    title: 'Cópias locais de segurança',
    body: '<p class="field-help">Estas cópias ficam neste navegador. Antes de recuperar uma delas, o estado atual também será arquivado.</p><div data-local-archives role="status" aria-live="polite">Carregando cópias locais…</div>',
    wire() {
      const box = document.querySelector('[data-local-archives]');
      const labels = {
        'before-schema-migration': 'Antes de migrar os dados locais',
        'before-remote-migration': 'Antes de migrar dados recebidos da nuvem',
        'before-restore': 'Antes de restaurar um arquivo',
        'before-local-recovery': 'Antes de recuperar outra cópia local',
        manual: 'Cópia manual',
      };
      SC.listLocalArchives().then((archives) => {
        if (!box.isConnected) return;
        box.innerHTML = archives.length ? cardList(archives.map((entry) => `
          <article class="card cycle-history-card">
            <h3>${esc(entry.at ? new Date(entry.at).toLocaleString('pt-BR') : 'Data desconhecida')}</h3>
            <p>${esc(labels[entry.reason] || 'Cópia automática local')} · schema ${esc(entry.schemaVersion || 'legado')}</p>
            <button type="button" class="btn-secondary-block" data-action="restore-local-archive" data-archive-key="${esc(entry.key)}">Recuperar esta cópia</button>
          </article>`)) : emptyState('clock', 'Nenhuma cópia local', 'O app cria cópias antes de migrações e restaurações. Exporte um backup JSON para guardar uma cópia fora deste navegador.');
      }).catch((err) => {
        if (box.isConnected) box.innerHTML = `<p class="field-help" role="alert">${esc(err.message || 'Não foi possível carregar as cópias locais.')}</p>`;
      });
    },
  });

  SC.modals.goal = (m) => {
    const goal = m.id ? col.find('goals', m.id) : null;
    if (m.id && !goal) return null;
    const value = (key) => goal && goal[key] != null ? goal[key] : '';
    return {
      title: goal ? 'Editar meta' : 'Nova meta ou objetivo',
      body: `
        ${inputField({ name: 'title', label: 'O que você quer alcançar?', value: value('title'), placeholder: 'ex: Resolver 40 questões de cinemática', attrs: 'maxlength="120"', bold: true })}
        ${inputField({ name: 'description', label: 'Por que essa meta importa? (opcional)', value: value('description'), placeholder: 'Uma nota curta para manter o objetivo claro', rows: 2, attrs: 'maxlength="500"' })}
        ${subjectField({ label: 'Matéria (opcional)', value: value('subject'), none: 'Sem matéria' })}
        ${inputField({ name: 'targetDate', label: 'Prazo (opcional)', type: 'date', value: value('targetDate') })}
        <div class="goal-measure-fields">
          ${inputField({ name: 'currentValue', label: 'Progresso atual (opcional)', type: 'number', value: value('currentValue'), attrs: 'min="0" step="any"', help: 'Deixe em branco para uma meta sem contador numérico.' })}
          ${inputField({ name: 'targetValue', label: 'Alvo numérico (opcional)', type: 'number', value: value('targetValue'), attrs: 'min="0.01" step="any"', help: 'Ex.: 40 questões, 12 capítulos, 20 horas.' })}
          ${inputField({ name: 'unit', label: 'Unidade (opcional)', value: value('unit'), placeholder: 'questões, capítulos, horas', attrs: 'maxlength="40"' })}
        </div>
        ${formActions({ save: goal ? 'Salvar meta' : 'Criar meta' })}`,
      wire: () => bindForm({
        validate(v) {
          if (!v.title.trim()) return 'Escreva o resultado que deseja alcançar.';
          if (v.targetDate) {
            const parts = v.targetDate.split('-').map(Number);
            const date = new Date(parts[0], parts[1] - 1, parts[2]);
            if (parts.length !== 3 || date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return 'Informe uma data de prazo válida.';
          }
          if (v.targetValue && (!Number.isFinite(Number(v.targetValue)) || Number(v.targetValue) <= 0)) return 'O alvo numérico precisa ser maior que zero.';
          if (v.currentValue && (!Number.isFinite(Number(v.currentValue)) || Number(v.currentValue) < 0)) return 'O progresso atual não pode ser negativo.';
          if (v.currentValue && !v.targetValue) return 'Informe também o alvo para acompanhar um progresso numérico.';
          if (v.unit && !v.targetValue) return 'Informe um alvo numérico para usar uma unidade.';
          return true;
        },
        onSave(v) {
          commit(() => {
            const now = Date.now();
            const next = Object.assign({}, goal || {}, {
              id: goal ? goal.id : uid(), title: v.title.trim(), description: v.description.trim(), subject: v.subject,
              targetDate: v.targetDate || null, currentValue: v.targetValue ? Number(v.currentValue || 0) : null,
              targetValue: v.targetValue ? Number(v.targetValue) : null, unit: v.targetValue ? v.unit.trim() : '',
              status: goal ? (goal.status || 'active') : 'active', createdAt: goal ? goal.createdAt : now, updatedAt: now,
            });
            col.put('goals', next);
          });
        },
      }),
    };
  };

  SC.modals.cycleHistory = () => {
    const history = (state.cycleHistory || []).slice().sort((a, b) => b.endedAt - a.endedAt);
    return {
      title: 'Ciclos arquivados',
      body: history.length ? cardList(history.map((cycle) => {
        const bySubject = (cycle.subjects || []).map((s) => `${s.name}: ${s.completedHours}/${s.allocatedHours} h`).join(' · ');
        return `<article class="card cycle-history-card">
          <h3>${SC.formatDate(cycle.startedAt)} – ${SC.formatDate(cycle.endedAt)}</h3>
          <p>${cycle.completedHours || 0}/${cycle.plannedHours || 0} h concluídas</p>
          <p class="field-help">${esc(bySubject || 'Sem divisão por matéria registrada.')}</p>
        </article>`;
      })) : emptyState('clock', 'Nenhum ciclo arquivado', 'Ao reiniciar um ciclo concluído, o resumo por matéria ficará guardado aqui.'),
    };
  };

  // ---------- MATÉRIA (adicionar / editar) ----------
  SC.modals.subject = (m) => {
    const s = m.id ? col.find('subjects', m.id) : null;
    if (m.id && !s) return null;
    const val = (k) => (s ? s[k] : 3);
    return {
      title: s ? 'Editar matéria' : 'Adicionar matéria',
      body: `
        ${inputField({ name: 'name', label: 'Nome da matéria', value: s ? s.name : '', placeholder: 'ex: Matemática', bold: true })}
        <div class="ratings">
          ${ratingRow('difficulty', 'Dificuldade', val('difficulty'), 'Fácil', 'Difícil')}
          ${ratingRow('content', 'Quantidade de conteúdo', val('content'), 'Pouco', 'Muito')}
          ${ratingRow('importance', 'Importância', val('importance'), 'Baixa', 'Alta')}
        </div>
        ${formActions({ save: s ? 'Salvar alterações' : 'Adicionar matéria', cancel: false, del: s ? 'Excluir' : null })}`,
      wire: () => bindForm({
        validate: (v) => v.name.length > 0,
        onSave: (v) => commit(() => {
          const data = { name: v.name, difficulty: int(v.difficulty), content: int(v.content), importance: int(v.importance) };
          if (s) col.patch('subjects', s.id, data);
          else col.put('subjects', Object.assign({ id: uid(), completedHours: 0, colorIndex: state.subjects.length % 8, lastStudiedAt: 0 }, data));
        }),
        onDelete() {
          if (!confirm(`Excluir a matéria "${s.name}"?`)) return;
          commit(() => {
            col.remove('subjects', s.id);
            // Um bloco em andamento apontando para a matéria excluída
            // distorcia a próxima sugestão do ciclo.
            if (state.currentBlock && state.currentBlock.subjectId === s.id) state.currentBlock = null;
          });
        },
      }),
    };
  };

  // ---------- REGISTRAR TEMPO ----------
  SC.modals.logTime = (m, d) => {
    const nextId = d.nextStudy ? d.nextStudy.id : (d.allocatedSubjects[0] ? d.allocatedSubjects[0].id : '');
    return {
      title: 'Registrar tempo de estudo',
      body: `
        ${selectField({
          name: 'subjectId', label: 'Matéria', value: nextId,
          options: d.allocatedSubjects.map((s) => [s.id, `${s.name} (${Math.max(0, s.allocated - s.completedHours)}h restantes)`]),
        })}
        <div class="field">
          <label>Horas estudadas</label>
          ${choice({ name: 'hours', value: 1, options: [[1, '1 h'], [2, '2 hrs'], [3, '3 hrs'], [4, '4 hrs']], wrapCls: 'hours-grid', btnCls: 'hours-btn' })}
        </div>
        ${formActions({ save: 'Adicionar 1 hora', cancel: false, saveCls: 'btn-primary-block log-submit' })}`,
      wire() {
        const saveBtn = document.querySelector('[data-save]');
        bindForm({
          validate(v) {
            saveBtn.textContent = `Adicionar ${v.hours} ${v.hours === '1' ? 'hora' : 'horas'}`;
            return !!v.subjectId;
          },
          onSave: (v) => commit(() => {
            const hours = int(v.hours, 1);
            const stamp = ++state.studyCounter;
            const prev = state.currentBlock;
            // Mesma matéria soma no bloco em andamento; outra matéria começa bloco novo.
            state.currentBlock = { subjectId: v.subjectId, hoursDone: (prev && prev.subjectId === v.subjectId ? (prev.hoursDone || 0) : 0) + hours };
            col.patch('subjects', v.subjectId, (s) => ({ completedHours: s.completedHours + hours, lastStudiedAt: stamp }));
          }),
        });
      },
    };
  };

  // ---------- STUDY LOG (adicionar / editar) ----------
  // Campos de posição de cada categoria (rótulo, dica). Nomes = campos salvos.
  const LOG_FIELDS = {
    Book: [['chapter', 'Capítulo', 'ex: Capítulo 4 — Derivadas'], ['page', 'Página', 'ex: 143']],
    Video: [['episode', 'Episódio', 'ex: 12'], ['timestamp', 'Tempo (min:seg)', 'ex: 12:34']],
    Question: [['exerciseNumber', 'Exercício', 'ex: 27']],
  };
  const ALL_LOG_FIELDS = [].concat(...Object.keys(LOG_FIELDS).map((c) => LOG_FIELDS[c].map((f) => f[0])));

  SC.modals.studyLog = (m) => {
    const log = m.id ? col.find('studyLogs', m.id) : null;
    if (m.id && !log) return null;
    const category = log ? log.category : 'Book';
    return {
      title: log ? 'Editar registro' : 'Adicionar registro',
      body: `
        ${inputField({ name: 'name', label: 'Nome', value: log ? log.name : '', placeholder: 'ex: Análise Matemática — Módulo 2, Aula 17', bold: true })}
        ${subjectField({ label: 'Matéria (opcional)', value: log ? log.subject || '' : m.subject || '', none: 'Nenhuma / Geral' })}
        <div class="field">
          <label>Categoria</label>
          ${choice({
            name: 'category', value: category, wrapCls: 'category-picker', btnCls: 'category-option',
            options: SC.STUDY_CATEGORIES.map((c) => [c, `${icon(SC.CATEGORY_ICON[c])}${esc(SC.CATEGORY_LABEL[c])}`]),
          })}
        </div>
        ${SC.STUDY_CATEGORIES.map((c) => `
          <div class="field category-fields" data-when="category=${c}">
            ${LOG_FIELDS[c].map(([name, label, ph], i) => {
              const f = inputField({ name, label, placeholder: ph, value: log ? log[name] || '' : '', bare: true });
              return i ? `<div class="subfield">${f}</div>` : f;
            }).join('')}
          </div>`).join('')}
        ${formActions({ save: log ? 'Salvar' : 'Adicionar' })}`,
      wire: () => bindForm({
        validate: (v) => v.name.length > 0,
        onSave: (v) => commit(() => {
          // Ao editar, descarta os campos de posição da categoria anterior.
          const base = log ? Object.assign({}, log) : { id: uid(), status: 'active' };
          ALL_LOG_FIELDS.forEach((k) => delete base[k]);
          col.put('studyLogs', Object.assign(base, pick(v, ['name', 'subject', 'category']),
            pick(v, LOG_FIELDS[v.category].map((f) => f[0]))));
        }),
      }),
    };
  };

  SC.modals.studyProgress = (m) => {
    const log = col.find('studyLogs', m.id);
    if (!log || log.status === 'completed') return null;
    return {
      title: 'Registrar sessão de estudo',
      body: `
        <p class="field-help">${esc(log.name)}${log.subject ? ` · ${esc(log.subject)}` : ''}. Salve depois do estudo; navegação e tempo de tela não são medidos.</p>
        ${inputField({ name: 'unit', label: 'Unidade estudada / concluída', value: '', placeholder: 'ex: capítulo 4, aula 12, exercícios 20–25', bold: true })}
        ${inputField({ name: 'position', label: 'Ponto atual (opcional)', value: '', placeholder: 'ex: página 143, 12:34, exercício 26' })}
        ${inputField({ name: 'minutes', label: 'Duração informada em minutos (opcional)', type: 'number', attrs: 'min="1" max="1440"' })}
        ${formActions({ save: 'Salvar sessão' })}`,
      wire: () => bindForm({
        validate(v) {
          if (!v.unit) return false;
          if (v.minutes && (!/^\d+$/.test(v.minutes) || int(v.minutes) < 1 || int(v.minutes) > 1440)) return 'Informe uma duração entre 1 e 1.440 minutos.';
          return true;
        },
        onSave: (v) => commit(() => {
          const at = Date.now();
          const minutes = int(v.minutes, 0) || null;
          const same = String(log.lastUnit || '').trim().toLocaleLowerCase('pt-BR') === v.unit.toLocaleLowerCase('pt-BR')
            && String(log.lastPosition || '').trim().toLocaleLowerCase('pt-BR') === v.position.toLocaleLowerCase('pt-BR');
          state.studySessions = (state.studySessions || []).concat([{
            id: uid(), logId: log.id, subject: log.subject || '', category: log.category,
            unit: v.unit, position: v.position, minutes, startedAt: minutes ? at - minutes * 60000 : null,
            endedAt: at, durationSource: minutes ? 'manual' : null, advanced: !same,
          }]);
          col.patch('studyLogs', log.id, { lastUnit: v.unit, lastPosition: v.position, lastProgressAt: at });
        }),
      }),
    };
  };

  // Aberto ao tocar em "Próxima matéria": os materiais ativos daquela matéria
  // (onde você parou) + o que está pendente de revisão (questões e listas).
  SC.modals.nextMaterial = (m) => {
    const logs = state.studyLogs.filter((l) => l.status === 'active' && l.subject === m.subject);
    const reviews = SC.pendingReviewCards(m.subject);
    return {
      title: m.subject,
      body: logs.length
        ? cardList(logs.map((l) => studyLogCard(l, true)).concat(reviews))
        : emptyState('bookMarked', 'Nenhum material ativo', `Não há registros de Study Log ativos para ${m.subject}.`,
          button('Adicionar registro', 'plus', 'modal', { modal: 'studyLog', subject: m.subject }), 'padding:2rem 1rem;')
          + (reviews.length ? cardList(reviews) : ''),
    };
  };

  // ---------- REVISÃO: LISTA DE EXERCÍCIOS (adicionar / editar) ----------
  const MAX_PDF_MB = 25;
  const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

  const exRow = (r) => {
    r = r || { key: '', ans: '', rev: true };
    return `<div class="ex-row" data-ex-row>
      <input class="text-input ex-key" type="text" data-ex="key" maxlength="6" autocomplete="off" autocapitalize="off" placeholder="Nº" aria-label="Exercício" value="${esc(r.key)}">
      <input class="text-input ex-ans" type="text" data-ex="ans" maxlength="500" autocomplete="off" placeholder="Resposta (gabarito)" aria-label="Resposta do gabarito" value="${esc(r.ans)}">
      <label class="ex-rev"><input type="checkbox" data-ex="rev"${r.rev ? ' checked' : ''}><span>Revisar</span></label>
      <button type="button" class="ex-del" data-ex="del" aria-label="Remover exercício">${icon('x', true)}</button>
    </div>`;
  };
  // "07" => "7", "23A" => "23a"; null se não for número (+ letra opcional).
  const normKey = (t) => { const m = /^\s*(\d+)\s*([a-zA-Z])?\s*$/.exec(t); return m && parseInt(m[1], 10) >= 1 ? parseInt(m[1], 10) + (m[2] || '').toLowerCase() : null; };

  SC.modals.exerciseList = (m) => {
    const l = m.id ? col.find('exerciseLists', m.id) : null;
    if (m.id && !l) return null;
    const id = l ? l.id : uid();
    // Linhas do editor: um exercício por linha (nº, resposta, entra na revisão?).
    // Sem total: o que você cadastra é o que existe, em qualquer ordem e com buracos.
    const scope = l ? SC.listScope(l) : [];
    const ans = l ? SC.visibleAnswers(l) : {};
    const skillMapText = l ? SC.formatSkillMap(l.skillMap, l.subject) : '';
    const rows = Array.from(new Set(scope.concat(Object.keys(ans)))).sort(SC.compareKeys)
      .map((k) => ({ key: k, ans: ans[k] || '', rev: scope.includes(k) }));
    return {
      title: l ? 'Editar lista' : 'Adicionar lista de exercícios',
      body: `
        ${inputField({ name: 'name', label: 'Nome da lista', value: l ? l.name : '', placeholder: 'ex: Lista 3 — Cinemática', bold: true })}
        ${subjectField({ label: 'Matéria (opcional)', value: l ? l.subject || '' : '', none: 'Sem matéria' })}
        ${inputField({ name: 'dailyLimit', label: 'Limite por dia (opcional)', type: 'number', value: l && l.dailyLimit ? l.dailyLimit : '', placeholder: 'padrão: ' + SC.SESSION_MAX, attrs: 'min="1"', help: 'Quantos exercícios desta lista aparecem por dia na revisão. O que passar disso fica para os próximos dias (os errados vêm primeiro).' })}
        ${selectField({
          name: 'pace', label: 'Ritmo de revisão', value: l && l.pace || '',
          options: [['', `Usar padrão (${SC.paceOf(null, state.settings.listPace).label})`]]
            .concat(Object.keys(SC.LIST_PACES).map((k) => [k, `${SC.LIST_PACES[k].label} — ${SC.LIST_PACES[k].hint}`])),
        })}
        <p class="field-help">Errar sempre volta em 1 dia. Afrouxar muda só o tempo dos acertos.</p>
        <div class="field">
          <label>PDF da lista (opcional)</label>
          <div data-pdf-area></div>
          <p class="field-help">Vai direto para a nuvem (precisa de internet e da senha de sincronização) e não fica salvo no aparelho: abre em qualquer um, baixando só na hora de ver. Máx. ${MAX_PDF_MB} MB.</p>
        </div>
        <div class="field">
          <label>Exercícios</label>
          <div class="list-score-add">
            <input class="text-input" type="text" data-ex-quick autocomplete="off" placeholder="ex: 1-5; 7; 9a-c; 1a: 3; 2c: 14">
            <button type="button" class="btn-chip" data-ex-quick-add>Adicionar</button>
          </div>
          <p class="field-help" data-ex-quick-msg role="alert" style="color:#E11D48;display:none"></p>
          <div class="ex-rows" data-ex-rows>${rows.map(exRow).join('')}${exRow()}</div>
          <p class="field-help">No campo acima, cole vários de uma vez: <strong>1-5; 7; 9a-c; 1a: 3; 2c: 14</strong>. O que vem depois dos dois pontos é o gabarito (vai até o ponto e vírgula); <strong>6;</strong> ou <strong>6: ;</strong> cadastra o 6 sem gabarito. Ou preencha linha por linha abaixo: uma linha nova aparece sozinha, a ordem é livre e você pode pular o que não fez. “Revisar” marcado = entra na fila de revisão; desmarcado = guarda só a resposta no gabarito. Respostas com matemática (ex.: <code>1: $\\frac{1}{2}$</code>) são formatadas ao refazer; sem marcação, ficam texto normal.</p>
        </div>
        ${inputField({ name: 'skillMap', label: 'Competência por exercício (opcional)', value: skillMapText, rows: 3, placeholder: '1: Equações quadráticas; 2a: Equações quadráticas', help: 'Vincule manualmente só exercícios que exigem o mesmo procedimento. Sem vínculo, cada exercício continua sendo uma unidade individual.' })}
        ${inputField({ name: 'notes', label: 'Observações (opcional)', value: l ? l.notes || '' : '', rows: 3, placeholder: 'Onde está a lista, página, link…' })}
        ${l ? '' : '<p class="field-help">A lista entra na fila de hoje. Depois de refazê-la, o app pergunta como foi e agenda a próxima vez.</p>'}
        ${formActions({ save: l ? 'Salvar alterações' : 'Adicionar lista' })}`,
      wire() {
        let pending = null;                 // PDF escolhido agora (ainda não gravado)
        let removed = false;                // PDF atual marcado para remoção
        let form;
        const area = document.querySelector('[data-pdf-area]');
        const rowsEl = document.querySelector('[data-ex-rows]');
        const quickEl = document.querySelector('[data-ex-quick]');
        const quickMsg = document.querySelector('[data-ex-quick-msg]');

        // Lê as linhas do editor (a tela é a fonte da verdade).
        function readRows() {
          return Array.from(rowsEl.querySelectorAll('[data-ex-row]')).map((el) => ({
            el,
            raw: el.querySelector('[data-ex="key"]').value.trim(),
            ans: el.querySelector('[data-ex="ans"]').value.trim(),
            rev: el.querySelector('[data-ex="rev"]').checked,
          }));
        }
        // Sempre sobra uma linha em branco no fim: ao digitar nela, outra aparece.
        function ensureBlank() {
          const all = rowsEl.querySelectorAll('[data-ex-row]');
          const last = all[all.length - 1];
          if (!last || last.querySelector('[data-ex="key"]').value.trim()) rowsEl.insertAdjacentHTML('beforeend', exRow());
        }
        // Resultado das linhas: { keys[], answers{}, errors[] }
        function collect() {
          const keys = new Set(), answers = {}, errors = [];
          readRows().forEach((r) => {
            if (!r.raw && !r.ans) return;
            const k = normKey(r.raw);
            if (!k) { errors.push(r.raw ? `“${r.raw}”` : `(sem número, resposta “${r.ans.slice(0, 12)}”)`); return; }
            if (r.rev) keys.add(k);
            if (r.ans) answers[k] = r.ans;
          });
          return { keys: Array.from(keys).sort(SC.compareKeys), answers, errors };
        }
        rowsEl.addEventListener('input', ensureBlank);
        rowsEl.addEventListener('click', (e) => {
          const b = e.target.closest('[data-ex="del"]');
          if (!b) return;
          b.closest('[data-ex-row]').remove();
          ensureBlank();
          form.sync();
        });
        rowsEl.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || !e.target.matches('[data-ex="key"], [data-ex="ans"]')) return;
          e.preventDefault();
          const row = e.target.closest('[data-ex-row]');
          if (e.target.matches('[data-ex="key"]')) { row.querySelector('[data-ex="ans"]').focus(); return; }
          if (!row.nextElementSibling) { ensureBlank(); }
          const next = row.nextElementSibling;
          if (next) next.querySelector('[data-ex="key"]').focus();
        });
        // Vários de uma vez: "1-5; 7; 9a-c; 1a: 3; 2c: 14" vira uma linha por
        // exercício, com gabarito quando houver resposta depois dos dois pontos.
        function quickAdd() {
          const r = SC.parseExerciseEntries(quickEl.value);
          const say = (t) => { quickMsg.textContent = t; quickMsg.style.display = t ? '' : 'none'; };
          const example = 'Use 1-5; 7; 9a-c; 1a: 3; 2c: 14 (dois pontos = gabarito).';
          if (r.invalid.length) { say(`Não entendi: ${r.invalid.join(', ')}. ${example}`); return; }
          if (!r.entries.length) { say(`Digite os exercícios, por exemplo 1-5; 7; 9a-c; 1a: 3; 2c: 14.`); return; }
          say('');
          const have = new Map();
          readRows().forEach((x) => { const k = normKey(x.raw); if (k) have.set(k, x.el); });
          const last = rowsEl.lastElementChild;
          if (last && !last.querySelector('[data-ex="key"]').value.trim() && !last.querySelector('[data-ex="ans"]').value.trim()) last.remove();
          r.entries.forEach((e) => {
            const row = have.get(e.key);
            if (row) {
              if (e.answer) row.querySelector('[data-ex="ans"]').value = e.answer;
              return;
            }
            rowsEl.insertAdjacentHTML('beforeend', exRow({ key: e.key, ans: e.answer, rev: true }));
          });
          ensureBlank();
          quickEl.value = '';
          form.sync();
          quickEl.focus();
        }
        document.querySelector('[data-ex-quick-add]').addEventListener('click', quickAdd);
        quickEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); quickAdd(); } });

        function showArea() {
          const cur = pending ? { name: pending.name, size: pending.size } : (!removed && l && l.pdf) || null;
          area.innerHTML = cur
            ? `<div class="pdf-attached"><span>${icon('bookOpen', true)} ${esc(cur.name)} · ${fmtSize(cur.size)}</span>
                 <button type="button" class="btn-chip btn-chip-danger" data-role="rm">${icon('x', true)}Remover</button></div>`
            : `<label class="image-drop">${icon('bookOpen')} <span>Toque para escolher o PDF</span><input type="file" accept="application/pdf,.pdf"></label>`;
          const rm = area.querySelector('[data-role="rm"]');
          if (rm) rm.addEventListener('click', () => { pending = null; removed = true; showArea(); form.sync(); });
          const input = area.querySelector('input[type="file"]');
          if (input) input.addEventListener('change', () => {
            const f = input.files && input.files[0];
            if (!f) return;
            if (!(f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) { form.showError('Esse arquivo não é um PDF.'); return; }
            if (f.size > MAX_PDF_MB * 1048576) { form.showError(`PDF grande demais (${fmtSize(f.size)}). O máximo é ${MAX_PDF_MB} MB.`); return; }
            form.showError('');
            pending = f; showArea(); form.sync();
          });
        }

        form = bindForm({
          validate(v) {
            if (!v.name.length) return false;
            if (v.pace && !SC.LIST_PACES[v.pace]) return 'Ritmo de revisão inválido.';
            const bad = collect().errors;
            if (bad.length) return `Número de exercício inválido: ${bad.join(', ')}. Use só o número, com letra se for item (7, 23a).`;
            const skillSpec = SC.parseSkillMap(v.skillMap, collect().keys);
            return skillSpec.invalid.length ? `Competência inválida ou repetida: ${skillSpec.invalid.join(', ')}. Use “1: Equações; 2a: Equações”.` : true;
          },
          onSave(v) {
            const c = collect();
            const skillSpec = SC.parseSkillMap(v.skillMap, c.keys);
            // Upload é assíncrono: se o usuário fechar/trocar de modal no meio,
            // o root sai do DOM e nada pode ser gravado ou redesenhar a tela.
            const root = form.root;
            const stillOpen = () => document.body.contains(root);
            // total/reviewPick são do formato antigo: saem de vez ao salvar.
            const fields = { name: v.name, subject: v.subject, pace: v.pace || null, keys: c.keys, answers: c.answers,
              skillSpecs: skillSpec.specs, total: undefined, reviewPick: undefined,
              dailyLimit: int(v.dailyLimit) || null, notes: v.notes };
            const oldPath = l && l.pdf && l.pdf.path;
            const saveBtn = root.querySelector('[data-save]');
            const finish = (pdf) => { if (!stillOpen()) return; commit(() => {
              fields.pdf = pdf;
              fields.skillMap = SC.materializeSkillMap(fields.skillSpecs, fields.subject);
              delete fields.skillSpecs;
              if (l) col.patch('exerciseLists', l.id, fields); // só conteúdo; o progresso da revisão não é tocado
              else {
                const now = Date.now();
                col.put('exerciseLists', Object.assign({
                  id, createdAt: now, n: 0, EF: 2.5, intervalDays: 0,
                  lastReviewedAt: null, nextReviewAt: now, history: [],
                }, fields));
              }
            }); };
            if (pending) {
              saveBtn.disabled = true;
              saveBtn.textContent = 'Enviando PDF…';
              SC.cloud.upload(pending)
                .then((path) => {
                  if (!stillOpen()) return;
                  if (oldPath) SC.cloud.remove(oldPath);
                  finish({ name: pending.name, size: pending.size, path });
                })
                .catch((err) => {
                  if (!stillOpen()) return;
                  saveBtn.disabled = false;
                  saveBtn.textContent = l ? 'Salvar alterações' : 'Adicionar lista';
                  form.showError('Não consegui enviar o PDF: ' + ((err && err.message) || 'erro de conexão') + ' Nada foi salvo.');
                });
            } else if (removed) {
              if (oldPath) SC.cloud.remove(oldPath);
              SC.files.remove(id).then(() => finish(null)); // limpa resquício local antigo
            } else finish(l && l.pdf ? l.pdf : null);
          },
        });
        showArea();
        ensureBlank();
      },
    };
  };

  // ---------- REVISÃO: VER O PDF DA LISTA ----------
  // O PDF é baixado da nuvem só para a tela (memória) e descartado ao fechar:
  // nada fica salvo no aparelho (a menos que você toque em "Baixar").
  // Baixa o PDF da lista e mostra dentro de `box` (usado em "Ver PDF" e dentro de "Refazer lista").
  function mountListPdf(box, l) {
    const alive = () => document.body.contains(box);
    let url = null;
    let closed = false;
    // Cada montagem dona da própria URL: uma variável global + timer podia
    // revogar o PDF de um modal aberto depois. O cleanup do ui.js chama isto
    // no fechamento/troca, sem intervalos nem delay.
    const release = () => {
      closed = true;
      if (url) { URL.revokeObjectURL(url); url = null; }
    };
    SC.onModalCleanup(release);

    function show(blob) {
      if (!alive() || closed) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      // Celular: o visualizador embutido às vezes mostra só a 1ª página — por isso os links.
      box.innerHTML = `
        <iframe class="pdf-frame" src="${url}" title="${esc(l.name)}"></iframe>
        <div class="ocr-row">
          <a class="btn-chip" href="${url}" target="_blank" rel="noopener">${icon('eye', true)}Abrir em outra aba</a>
          <a class="btn-chip" href="${url}" download="${esc(l.pdf.name || 'lista.pdf')}">Baixar</a>
        </div>`;
    }

    function fail(msg, retry) {
      if (!alive() || closed) return;
      box.innerHTML = `<p class="field-help">${esc(msg)}</p>${retry ? `<button type="button" class="btn-chip" data-role="retry">${icon('refreshCw', true)}Tentar de novo</button>` : ''}`;
      const b = box.querySelector('[data-role="retry"]');
      if (b) b.addEventListener('click', load);
    }

    function load() {
      box.innerHTML = '<p class="field-help">Baixando da nuvem…</p>';
      if (l.pdf.path) {
        SC.cloud.download(l.pdf.path).then(show)
          .catch((err) => fail('Não consegui abrir o PDF: ' + ((err && err.message) || 'erro de conexão'), true));
        return;
      }
      // Lista antiga, com PDF só neste aparelho: mostra, e a próxima sincronização o envia e apaga a cópia.
      SC.files.get(l.id).then((rec) => {
        if (rec) show(new Blob([rec.data], { type: 'application/pdf' }));
        else fail(`O PDF “${l.pdf.name}” não foi enviado para a nuvem e não está neste aparelho. Abra a lista no aparelho onde você o anexou e sincronize (⟳), ou anexe de novo em Editar.`);
      });
    }
    load();
  }

  SC.modals.listPdf = (m) => {
    const l = col.find('exerciseLists', m.id);
    if (!l || !l.pdf) return null;
    return {
      title: l.name,
      wide: true,
      body: '<div data-pdf-box><p class="field-help">Carregando PDF…</p></div>',
      wire() { mountListPdf(document.querySelector('[data-pdf-box]'), l); },
    };
  };

  // ---------- REVISÃO: REFAZER LISTA ----------
  // Cada exercício tem a própria revisão (ver logic.js, listDue/applyListSession):
  // o que você marcar como errado volta amanhã; o resto conta como certo e vai
  // espaçando. A sessão mostra só o que venceu e cabe no limite diário da lista, errados primeiro.
  SC.modals.listRedo = (m) => {
    const l = col.find('exerciseLists', m.id);
    if (!l) return null;
    const itemSkillId = m.key && l.skillMap && l.skillMap[String(m.key)];
    const itemSkill = itemSkillId && state.learningSkills.find((x) => x.id === itemSkillId);
    const last = (l.history || []).slice(-1)[0];
    const lastLine = last && typeof last.correct === 'number'
      ? `Última vez (${SC.formatDate(l.lastReviewedAt)}): ${last.correct}/${last.total} certas${(last.wrong || []).length ? ` · erradas: ${(last.wrong || []).slice(0, 8).join(', ')}${last.wrong.length > 8 ? '…' : ''}` : ''}`
      : '';
    const notes = [l.notes ? `<p class="field-help">${esc(l.notes)}</p>` : ''].join('');
    return {
      title: 'Refazer lista',
      wide: l.pdf ? 'xl' : false,
      body: `
        <div class="${l.pdf ? 'redo-layout' : ''}">
        <div class="redo-main">
        <div class="redo-head">
          <p class="redo-name">${esc(l.name)}</p>
          <p class="field-help">${esc([l.subject, SC.paceOf(l, state.settings.listPace).label, plural(SC.listScope(l).length, 'exercício', 'exercícios'), `revisão nº ${(l.history || []).length + 1}`].filter(Boolean).join(' · '))}</p>
          ${itemSkill ? `<p class="field-help"><strong>Competência:</strong> ${esc(itemSkill.name)}${itemSkill.provisionalMastery ? ' · domínio provisório' : ' · em desenvolvimento'}</p>` : ''}
          ${lastLine ? `<p class="field-help">${esc(lastLine)}</p>` : ''}
        </div>

        <div class="redo-block">
          <div class="redo-label">Fazer agora</div>
          <div data-role="due"></div>
        </div>

        ${selectField({ name: 'confidence', label: 'Confiança (opcional)', value: m.confidence || '', options: [['', 'Prefiro não informar'], ['1', 'Baixa'], ['2', 'Média'], ['3', 'Alta']] })}
        ${m.key ? `
        <div class="field" data-role="active-timer">
          <div class="field-label">Tempo <span class="field-optional">(opcional)</span></div>
          <div class="active-timer">
            <button type="button" class="active-timer-clock" data-role="timer-toggle" aria-pressed="false" aria-label="Iniciar cronômetro" title="Iniciar/pausar">
              <span class="active-timer-icon" aria-hidden="true">${icon('clock', true)}</span>
              <span class="active-timer-time" data-role="timer-display">00:00</span>
            </button>
            <label class="active-timer-manual"><span class="sr-only">Digitar tempo em segundos</span>
              <input type="number" class="text-input active-timer-input" data-role="timer-input" min="0" max="86400" inputmode="numeric" placeholder="seg">
              <span class="active-timer-unit">s</span>
            </label>
            <div class="active-timer-actions">
              <button type="button" class="btn-chip" data-role="timer-sub" data-sec="5">-5s</button>
              <button type="button" class="btn-chip" data-role="timer-sub" data-sec="15">-15s</button>
              <button type="button" class="btn-chip" data-role="timer-reset">Zerar</button>
            </div>
          </div>
          <p class="field-help" data-role="timer-help">Clique no relógio para contar. Ou digite os segundos. Use -5s/-15s para descontar.</p>
          <input type="hidden" name="activeSeconds" value="">
        </div>` : ''}

        <div class="redo-more gab-lookup">
          <div class="redo-label">Gabarito <span data-role="gab-count"></span></div>
          <label class="gab-find-label" for="f-gab-find">Ver a resposta de um exercício</label>
          <div class="list-score-add">
            <input id="f-gab-find" class="text-input" type="text" autocomplete="off" inputmode="text" enterkeyhint="search" placeholder="ex: 7, 23a ou 3, 8, 12b">
            <button type="button" class="btn-chip" data-role="gab-find">Ver</button>
          </div>
          <div class="gab-result" data-role="gab-result" aria-live="polite"></div>
          <p class="field-help">Conferir depois não é ajuda. Usou gabarito antes? marque “com dificuldade”.</p>
          <details class="gab-edit" data-role="gab-edit">
            <summary>Editar gabarito</summary>
            <div class="list-score-add">
              <input id="f-gab-add" class="text-input" type="text" autocomplete="off" placeholder="ex: 1: C; 3a: 12; 3b: Falso">
              <button type="button" class="btn-chip" data-role="gab-add">Salvar</button>
            </div>
            <p class="field-help" data-role="gab-msg" role="alert" style="color:#E11D48;display:none"></p>
            <div class="gab-grid" data-role="gab-grid"></div>
            <p class="field-help">Salva na hora. Item faltando? use o campo acima. <code>$...$</code> tem prévia.</p>
          </details>
        </div>

        <p class="field-help">Errou=1d · dificuldade=2d · tranquilo=5d+ (padrão se não marcar).</p>

        ${notes ? `<details class="redo-more"><summary>Anotações da lista</summary>${notes}</details>` : ''}

        <div class="redo-footer">
          <p class="redo-summary" data-role="summary"></p>
          <button type="button" class="btn-primary-block" data-role="finish">Concluir revisão</button>
          <button type="button" class="btn-secondary-block" data-action="close-modal">Cancelar</button>
          <p class="field-help">Salvo automaticamente. Pode fechar e continuar depois.</p>
        </div>
        </div>
        ${l.pdf ? `<details class="redo-pdf" data-role="pdf">
          <summary>${icon('eye', true)}Ver a lista (PDF)</summary>
          <div data-pdf-box><p class="field-help">Carregando PDF…</p></div>
        </details>` : ''}
        </div>`,
      wire() {
        const q = (sel) => document.querySelector(sel);
        const dueEl = q('[data-role="due"]');
        const sumEl = q('[data-role="summary"]');
        const prog = l.progress || null;
        let wrong = prog ? (prog.wrong || []).map(String) : [];
        let hardKeys = prog ? (prog.hardKeys || []).map(String) : [];
        let doneKeys = prog ? (prog.doneKeys || []).map(String) : []; // 3º clique: tranquilo (verde)
        // Consulta fica registrada, mas não implica ajuda: pode ter sido conferência posterior.
        const consultedKeys = new Set(prog ? (prog.answerShownKeys || prog.assistedKeys || []).map(String) : []);
        // Salva a sessão sem fechar o modal: qualquer mudança na avaliação fica guardada.
        const saveProgress = () => {
          const progress = {
            wrong: wrong.slice().sort(SC.compareKeys),
            hardKeys: hardKeys.slice().sort(SC.compareKeys),
            doneKeys: doneKeys.slice().sort(SC.compareKeys),
            answerShownKeys: Array.from(consultedKeys).sort(SC.compareKeys),
            at: Date.now(),
          };
          const marked = progress.wrong.length || progress.hardKeys.length || progress.doneKeys.length || progress.answerShownKeys.length;
          col.patch('exerciseLists', l.id, { progress: marked ? progress : null });
          SC.saveState();
        };
        let expand = false;
        const cur = () => col.find('exerciseLists', l.id) || l; // versão mais nova (o gabarito é salvo na hora)
        const say = (el, text) => { el.textContent = text || ''; el.style.display = text ? '' : 'none'; };
        const confidence = q('[name="confidence"]');
        confidence.addEventListener('change', () => { if (state.modal) state.modal.confidence = confidence.value; });

        // Cronômetro opcional de tempo ativo (por exercício da fila).
        const timerBox = q('[data-role="active-timer"]');
        if (timerBox) {
          const display = q('[data-role="timer-display"]');
          const toggle = q('[data-role="timer-toggle"]');
          const help = q('[data-role="timer-help"]');
          const secondsInput = q('[name="activeSeconds"]');
          const manual = q('[data-role="timer-input"]');
          let running = !!(state.modal && state.modal.activeTimerRunning);
          let startedAt = Number(state.modal && state.modal.activeTimerStartedAt) || 0;
          let accumulated = Number(state.modal && state.modal.activeTimerAccum != null ? state.modal.activeTimerAccum : state.modal && state.modal.activeSeconds) || 0;
          let tick = null;
          const fmt = (sec) => {
            const s = Math.max(0, Math.round(sec));
            const h = Math.floor(s / 3600);
            const m = Math.floor((s % 3600) / 60);
            const ss = s % 60;
            const pad = (n) => String(n).padStart(2, '0');
            return h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${pad(m)}:${pad(ss)}`;
          };
          const total = () => accumulated + (running ? (Date.now() - startedAt) / 1000 : 0);
          const sync = (opts) => {
            const sec = Math.max(0, Math.round(total()));
            display.textContent = fmt(sec);
            secondsInput.value = sec > 0 ? String(sec) : '';
            if (manual && (!opts || !opts.keepManual) && document.activeElement !== manual) manual.value = sec > 0 ? String(sec) : '';
            toggle.classList.toggle('is-running', running);
            toggle.setAttribute('aria-pressed', running ? 'true' : 'false');
            toggle.setAttribute('aria-label', running ? 'Pausar cronômetro' : (sec > 0 ? 'Retomar cronômetro' : 'Iniciar cronômetro'));
            if (state.modal) {
              state.modal.activeSeconds = sec > 0 ? sec : null;
              state.modal.activeTimerAccum = accumulated;
              state.modal.activeTimerRunning = running;
              state.modal.activeTimerStartedAt = startedAt;
            }
          };
          const stopTick = () => { if (tick) { clearInterval(tick); tick = null; } };
          const startTick = () => { stopTick(); tick = setInterval(sync, 250); };
          toggle.addEventListener('click', () => {
            if (running) {
              accumulated = total();
              running = false;
              stopTick();
              help.textContent = 'Pausado. Ajuste com -5s/-15s ou digite os segundos.';
            } else {
              startedAt = Date.now();
              running = true;
              startTick();
              help.textContent = 'Contando... clique para pausar.';
            }
            sync();
          });
          timerBox.querySelectorAll('[data-role="timer-sub"]').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (running) { accumulated = total(); startedAt = Date.now(); }
              accumulated = Math.max(0, accumulated - Number(btn.dataset.sec || 0));
              sync();
            });
          });
          q('[data-role="timer-reset"]').addEventListener('click', () => {
            running = false;
            accumulated = 0;
            startedAt = 0;
            stopTick();
            help.textContent = 'Clique no relógio para contar ou digite os segundos.';
            sync();
          });
          if (manual) {
            manual.addEventListener('input', () => {
              if (running) { running = false; stopTick(); }
              const raw = manual.value.trim();
              const v = raw === '' ? 0 : Math.max(0, Math.min(86400, Math.floor(Number(raw) || 0)));
              accumulated = v;
              startedAt = 0;
              help.textContent = v > 0 ? 'Tempo definido manualmente.' : 'Clique no relógio para contar ou digite os segundos.';
              sync({ keepManual: true });
            });
          }
          SC.onModalCleanup(() => {
            if (running) { accumulated = total(); startedAt = Date.now(); }
            stopTick();
            if (state.modal) {
              state.modal.activeTimerAccum = accumulated;
              state.modal.activeTimerRunning = running;
              state.modal.activeTimerStartedAt = startedAt;
              const sec = Math.max(0, Math.round(accumulated));
              state.modal.activeSeconds = sec > 0 ? sec : null;
            }
          });
          if (running) { startTick(); help.textContent = 'Contando... clique para pausar.'; }
          sync();
        }
        const due = () => SC.listDue(l, Date.now(), expand, state.settings.listPace);
        // exercícios que esta sessão cobre
        const sessionKeys = () => {
          const today = due().today;
          return m.key ? (today.includes(String(m.key)) ? [String(m.key)] : []) : today;
        };

        function paintDue() {
          const d = due();
          const keys = sessionKeys();
          const lap = new Set(d.lapsed);
          const chip = (k) => {
            const on = wrong.includes(k), hd = hardKeys.includes(k), dn = doneKeys.includes(k);
            return `<button type="button" class="due-chip${lap.has(k) ? ' is-lapsed' : ''}${on ? ' is-wrong' : ''}${hd ? ' is-hard' : ''}${dn ? ' is-done' : ''}" data-k="${esc(k)}" aria-pressed="${on || hd || dn}" aria-label="${esc(SC.keyLabel(k, d.items))}${on ? ' (errado)' : hd ? ' (com dificuldade)' : dn ? ' (tranquilo, já feito)' : ''}">${esc(SC.keyLabel(k, d.items))}</button>`;
          };
          const head = m.key
            ? `<p class="redo-fresh">Exercício ${esc(m.key)}${m.queue ? ' · unidade selecionada para hoje' : ''}</p>`
            : !d.scope.length
            ? '<p class="field-help">Esta lista ainda não tem exercícios. Toque em “Editar” na lista para cadastrá-los.</p>'
            : d.first
              ? `<p class="redo-fresh">Primeira vez: ${plural(d.scope.length, 'exercício', 'exercícios')} da lista <span>(${esc(SC.formatKeys(d.scope))})</span></p>`
              : (d.early ? '<p class="field-help">Nada venceu ainda. Estes são os próximos a vencer.</p>' : '');
          const hidden = m.key || m.queue ? 0 : d.all.length - d.today.length;
          const capNote = (!m.key && !d.first && !d.early && d.all.length > 0 && d.quota === 0 && !expand)
            ? `<p class="field-help">Limite de hoje atingido (${d.limit} por dia nesta lista). O resto fica para amanhã.</p>`
            : (!m.key && !d.first && !d.early && hidden > 0 && !expand ? `<p class="field-help">Hoje: ${d.today.length} de ${d.all.length} que venceram (limite de ${d.limit} por dia). O resto fica para os próximos dias.</p>` : '');
          dueEl.innerHTML = `
            ${head}
            ${capNote}
            <div class="due-chips">${keys.map(chip).join('')}</div>
            ${keys.length ? '<p class="field-help">1 toque: errou · 2: com dificuldade · 3: tranquilo · 4: volta a errou.</p>' : ''}
            ${d.lapsed.length ? '<p class="field-help"><span class="legend-dot"></span>Vermelho claro = errou na última.</p>' : ''}
            ${hidden > 0 && !m.queue ? `<button type="button" class="btn-chip" data-role="more">Fazer também os ${hidden} que sobraram</button>` : ''}`;
          const more = dueEl.querySelector('[data-role="more"]');
          if (more) more.addEventListener('click', () => { expand = true; paint(); });
        }

        // Tocar num exercício de "Fazer agora": errou → difícil → tranquilo (verde) → errou.
        dueEl.addEventListener('click', (e) => {
          const b = e.target.closest('.due-chip');
          if (!b) return;
          const k = b.dataset.k;
          doneKeys = doneKeys.filter((x) => x !== k); // um exercício tem só um estado por vez
          if (wrong.includes(k)) {
            wrong = wrong.filter((x) => x !== k);
            hardKeys.push(k);
          } else if (hardKeys.includes(k)) {
            hardKeys = hardKeys.filter((x) => x !== k);
            doneKeys.push(k);
          } else {
            wrong.push(k);
          }
          wrong.sort(SC.compareKeys); hardKeys.sort(SC.compareKeys); doneKeys.sort(SC.compareKeys);
          paint();
          saveProgress();
        });

        function paint() {
          paintDue();
          const keys = sessionKeys();
          const currentWrong = wrong.filter((k) => keys.includes(k));
          const currentHard = hardKeys.filter((k) => keys.includes(k));
          const right = keys.filter((k) => !currentWrong.includes(k)).length;
          sumEl.textContent = keys.length
            ? `${right} certas${currentHard.length ? ` (${currentHard.length} com dificuldade)` : ''} · ${currentWrong.length} ${currentWrong.length === 1 ? 'errada' : 'erradas'}` : '';
        }

        // ----- Gabarito: preenchido enquanto você faz a lista (salva na hora, sem fechar) -----
        const gabGrid = q('[data-role="gab-grid"]'), gabMsg = q('[data-role="gab-msg"]'), gabAdd = q('#f-gab-add'), gabCount = q('[data-role="gab-count"]');
        const saveAnswers = (answers) => { col.patch('exerciseLists', l.id, { answers }); SC.saveState(); };
        function paintGab() {
          const list = cur();
          const vis = SC.visibleAnswers(list);
          const scope = SC.listScope(list);
          const keys = Array.from(new Set(scope.concat(Object.keys(vis)))).sort(SC.compareKeys);
          const n = Object.keys(vis).length;
          gabCount.textContent = n ? `(${n} preenchido${n === 1 ? '' : 's'})` : '';
          const previewHtml = (v) => SC.hasMath(v) ? SC.formatAnswer(v) : '';
          gabGrid.innerHTML = keys.map((k) => `
            <div class="gab-cell">
              <label class="gab-row"><span>${esc(k)}</span>
                <input class="text-input" type="text" data-k="${esc(k)}" maxlength="500" autocomplete="off" value="${esc(vis[k] || '')}"></label>
              <div class="gab-preview">${previewHtml(vis[k] || '')}</div>
            </div>`).join('');
        }
        // Prévia da fórmula enquanto você digita (sem precisar salvar).
        gabGrid.addEventListener('input', (e) => {
          const inp = e.target.closest('input[data-k]');
          if (!inp) return;
          const cell = inp.closest('.gab-cell');
          const pv = cell && cell.querySelector('.gab-preview');
          if (pv) pv.innerHTML = SC.hasMath(inp.value) ? SC.formatAnswer(inp.value) : '';
        });
        gabGrid.addEventListener('change', (e) => {
          const inp = e.target.closest('input[data-k]');
          if (!inp) return;
          const answers = Object.assign({}, cur().answers || {});
          const v = inp.value.trim();
          if (v) answers[inp.dataset.k] = v; else delete answers[inp.dataset.k];
          saveAnswers(answers);
          const n = Object.keys(SC.visibleAnswers(cur())).length;
          gabCount.textContent = n ? `(${n} preenchido${n === 1 ? '' : 's'})` : '';
        });
        function addGab() {
          const r = SC.parseAnswers(gabAdd.value);
          if (r.invalid.length) { say(gabMsg, `Não entendi: ${r.invalid.join(', ')}. Use “1: C; 3a: 12”.`); return; }
          if (!Object.keys(r.answers).length) { say(gabMsg, 'Digite no formato “1: C; 3a: 12”.'); return; }
          saveAnswers(Object.assign({}, cur().answers || {}, r.answers));
          say(gabMsg, '');
          gabAdd.value = '';
          paintGab();
          gabAdd.focus();
        }
        q('[data-role="gab-add"]').addEventListener('click', addGab);
        gabAdd.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addGab(); } });
        paintGab();

        // Consulta: digita o exercício e só ele é revelado (nada de abrir o gabarito inteiro).
        const gabFind = q('#f-gab-find'), gabResult = q('[data-role="gab-result"]');
        function findGab() {
          const text = gabFind.value;
          if (!text.trim()) { gabResult.innerHTML = ''; return; }
          const r = SC.parseExerciseKeys(text);
          const vis = SC.visibleAnswers(cur());
          const visKeys = Object.keys(vis).sort(SC.compareKeys);
          const rows = [];
          const seen = new Set();
          const hit = (k) => {
            if (!seen.has(k)) { seen.add(k); rows.push(`<div class="gab-hit"><span class="gab-hit-key">${esc(k)}</span><span class="gab-hit-val">${SC.formatAnswer(vis[k])}</span></div>`); }
            const current = sessionKeys();
            current.forEach((currentKey) => {
              if (currentKey === k || parseInt(currentKey, 10) === parseInt(k, 10)) consultedKeys.add(currentKey);
            });
            saveProgress();
          };
          const miss = (label) => rows.push(`<div class="gab-miss"><span class="gab-miss-sign" aria-hidden="true">✕</span><span>Sem gabarito para <strong>${esc(label)}</strong></span></div>`);
          r.keys.forEach((k) => {
            if (vis[k]) { hit(k); return; }
            if (!/[a-z]$/i.test(k)) { // "3" sozinho: mostra 3a, 3b… se for esse o caso
              const subs = visKeys.filter((x) => parseInt(x, 10) === parseInt(k, 10));
              if (subs.length) { subs.forEach(hit); return; }
            }
            miss(k);
          });
          if (r.invalid.length) miss(r.keys.length ? r.invalid.join(', ') : text.trim());
          if (!rows.length) miss(text.trim());
          gabResult.innerHTML = rows.join('');
          gabFind.select();
        }
        q('[data-role="gab-find"]').addEventListener('click', findGab);
        gabFind.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findGab(); } });
        gabFind.addEventListener('input', () => { gabResult.innerHTML = ''; }); // não deixa resposta velha na tela

        q('[data-role="finish"]').addEventListener('click', () => {
          const keys = sessionKeys();
          if (!keys.length) { SC.toast('Não há exercícios nesta sessão.'); return; }
          commit(() => {
            const attemptAt = Date.now();
            const keySet = new Set(keys);
            const hardForSave = hardKeys.filter((k) => keySet.has(k));
            const effectiveHard = hardForSave;
            keys.forEach((key) => {
              const outcome = wrong.includes(key) ? 'fail' : (effectiveHard.includes(key) ? 'assisted' : 'independent');
              const skillId = cur().skillMap && cur().skillMap[key] || `list:${l.id}:${key}`;
              const skill = state.learningSkills.find((x) => x.id === skillId);
              SC.appendAttempt(state, {
                skillId, exerciseRef: { kind: 'list', id: l.id, key }, outcome,
                representation: 'same',
                confidence: state.modal && state.modal.confidence || null,
                activeSeconds: m.key && q('[name="activeSeconds"]') && q('[name="activeSeconds"]').value.trim()
                  ? q('[name="activeSeconds"]').value : null,
                solutionShown: consultedKeys.has(key), schedulerVersion: skill ? SC.PILOT_VERSION : 'sm2-legacy',
              }, attemptAt);
            });
            const next = SC.applyListSession(cur(), {
              keys, wrong: wrong.filter((k) => keySet.has(k)), hardKeys: effectiveHard,
              globalPace: state.settings.listPace, now: attemptAt,
            });
            if (m.key && cur().progress) {
              const remaining = {
                wrong: (cur().progress.wrong || []).filter((k) => !keySet.has(String(k))),
                hardKeys: (cur().progress.hardKeys || []).filter((k) => !keySet.has(String(k))),
                doneKeys: (cur().progress.doneKeys || []).filter((k) => !keySet.has(String(k))),
                answerShownKeys: (cur().progress.answerShownKeys || cur().progress.assistedKeys || []).filter((k) => !keySet.has(String(k))),
                at: Date.now(),
              };
              delete remaining.assistedKeys;
              next.progress = remaining.wrong.length || remaining.hardKeys.length || remaining.doneKeys.length || remaining.answerShownKeys.length ? remaining : null;
            }
            col.put('exerciseLists', next);
          });
        });

        paint();

        // PDF da lista ao lado (telas largas) ou recolhido (celular); só baixa quando aberto.
        const pdfBox = q('[data-role="pdf"]');
        if (pdfBox) {
          let loaded = false;
          const loadPdf = () => {
            if (loaded || !pdfBox.open) return;
            loaded = true;
            mountListPdf(pdfBox.querySelector('[data-pdf-box]'), l);
          };
          pdfBox.open = window.matchMedia('(min-width: 60rem)').matches;
          pdfBox.addEventListener('toggle', loadPdf);
          loadPdf();
        }
      },
    };
  };

  SC.modals.mockStart = () => {
    if (state.activeMockSession) return null;
    return {
      title: 'Iniciar prova cronometrada',
      body: `
        ${inputField({ name: 'name', label: 'Nome da prova', placeholder: 'ex: ITA 2023 · 1ª fase', bold: true })}
        ${inputField({ name: 'examType', label: 'Prova / instituição (opcional)', placeholder: 'ex: ITA, ENEM, prova do cursinho' })}
        ${inputField({ name: 'phase', label: 'Fase / escopo (opcional)', placeholder: 'ex: 1ª fase, 2ª fase, simuladão geral' })}
        ${inputField({ name: 'sourceYear', label: 'Ano da prova (opcional)', type: 'number', attrs: 'min="1900" max="2100"' })}
        ${inputField({ name: 'durationMinutes', label: 'Duração prevista em minutos', type: 'number', value: '120', attrs: 'min="1" max="1440"' })}
        ${formActions({ save: 'Começar prova' })}`,
      wire: () => bindForm({
        validate(v) {
          if (!v.name || !/^\d+$/.test(v.durationMinutes) || int(v.durationMinutes) < 1 || int(v.durationMinutes) > 1440) return false;
          if (v.sourceYear && (!/^\d{4}$/.test(v.sourceYear) || int(v.sourceYear) < 1900 || int(v.sourceYear) > 2100)) return 'Informe um ano entre 1900 e 2100.';
          return true;
        },
        onSave: (v) => commit(() => {
          const now = Date.now();
          state.activeMockSession = { id: uid(), status: 'running', name: v.name, examType: v.examType,
            phase: v.phase, sourceYear: int(v.sourceYear, 0) || null, date: SC.localDateValue(new Date(now)),
            durationMinutes: int(v.durationMinutes), startedAt: now, runningSince: now, elapsedSeconds: 0,
            interrupted: false };
        }),
      }),
    };
  };

  SC.modals.mock = (m) => {
    const session = m.sessionId && state.activeMockSession && state.activeMockSession.id === m.sessionId
      ? state.activeMockSession : null;
    const elapsed = session ? Math.max(1, Math.round(SC.mockElapsedSeconds(session) / 60)) : '';
    const rows = (v) => state.subjects.map((s) => {
      const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(v['r_' + s.id] || '');
      const missedTopics = String(v['t_' + s.id] || '').split(/[;,\n]+/).map((topic) => topic.trim()).filter(Boolean).slice(0, 20);
      return m ? { subject: s.name, correct: +m[1], total: +m[2], missedTopics } : null;
    }).filter(Boolean);
    return {
      title: session ? 'Registrar resultados da prova' : 'Registrar simulado',
      body: `
        ${inputField({ name: 'name', label: 'Nome', value: session ? session.name : '', placeholder: 'ex: ITA 2023 · 1ª fase', bold: true })}
        ${inputField({ name: 'examType', label: 'Prova / instituição (opcional)', value: session ? session.examType : '', placeholder: 'ex: ITA, ENEM, prova do cursinho' })}
        ${inputField({ name: 'phase', label: 'Fase / escopo (opcional)', value: session ? session.phase : '', placeholder: 'ex: 1ª fase, 2ª fase, simuladão geral' })}
        ${inputField({ name: 'sourceYear', label: 'Ano da prova (opcional)', type: 'number', value: session ? session.sourceYear || '' : '', attrs: 'min="1900" max="2100"' })}
        ${inputField({ name: 'date', label: 'Data em que fez', type: 'date', value: session ? session.date : SC.localDateValue() })}
        ${inputField({ name: 'minutes', label: session ? 'Tempo cronometrado (minutos)' : 'Tempo gasto em minutos (opcional)', type: 'number', value: session ? elapsed : '', attrs: session ? 'min="1" readonly' : 'min="1"' })}
        ${state.subjects.length ? state.subjects.map((s) => `
          ${inputField({ name: 'r_' + s.id, label: s.name + ' · acertos/total', placeholder: 'ex: 7/10' })}
          ${inputField({ name: 't_' + s.id, label: s.name + ' · tópicos para revisar (opcional)', placeholder: 'ex: funções, cinemática, ligações químicas', help: 'Separe os tópicos por vírgula ou linha.' })}`).join('') : '<p>Cadastre matérias no Study Cycle primeiro.</p>'}
        ${formActions({ save: 'Registrar simulado' })}`,
      wire: () => bindForm({
        validate(v) {
          if (!v.name || !/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !rows(v).length
            || !rows(v).every((r) => r.total > 0 && r.correct <= r.total)) return false;
          if (v.minutes && (!/^\d+$/.test(v.minutes) || int(v.minutes) < 1)) return 'O tempo precisa ser um número positivo de minutos.';
          if (v.sourceYear && (!/^\d{4}$/.test(v.sourceYear) || int(v.sourceYear) < 1900 || int(v.sourceYear) > 2100)) return 'Informe um ano entre 1900 e 2100.';
          return true;
        },
        onSave: (v) => commit(() => {
          col.put('mockExams', {
            id: uid(), name: v.name, date: v.date,
            minutes: session ? Math.max(1, Math.round(SC.mockElapsedSeconds(session) / 60)) : int(v.minutes, 0),
            durationSeconds: session ? SC.mockElapsedSeconds(session) : null,
            sessionStartedAt: session ? session.startedAt : null,
            examType: v.examType, phase: v.phase, sourceYear: int(v.sourceYear, 0) || null, rows: rows(v),
          });
          if (session) state.activeMockSession = null;
        }),
      }),
    };
  };

  // ---------- REVISÃO: SALVAR / EDITAR QUESTÃO ----------
  SC.modals.question = (m) => {
    const q = m.id ? col.find('questionBank', m.id) : null;
    if (m.id && !q) return null;
    const v = (k) => (q ? q[k] || '' : '');
    const skillValue = q && q.skillId ? SC.skillName(q.skillId) : '';
    return {
      title: q ? 'Editar questão' : 'Salvar questão para refazer',
      body: `
        ${subjectField({ label: 'Matéria (opcional)', value: v('subject'), none: 'Sem matéria' })}
        ${inputField({ name: 'topic', label: 'Tópico (opcional)', value: v('topic'), placeholder: 'ex: Termoquímica', bold: true })}
        ${inputField({ name: 'skillName', label: 'Competência (opcional)', value: skillValue, placeholder: 'ex: Equações quadráticas por fatoração', help: 'Use o mesmo nome em problemas diferentes só quando eles exigem a mesma habilidade. Sem vínculo, esta questão fica isolada.' })}
        ${inputField({ name: 'statementText', label: 'Enunciado (opcional se anexar imagem)', value: v('statementText'), rows: 4, placeholder: 'Cole o enunciado, ou anexe a imagem abaixo e toque em “Extrair texto”' })}
        <div class="field"><label>Imagem (opcional se escreveu o enunciado)</label><div data-image-area="statement"></div></div>
        ${inputField({ name: 'imageAlt', label: 'Descrição da imagem (obrigatória se não houver transcrição)', value: v('imageAlt'), placeholder: 'Descreva o enunciado mostrado na imagem' })}
        ${inputField({ name: 'answerKey', label: 'Gabarito (opcional)', value: v('answerKey'), placeholder: 'ex: C, 42, $\\frac{1}{2}$', bold: true, attrs: 'maxlength="500"', help: 'Use $...$ (ou \\(...\\)) para fórmulas; sem marcação, fica texto normal.' })}
        ${inputField({ name: 'resolutionText', label: 'Resolução (opcional, texto)', value: v('resolutionText'), rows: 4, placeholder: 'Explique o passo a passo da resolução, se quiser' })}
        <div class="field"><label>Resolução (opcional, imagem)</label><div data-image-area="resolution"></div></div>
        ${inputField({ name: 'resolutionImageAlt', label: 'Descrição da imagem da resolução', value: v('resolutionImageAlt'), placeholder: 'Descreva os passos da resolução mostrados' })}
        ${formActions({ save: q ? 'Salvar alterações' : 'Salvar questão' })}`,
      wire() {
        let statementImg, resolutionImg;
        const form = bindForm({
          validate: (vals) => {
            if (!vals.statementText && !(statementImg && statementImg.get())) return false;
            if (statementImg && statementImg.get() && !vals.statementText && !vals.imageAlt) return 'Descreva o enunciado da imagem ou transcreva-o no campo de enunciado.';
            if (resolutionImg && resolutionImg.get() && !vals.resolutionText && !vals.resolutionImageAlt) return 'Descreva a imagem da resolução ou escreva a resolução em texto.';
            return true;
          },
          onSave(vals) {
            commit(() => {
              const fields = Object.assign(pick(vals, ['subject', 'topic', 'statementText', 'imageAlt', 'answerKey', 'resolutionText', 'resolutionImageAlt']), {
                imageData: statementImg.get(), resolutionImageData: resolutionImg.get(),
                skillId: vals.skillName ? SC.getOrCreateSkill(vals.skillName, vals.subject) : undefined,
              });
              if (q) col.patch('questionBank', q.id, fields); // só conteúdo; o progresso de revisão não é tocado
              else {
                const now = Date.now();
                col.put('questionBank', Object.assign({
                  id: uid(), createdAt: now, n: 0, EF: 2.5, intervalDays: 0,
                  lastReviewedAt: null, nextReviewAt: now, retired: false, history: [],
                }, fields));
              }
            });
          },
        });
        const area = (k) => form.root.querySelector(`[data-image-area="${k}"]`);
        const field = (n) => form.root.querySelector(`[name="${n}"]`);
        statementImg = imageField(form, area('statement'), field('statementText'), 'Toque para escolher uma foto/print', q && q.imageData, field('imageAlt'));
        resolutionImg = imageField(form, area('resolution'), field('resolutionText'), 'Toque para escolher uma foto/print da resolução', q && q.resolutionImageData, field('resolutionImageAlt'));
        form.sync();

        // Ctrl+V / "Colar" com imagem vai para o campo em que você estava por
        // último (resolução ou enunciado). Colar só texto continua normal. O
        // listener se remove sozinho quando o modal fecha.
        const resolutionFields = [field('resolutionText').closest('.field'), area('resolution').closest('.field')];
        let lastField = null;
        const track = (e) => { lastField = e.target.closest ? e.target.closest('.field') : null; };
        form.root.addEventListener('focusin', track);
        form.root.addEventListener('pointerdown', track);
        function onPaste(e) {
          const items = e.clipboardData && e.clipboardData.items;
          if (!items) return;
          for (let i = 0; i < items.length; i++) {
            if (items[i].kind === 'file' && items[i].type.indexOf('image/') === 0) {
              e.preventDefault();
              (resolutionFields.indexOf(lastField) !== -1 ? resolutionImg : statementImg).setFile(items[i].getAsFile());
              return;
            }
          }
        }
        document.addEventListener('paste', onPaste);
        SC.onModalCleanup(() => document.removeEventListener('paste', onPaste));
      },
    };
  };

  // Campo de imagem reutilizável (enunciado e resolução): escolher/colar,
  // pré-visualizar, remover e extrair texto por OCR para o textarea
  // correspondente (o texto entra para você revisar; nunca é salvo direto).
  function imageField(form, area, textarea, dropLabel, initial, altField) {
    let data = initial || null;
    let originalFile = null; // foto original (melhor p/ OCR que a versão comprimida)

    function showDrop() {
      area.innerHTML = `
        <label class="image-drop">${icon('image')} <span>${dropLabel}</span><input type="file" accept="image/*"></label>
        <div class="ocr-row">
          <button type="button" class="btn-chip" data-role="paste">${icon('image', true)}Colar imagem</button>
          <span class="field-help" data-role="paste-hint">ou use Ctrl+V / “Colar” no teclado</span>
        </div>`;
      area.querySelector('input[type="file"]').addEventListener('change', (e) => setFile(e.target.files && e.target.files[0]));
      area.querySelector('[data-role="paste"]').addEventListener('click', onPasteButton);
    }

    // Botão "Colar imagem": lê a área de transferência (precisa de HTTPS e,
    // em alguns navegadores, de permissão). Ctrl+V continua funcionando.
    function onPasteButton() {
      const hint = area.querySelector('[data-role="paste-hint"]');
      const fail = (msg) => { if (hint) hint.textContent = msg; };
      if (!navigator.clipboard || !navigator.clipboard.read) {
        fail('Seu navegador não permite o botão. Use Ctrl+V (ou segure e toque em “Colar”).');
        return;
      }
      navigator.clipboard.read().then(async (items) => {
        for (const item of items) {
          const type = item.types.find((t) => t.indexOf('image/') === 0);
          if (type) {
            const blob = await item.getType(type);
            setFile(new File([blob], 'colada.' + (type.split('/')[1] || 'png'), { type }));
            return;
          }
        }
        fail('Não há imagem na área de transferência.');
      }).catch(() => fail('Não consegui acessar a área de transferência. Use Ctrl+V.'));
    }

    function showPreview() {
      area.innerHTML = `
        <div class="image-preview-wrap">
          <img src="${data}" alt="${esc(altField ? altField.value : '')}">
          <button type="button" class="image-preview-remove" data-role="remove" aria-label="Remover imagem">${icon('x')}</button>
        </div>
        <div class="ocr-row">
          <button type="button" class="btn-chip" data-role="ocr">${icon('edit', true)}Extrair texto da imagem</button>
          <span class="field-help ocr-status" data-role="ocr-status"></span>
        </div>`;
      area.querySelector('[data-role="remove"]').addEventListener('click', () => {
        data = null; originalFile = null;
        showDrop();
        form.sync();
      });
      const ocrBtn = area.querySelector('[data-role="ocr"]');
      const status = area.querySelector('[data-role="ocr-status"]');
      ocrBtn.addEventListener('click', () => {
        ocrBtn.disabled = true;
        form.showError('');
        SC.runOcr(originalFile || data, (msg) => { status.textContent = msg; })
          .then((text) => {
            if (!text) { status.textContent = 'Não encontrei texto legível nessa imagem.'; return; }
            const cur = textarea.value.trim();
            textarea.value = cur ? cur + '\n\n' + text : text;
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            status.textContent = 'Texto inserido. Revise antes de salvar — o OCR pode errar acentos e fórmulas.';
          })
          .catch(() => { status.textContent = 'Não consegui carregar o leitor de texto. Na 1ª vez é preciso estar online.'; })
          .then(() => { ocrBtn.disabled = false; });
      });
    }

    // Entrada comum: arquivo escolhido, botão Colar ou Ctrl+V.
    function setFile(file) {
      if (!file) return;
      form.showError('');
      SC.resizeImageFile(file, 1000, 0.75).then((dataUrl) => {
        data = dataUrl; originalFile = file;
        showPreview();
        form.sync();
      }).catch(() => form.showError('Não consegui ler essa imagem. Tente outra.'));
    }

    if (data) showPreview(); else showDrop();
    return { get: () => data, setFile };
  }

  // ---------- REVISÃO: REFAZER QUESTÃO ----------
  SC.modals.redo = (m) => {
    const q = col.find('questionBank', m.id);
    if (!q) return null;
    const skill = q.skillId && state.learningSkills.find((x) => x.id === q.skillId);
    // Gabarito/resolução começam escondidos a cada rodada, para forçar a tentativa antes de espiar.
    const reveal = (what, label, shown, hasContent, shownHtml) => !hasContent ? '' : (shown
      ? shownHtml
      : `<button type="button" class="btn-chip" data-action="reveal" data-what="${what}" style="margin-bottom:1rem">${icon('eye', true)}Ver ${label}</button>`);
    const grade = (result, cls, ico, label) =>
      `<button type="button" class="quality-btn quality-btn-${cls}" data-action="grade" data-id="${q.id}" data-result="${result}">${icon(ico)}${label}</button>`;
    return {
      title: 'Refazer questão',
      body: `
        <div class="review-question-preview">
          ${q.imageData ? `<img src="${q.imageData}" alt="${esc(q.imageAlt || q.statementText || q.topic || 'Imagem da questão')}">` : ''}
          ${q.statementText ? `<p>${esc(q.statementText)}</p>` : ''}
          ${(q.subject || q.topic) ? `<p class="field-help">${esc([q.subject, q.topic].filter(Boolean).join(' · '))}</p>` : ''}
          ${skill ? `<p class="field-help"><strong>Competência:</strong> ${esc(skill.name)} · estágio ${skill.stage + 1}${skill.provisionalMastery ? ' · domínio provisório' : ''}</p>` : ''}
        </div>
        ${reveal('answer', 'gabarito', m.answer, q.answerKey,
          `<div class="review-answer-key"><span class="review-answer-key-label">Gabarito</span><span class="review-answer-key-value">${SC.formatAnswer(q.answerKey)}</span></div>`)}
        ${reveal('resolution', 'resolução', m.resolution, q.resolutionText || q.resolutionImageData,
          `<div class="review-resolution">
             <span class="review-answer-key-label">Resolução</span>
             ${q.resolutionImageData ? `<img src="${q.resolutionImageData}" alt="${esc(q.resolutionImageAlt || q.resolutionText || 'Imagem da resolução')}">` : ''}
             ${q.resolutionText ? `<p>${esc(q.resolutionText)}</p>` : ''}
           </div>`)}
        ${selectField({ name: 'representation', label: 'Tipo de problema', value: m.representation || 'same', options: [['same', 'Mesmo enunciado'], ['variant', 'Variante'], ['novel', 'Contexto novo']] })}
        ${selectField({ name: 'confidence', label: 'Confiança (opcional)', value: m.confidence || '', options: [['', 'Prefiro não informar'], ['1', 'Baixa'], ['2', 'Média'], ['3', 'Alta']] })}
        ${inputField({ name: 'activeSeconds', label: 'Tempo (opcional)', type: 'number', attrs: 'min="0" max="86400"', help: 'Segundos (ou use o relógio).' })}
        <p class="field-help" style="margin-bottom:0.5rem">Conferir depois não conta como ajuda. Se precisou do gabarito/resolução, marque “Com ajuda / hesitei”.</p>
        <div class="quality-buttons">
          ${grade('wrong', 'wrong', 'x', 'Não consegui / errei')}${grade('hard', 'hard', 'alertCircle', 'Com ajuda / hesitei')}${grade('easy', 'easy', 'check', 'Sem ajuda')}
        </div>
        <div class="modal-form-actions" style="margin-top:1.5rem">
          <button type="button" class="btn-secondary-block" data-action="close-modal">Cancelar</button>
        </div>`,
      wire() {
        const selector = document.querySelector('[name="representation"]');
        selector.addEventListener('change', () => { if (state.modal) state.modal.representation = selector.value; });
        const confidence = document.querySelector('[name="confidence"]');
        confidence.addEventListener('change', () => { if (state.modal) state.modal.confidence = confidence.value; });
      },
    };
  };

})();
