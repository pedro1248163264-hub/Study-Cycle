/* =========================================================
   Study Cycle — dados
   Estado do app, persistência (IndexedDB) e helpers de coleção.

   COMO ADICIONAR UM DADO NOVO QUE PRECISA SALVAR/SINCRONIZAR:
   basta incluí-lo em SYNCED (abaixo) e no objeto `state`.
   Salvar no aparelho, carregar ao abrir e sincronizar usam essa
   mesma lista — não há mais lugar nenhum para lembrar de editar.
   ========================================================= */
(function () {
  'use strict';
  const SC = window.SC = window.SC || {};

  // ---------- O QUE É SALVO E SINCRONIZADO ----------
  // chave -> tipo esperado (valida o que vem do disco / da nuvem).
  const SYNCED = {
    schemaVersion: 'number',
    cycleStartedAt: 'number',
    subjects: 'array',
    settings: 'object',
    studyCounter: 'number',
    currentBlock: 'object',
    studyLogs: 'array',
    studySessions: 'array',
    goals: 'array',
    errorLogs: 'array',   // sem tela desde o v23 (Error Log aposentado); fica aqui só para não apagar dados antigos
    topicReviews: 'array', // sem tela desde o v15; fica aqui só para não apagar dados antigos
    exerciseLists: 'array',
    mockExams: 'array',
    questionBank: 'array',
    learningSkills: 'array',
    learningEvents: 'array',
    cycleHistory: 'array',
    isDark: 'boolean',
  };

  const DEFAULT_SETTINGS = {
    weeklyHours: 0,
    minHoursPerSubject: 1,
    streakHours: 1,          // horas seguidas na mesma matéria antes de trocar
    windowHours: 0,          // regra de diversidade: faixa de horas...
    maxSubjectsPerWindow: 0, // ...e máx. de matérias distintas nela (0 = desligada)
    listPace: 'tight',       // ritmo padrão das listas ('tight' | 'medium' | 'loose'); list.pace override
    dailyReviewMinutes: 30,   // orçamento global da tela Hoje; estimativa inicial: 3 min por exercício
    dailyAvailableMinutes: 120,
    dailyContentMinutes: 60,
    reviewMinutesPerItem: 3,
  };

  // ---------- ESTADO ----------
  const state = {
    // Dados (persistidos + sincronizados)
    schemaVersion: 3,
    subjects: [],      // { id, name, difficulty, content, importance, completedHours, colorIndex, lastStudiedAt, paused? }
    settings: Object.assign({}, DEFAULT_SETTINGS),
    studyCounter: 0,   // sobe a cada registro de tempo; desempata "há mais tempo sem estudar"
    currentBlock: null, // { subjectId, hoursDone } — bloco de horas seguidas em andamento
    studyLogs: [],     // { id, name, subject, category, status, ...campos da categoria }
    studySessions: [], // registros manuais de avanço; minutos informados, sem cronômetro implícito
    goals: [],         // metas pessoais de estudo, com prazo e progresso opcionais
    errorLogs: [],     // { id, subject, topic, description, errorType }
    mockExams: [],     // { id, name, date, minutes, rows: [{ subject, correct, total }] }
    topicReviews: [],  // LEGADO (v14): não tem mais tela; preservado nos dados
    exerciseLists: [], // { id, name, subject, pace: 'tight'|'medium'|'loose'|null (null = ritmo global), keys: ["1", "3a", "7"] (exercícios cadastrados, qualquer ordem; listas antigas têm total/reviewPick no lugar), notes, answers: { "1": "C", "3a": "12" }, pdf: { name, size } | null, progress: { wrong[], hardKeys[], doneKeys[], at } | null (salvo sozinho a cada alteração na revisão), items: { "7": { n, EF, intervalDays, lastReviewedAt, nextReviewAt, lapses, history[] }, "23a": {…} }, createdAt, n, EF, intervalDays, lastReviewedAt, nextReviewAt, history[{ at, quality, intervalDays, result }] }
    questionBank: [],  // { id, subject, topic, statementText, imageData, answerKey, resolutionText, resolutionImageData, createdAt, n, EF, intervalDays, lastReviewedAt, nextReviewAt, retired, history[] }
    learningSkills: [], // competências declaradas pelo usuário; sem inferência pela matéria
    learningEvents: [], // tentativas versionadas; histórico legado não é convertido em eventos
    cycleHistory: [], // retratos arquivados ao reiniciar um ciclo manual
    cycleStartedAt: Date.now(),
    activeMockSession: null, // sessão cronometrada é local a este aparelho, não sincronizada
    isDark: true,

    // Controle de sync (persistido só neste aparelho)
    lastModifiedAt: 0, // sobe a cada alteração local
    lastSyncedAt: 0,   // última sincronização bem-sucedida

    // Interface (nunca persistido)
    modal: null,       // { name, id?, ...dados do botão que abriu }
    sync: { status: 'idle', direction: null, error: null, storageError: null },
    ui: {
      screen: 'dashboard',
      queueDone: [],           // ids já abertos na rodada "Começar revisões"
      queuePlan: [],           // unidades reais selecionadas para a rodada em andamento
      studyLogTab: 'active',   // 'active' | 'completed'
      reviewTab: 'today',      // 'today' | 'lists' | 'questions'
      questionSubTab: 'active', // 'active' | 'graduated'
      filters: { log: {}, lists: {}, questions: {} },
    },
  };

  const typeOf = (v) => Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;

  // Migrações aditivas: preservam campos legados, não fabricam tentativas e
  // avançam o formato só depois de arquivar o estado anterior.
  function migrateData(data) {
    const out = Object.assign({}, data || {});
    const version = Number(out.schemaVersion) || 0;
    if (version > 3) throw new Error('Este backup foi criado por uma versão mais nova do Study Cycle.');
    if (!Array.isArray(out.learningSkills)) out.learningSkills = [];
    if (!Array.isArray(out.learningEvents)) out.learningEvents = [];
    if (version < 2) {
      if (!Array.isArray(out.studySessions)) out.studySessions = [];
      if (!Array.isArray(out.cycleHistory)) out.cycleHistory = [];
      if (!Number.isFinite(Number(out.cycleStartedAt))) out.cycleStartedAt = Date.now();
    }
    if (!Array.isArray(out.studySessions)) out.studySessions = [];
    if (!Array.isArray(out.cycleHistory)) out.cycleHistory = [];
    if (!Array.isArray(out.goals)) out.goals = [];
    out.schemaVersion = 3;
    out.settings = Object.assign({}, DEFAULT_SETTINGS, out.settings || {});
    return out;
  }

  function validateBackup(input) {
    const data = input && input.app === 'Study Cycle' ? input.data : input;
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('O arquivo não contém dados do Study Cycle.');
    const required = ['subjects', 'studyLogs', 'exerciseLists', 'mockExams', 'questionBank'];
    if (required.some((key) => !Array.isArray(data[key]))) throw new Error('Backup incompleto: uma ou mais coleções principais estão ausentes.');
    if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) throw new Error('As configurações do backup são inválidas.');
    if ((Number(data.schemaVersion) || 0) > 3) throw new Error('Este backup foi criado por uma versão mais nova do Study Cycle.');
    required.forEach((key) => {
      if (data[key].some((item) => !item || typeof item !== 'object' || Array.isArray(item))) throw new Error(`A coleção ${key} contém um registro inválido.`);
    });
    return migrateData(data);
  }

  function validateActiveMockSession(session) {
    if (session == null) return null;
    if (!session || typeof session !== 'object' || Array.isArray(session)
      || !session.id || !['running', 'paused', 'ready'].includes(session.status)
      || !Number.isFinite(Number(session.startedAt)) || !Number.isFinite(Number(session.durationMinutes))
      || !Number.isFinite(Number(session.elapsedSeconds)) || Number(session.durationMinutes) < 1
      || Number(session.durationMinutes) > 1440 || Number(session.elapsedSeconds) < 0 || !String(session.name || '').trim()) {
      throw new Error('A sessão cronometrada do backup é inválida.');
    }
    return Object.assign({}, session, { elapsedSeconds: Number(session.elapsedSeconds), durationMinutes: Number(session.durationMinutes),
      status: session.status === 'running' ? 'paused' : session.status,
      runningSince: null, interrupted: session.status === 'running' || !!session.interrupted });
  }

  function validateRemoteData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('A nuvem respondeu com um estado inválido; nada foi alterado.');
    const version = Number(data.schemaVersion) || 0;
    const required = ['subjects', 'settings', 'studyLogs', 'exerciseLists', 'mockExams', 'questionBank'];
    if (version >= 1) required.push('learningSkills', 'learningEvents');
    if (version >= 2) required.push('studySessions', 'cycleHistory', 'cycleStartedAt');
    if (version >= 3) required.push('goals');
    if (required.some((key) => typeOf(data[key]) !== SYNCED[key])) throw new Error('A nuvem respondeu com coleções incompletas ou inválidas; nada foi alterado.');
    Object.keys(SYNCED).forEach((key) => {
      if (key === 'currentBlock' && data[key] === null) return;
      if (data[key] !== undefined && typeOf(data[key]) !== SYNCED[key]) throw new Error(`A nuvem respondeu com um campo inválido (${key}); nada foi alterado.`);
    });
    return true;
  }

  // Copia para o estado só o que existe e tem o tipo certo. Usado ao abrir
  // o app E ao receber dados da nuvem (antes eram dois blocos duplicados).
  function applyData(d) {
    d = migrateData(d || {});
    Object.keys(SYNCED).forEach((k) => { if (typeOf(d[k]) === SYNCED[k]) state[k] = d[k]; });
    if (!d.currentBlock) state.currentBlock = null;
    state.settings = Object.assign({}, DEFAULT_SETTINGS, state.settings);
    // Matérias antigas podem não ter lastStudiedAt: 0 = "nunca estudada".
    state.subjects = state.subjects.map((s) => Object.assign({ lastStudiedAt: 0 }, s));
  }

  function pickSyncable() {
    const out = {};
    Object.keys(SYNCED).forEach((k) => { out[k] = state[k]; });
    return out;
  }

  // ---------- INDEXEDDB ----------
  const DB_NAME = 'StudyCycleDB', STORE = 'app', KEY = 'appState', FILES = 'files', BACKUPS = 'backups';
  let dbPromise = null;

  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 3); // v3: arquivo local de segurança para migrações/restaurações
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
          if (!d.objectStoreNames.contains(FILES)) d.createObjectStore(FILES);
          if (!d.objectStoreNames.contains(BACKUPS)) d.createObjectStore(BACKUPS);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      dbPromise.catch(() => { dbPromise = null; });
    }
    return dbPromise;
  }

  // opts.skipTouch: dados vindos da nuvem não contam como "alteração local".
  // opts.skipStatus: quem chamou já vai redesenhar a barra de sync.
  function saveState(opts) {
    opts = opts || {};
    if (!opts.skipTouch) state.lastModifiedAt = Date.now();
    const data = Object.assign(pickSyncable(), {
      lastModifiedAt: state.lastModifiedAt,
      lastSyncedAt: state.lastSyncedAt,
      activeMockSession: state.activeMockSession,
    });
    // Espera o fim da transação: um `put` que depois aborta não conta como salvo.
    // Falha de cota/permissão precisa aparecer na interface, nunca ser engolida.
    const saving = db().then((d) => new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(data, KEY);
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = () => reject(tx.error);
    })).then(() => { state.sync.storageError = null; return true; }, (err) => {
      state.sync.storageError = (err && err.message) || 'Falha ao gravar neste aparelho';
      if (SC.renderSyncStatus) SC.renderSyncStatus();
      return false;
    });
    if (!opts.skipStatus && SC.renderSyncStatus) SC.renderSyncStatus();
    return saving;
  }

  function archiveData(data, reason) {
    return db().then((d) => new Promise((resolve, reject) => {
      const tx = d.transaction(BACKUPS, 'readwrite');
      const at = Date.now();
      tx.objectStore(BACKUPS).put({ at, reason: reason || 'manual', data: JSON.parse(JSON.stringify(data)) }, `${at}-${Math.random().toString(36).slice(2, 8)}`);
      tx.oncomplete = () => resolve(true);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Não foi possível criar a cópia de segurança local.'));
    }));
  }

  function listLocalArchives() {
    return db().then((d) => new Promise((resolve, reject) => {
      const req = d.transaction(BACKUPS, 'readonly').objectStore(BACKUPS).openCursor(null, 'prev');
      const rows = [];
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) { resolve(rows); return; }
        const record = cursor.value || {};
        rows.push({ key: cursor.primaryKey, at: record.at || 0, reason: record.reason || 'local',
          schemaVersion: record.data && record.data.schemaVersion || 0 });
        cursor.continue();
      };
      req.onerror = () => reject(req.error || new Error('Não foi possível ler as cópias locais.'));
    }));
  }

  function exportBackup() {
    return Object.assign({ app: 'Study Cycle', backupVersion: 3, exportedAt: new Date().toISOString() }, {
      data: Object.assign(pickSyncable(), { activeMockSession: state.activeMockSession }),
    });
  }

  function restoreDataWithArchive(data, activeSession, reason) {
    const current = Object.assign(pickSyncable(), { lastModifiedAt: state.lastModifiedAt, lastSyncedAt: state.lastSyncedAt,
      activeMockSession: state.activeMockSession });
    return archiveData(current, reason).then(() => {
      applyData(data);
      state.activeMockSession = activeSession;
      state.lastModifiedAt = Date.now();
      state.lastSyncedAt = 0;
      return saveState({ skipTouch: true }).then((ok) => {
        if (!ok) {
          applyData(current);
          state.activeMockSession = current.activeMockSession;
          state.lastModifiedAt = current.lastModifiedAt;
          state.lastSyncedAt = current.lastSyncedAt;
          throw new Error('Não foi possível salvar os dados restaurados. O estado anterior foi recuperado na memória e arquivado.');
        }
        return true;
      });
    });
  }

  function restoreBackup(input) {
    let data;
    let activeSession;
    try { data = validateBackup(input); } catch (err) { return Promise.reject(err); }
    try { activeSession = validateActiveMockSession(data.activeMockSession); } catch (err) { return Promise.reject(err); }
    return restoreDataWithArchive(data, activeSession, 'before-restore');
  }

  function restoreLocalArchive(key) {
    return db().then((d) => new Promise((resolve, reject) => {
      const req = d.transaction(BACKUPS, 'readonly').objectStore(BACKUPS).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Não foi possível abrir essa cópia local.'));
    })).then((record) => {
      if (!record || !record.data) throw new Error('Essa cópia local não foi encontrada.');
      const data = validateBackup(record.data);
      const activeSession = validateActiveMockSession(record.data.activeMockSession);
      return restoreDataWithArchive(data, activeSession, 'before-local-recovery');
    });
  }

  function loadState() {
    return db().then((d) => new Promise((resolve) => {
      const req = d.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    })).catch(() => null);
  }

  // ---------- ARQUIVOS (PDFs das listas) ----------
  // LEGADO (v15/v16): PDFs antigos ficaram neste armário separado e NÃO são
  // sincronizados (o estado inteiro vai como um único JSON para a nuvem).
  // Hoje o upload é direto para a nuvem; aqui só restam get/remove para
  // migrar/resgatar o que ficou salvo em versões anteriores.
  const files = {
    get: (id) => db().then((d) => new Promise((resolve) => {
      const req = d.transaction(FILES, 'readonly').objectStore(FILES).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    })).catch(() => null),
    remove: (id) => db().then((d) => new Promise((resolve) => {
      const tx = d.transaction(FILES, 'readwrite');
      tx.objectStore(FILES).delete(id);
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = resolve; // melhor esforço: limpeza de resquício antigo
    })).catch(() => null),
  };

  // ---------- COLEÇÕES (matérias, logs, erros, tópicos, questões) ----------
  // Uma API só para as 5 listas, em vez de map/filter/concat espalhados.
  const col = {
    find: (key, id) => state[key].find((x) => x.id === id),
    // Substitui o item com o mesmo id, ou adiciona se não existir.
    put(key, item) {
      state[key] = state[key].some((x) => x.id === item.id)
        ? state[key].map((x) => (x.id === item.id ? item : x))
        : state[key].concat([item]);
    },
    // Mescla `changes` (objeto ou função item -> objeto) no item com esse id.
    patch(key, id, changes) {
      state[key] = state[key].map((x) => (x.id === id
        ? Object.assign({}, x, typeof changes === 'function' ? changes(x) : changes)
        : x));
    },
    remove(key, id) { state[key] = state[key].filter((x) => x.id !== id); },
  };

  // ---------- HELPERS ----------
  const uid = () => Math.random().toString(36).slice(2, 11);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  // Escapa texto para HTML — serve também para dentro de atributos.
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]);

  Object.assign(SC, { state, applyData, migrateData, validateBackup, validateActiveMockSession, validateRemoteData, archiveData, listLocalArchives, exportBackup, restoreBackup, restoreLocalArchive, pickSyncable, saveState, loadState, col, files, uid, esc });
})();
