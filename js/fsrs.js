/* =========================================================
   Study Cycle — FSRS (opcional, convive com o SM-2)

   FSRS-6 em dias inteiros, sem "passos de aprendizado": cada exercício ou
   questão tem Estabilidade (S: dias até a chance de lembrar cair a 90%) e
   Dificuldade (D: 1–10), recalculadas a cada revisão.

   Notas do app -> notas do FSRS
     errou (quality 1)               -> 1 Again  (volta amanhã, como sempre)
     com dificuldade/ajuda (3)       -> 2 Hard
     tranquilo (5)                   -> 3 Good
   (4 Easy existe no motor, mas nenhum botão gera essa nota.)

   O estado (S, D) NÃO é guardado: é recalculado do histórico (history[]) de
   cada item. Por isso trocar os parâmetros reaproveita todo o histórico.

   Parâmetros (pesos w[0..20])
     base      FSRS-6 oficial, com a estabilidade inicial ajustada ao que o app
               já fazia (errou 1 dia, dificuldade 2, tranquilo 5).
     official  FSRS-6 padrão (treinado em cartões de memória do Anki).
     custom    ajustado ao seu histórico pelo otimizador abaixo.

   Otimizador: minimiza o erro de previsão (log-loss) das suas revisões com
   Adam + gradiente numérico, ancorado nos parâmetros de partida por uma
   penalidade (poucos dados => quase não sai da base). Só aceita o resultado se
   melhorar nas revisões mais recentes, que ficam de fora do treino.
   ========================================================= */
(function () {
  'use strict';
  const SC = window.SC = window.SC || {};

  // Pesos oficiais do FSRS-6 (py-fsrs 6.3.5).
  const OFFICIAL_W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722,
    0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
  // Base do Study Cycle: o oficial com dois ajustes, para o FSRS não começar "perdido".
  //  - w0..w3, estabilidade inicial (dias, com 90% de retenção): errou 1 · com dificuldade 2 ·
  //    tranquilo 5 · fácil 12, o que o app já fazia na 1ª revisão.
  //  - w8, quanto a estabilidade cresce a cada acerto: o oficial (1,87) foi treinado em cartões
  //    do Anki e dá 5 → 23 → 89 dias para acertos tranquilos seguidos; com 0,9 sai 5 → 12 → 26 →
  //    54 → 104 → 180, perto do SM-2 que você já usava (5 → 11 → 25 → 57 → 133). Dali em diante
  //    o FSRS solta ou aperta conforme os seus acertos e erros (e o otimizador ajusta o resto).
  const BASE_W = OFFICIAL_W.slice();
  BASE_W[0] = 1; BASE_W[1] = 2; BASE_W[2] = 5; BASE_W[3] = 12; BASE_W[8] = 0.9;

  const LOWER = [0.001, 0.001, 0.001, 0.001, 1, 0.001, 0.001, 0.001, 0, 0, 0.001, 0.001, 0.001, 0.001, 0, 0, 1, 0, 0, 0, 0.1];
  const UPPER = [100, 100, 100, 100, 10, 4, 4, 0.75, 4.5, 0.8, 3.5, 5, 0.25, 0.9, 4, 1, 6, 2, 2, 0.8, 0.8];

  const MAX_DAYS = 180;          // mesmo teto do SM-2 do app
  const DEFAULT_RETENTION = 0.9;
  const RETENTIONS = [0.8, 0.85, 0.9, 0.93, 0.95];
  const MIN_COUNTED = 60;        // revisões com intervalo >= 1 dia para otimizar
  const AUTO_EVERY = 40;         // novas revisões entre ajustes automáticos
  const MS_DAY = 86400000;

  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const startOfDay = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayDiff = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / MS_DAY);
  const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + Math.max(0, Math.round(n))); return d.getTime(); };

  // ---------- NÚCLEO MATEMÁTICO ----------
  // Fecha sobre os pesos uma vez e reaproveita (o otimizador chama isto milhares de vezes).
  function makeStepper(w) {
    const decay = -w[20];
    const factor = Math.pow(0.9, 1 / decay) - 1;
    const e8 = Math.exp(w[8]);
    const easyD = w[4] - Math.exp(w[5] * 3) + 1; // dificuldade inicial de "Easy" sem clamp
    const e1718 = Math.exp(w[17] * w[18]);
    const out = { s: 0, d: 0 };
    return {
      out,
      retrievability: (t, s) => Math.pow(1 + factor * t / s, decay),
      interval(s, retention, maxDays) {
        const raw = (s / factor) * (Math.pow(retention, 1 / decay) - 1);
        return clamp(Math.round(raw), 1, maxDays || MAX_DAYS);
      },
      // primeira revisão do item
      init(rating) {
        out.s = Math.max(w[rating - 1], 0.001);
        out.d = clamp(w[4] - Math.exp(w[5] * (rating - 1)) + 1, 1, 10);
      },
      // revisão seguinte, `t` dias depois da anterior (0 = no mesmo dia)
      step(s, d, rating, t) {
        let ns;
        if (t < 1) {
          let inc = Math.exp(w[17] * (rating - 3 + w[18])) * Math.pow(s, -w[19]);
          if (rating >= 2) inc = Math.max(inc, 1);
          ns = s * inc;
        } else {
          const r = Math.pow(1 + factor * t / s, decay);
          if (rating === 1) {
            const long = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
            ns = Math.min(long, s / e1718);
          } else {
            const hard = rating === 2 ? w[15] : 1, easy = rating === 4 ? w[16] : 1;
            ns = s * (1 + e8 * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hard * easy);
          }
        }
        const delta = -(w[6] * (rating - 3));
        const nd = w[7] * easyD + (1 - w[7]) * (d + (10 - d) * delta / 9);
        out.s = Math.max(ns, 0.001);
        out.d = clamp(nd, 1, 10);
      },
    };
  }

  // ---------- NOTAS E HISTÓRICO ----------
  const ratingFromQuality = (q) => (q < 3 ? 1 : q < 5 ? 2 : 3);
  function ratingOfEntry(e) {
    if (!e) return null;
    if (e.result === 'wrong') return 1;
    if (e.result === 'hard') return 2;
    if (e.result === 'easy') return 3;
    if (Number.isFinite(e.quality)) return ratingFromQuality(e.quality);
    return null;
  }

  // Revisões do item em ordem: [{ at, r }]. Sem histórico mas com data de revisão
  // (dado muito antigo), vira uma única revisão estimada pelo estado SM-2.
  function eventsOf(item) {
    const ev = [];
    ((item && item.history) || []).forEach((e) => {
      const r = ratingOfEntry(e);
      if (r && Number.isFinite(e.at)) ev.push({ at: e.at, r });
    });
    ev.sort((a, b) => a.at - b.at);
    if (!ev.length && item && Number.isFinite(item.lastReviewedAt) && item.lastReviewedAt > 0) {
      ev.push({ at: item.lastReviewedAt, r: item.n === 0 ? 1 : 3 });
    }
    return ev;
  }

  // ---------- CONFIGURAÇÃO ----------
  function validWeights(w) {
    return Array.isArray(w) && w.length === 21 && w.every((x) => Number.isFinite(x));
  }
  function presetWeights(preset, custom) {
    if (preset === 'official') return OFFICIAL_W.slice();
    if (preset === 'custom' && validWeights(custom)) return custom.map((x, i) => clamp(x, LOWER[i], UPPER[i]));
    return BASE_W.slice();
  }
  const weightsFor = (s) => presetWeights(s && s.fsrsPreset, s && s.fsrsWeights);
  const retentionOf = (s) => {
    const r = Number(s && s.fsrsRetention);
    return Number.isFinite(r) && r >= 0.7 && r <= 0.97 ? r : DEFAULT_RETENTION;
  };
  // null quando o FSRS está desligado (quem chama cai no SM-2).
  function config(settings) {
    if (!settings || settings.scheduler !== 'fsrs') return null;
    return { algo: 'fsrs', w: weightsFor(settings), retention: retentionOf(settings), maxDays: MAX_DAYS };
  }

  // ---------- AGENDAR ----------
  // Resultado de aplicar `rating` ao item agora. Não altera o item.
  //   { s, d, intervalDays }  (errou sempre volta em 1 dia)
  function next(item, rating, now, cfg) {
    const st = makeStepper(cfg.w);
    const ev = eventsOf(item);
    let s = 0, d = 0;
    ev.forEach((e, i) => {
      if (i === 0) { st.init(e.r); } else { st.step(s, d, e.r, dayDiff(ev[i - 1].at, e.at)); }
      s = st.out.s; d = st.out.d;
    });
    if (!ev.length) st.init(rating);
    else st.step(s, d, rating, Math.max(0, dayDiff(ev[ev.length - 1].at, now)));
    return { s: st.out.s, d: st.out.d, intervalDays: rating === 1 ? 1 : st.interval(st.out.s, cfg.retention, cfg.maxDays) };
  }

  // Estado atual do item (para mostrar chance de lembrar etc.).
  function stateOf(item, cfg, now) {
    const st = makeStepper(cfg.w);
    const ev = eventsOf(item);
    if (!ev.length) return null;
    let s = 0, d = 0;
    ev.forEach((e, i) => {
      if (i === 0) st.init(e.r); else st.step(s, d, e.r, dayDiff(ev[i - 1].at, e.at));
      s = st.out.s; d = st.out.d;
    });
    const last = ev[ev.length - 1];
    const t = Math.max(0, dayDiff(last.at, now || Date.now()));
    return { s, d, lastAt: last.at, lastRating: last.r, retrievability: st.retrievability(t, s),
      intervalDays: last.r === 1 ? 1 : st.interval(s, cfg.retention, cfg.maxDays) };
  }

  // Recalcula o vencimento de TODOS os itens a partir do histórico (ao ligar o FSRS,
  // trocar retenção ou parâmetros). Itens sem nenhuma revisão não mudam.
  function rescheduleAll(state, cfg, now) {
    now = Number.isFinite(now) ? now : Date.now();
    let changed = 0;
    const redo = (item) => {
      const info = stateOf(item, cfg, now);
      if (!info) return item;
      const days = info.intervalDays, due = addDays(info.lastAt, days);
      if (days === item.intervalDays && due === item.nextReviewAt) return item;
      changed += 1;
      return Object.assign({}, item, { intervalDays: days, nextReviewAt: due });
    };
    const lists = (state.exerciseLists || []).map((l) => {
      if (!l.items || typeof l.items !== 'object') return l;
      const items = {};
      Object.keys(l.items).forEach((k) => { items[k] = redo(l.items[k]); });
      const nl = Object.assign({}, l, { items });
      if (SC.listNextAt) {
        nl.nextReviewAt = SC.listNextAt(nl, now, state.settings && state.settings.listPace);
        nl.intervalDays = Math.max(1, dayDiff(now, nl.nextReviewAt || now));
      }
      return nl;
    });
    const questions = (state.questionBank || []).map((q) => (q.retired ? q : redo(q)));
    return { lists, questions, changed };
  }

  // ---------- DADOS PARA OTIMIZAR ----------
  // Cada exercício de lista e cada questão é um "cartão" com sua sequência de revisões.
  function collectCards(state) {
    const cards = [];
    const add = (item) => {
      const ev = eventsOf(item);
      if (ev.length < 2) return;
      cards.push({ at: ev.map((e) => e.at), r: ev.map((e) => e.r),
        el: ev.map((e, i) => (i ? dayDiff(ev[i - 1].at, e.at) : 0)) });
    };
    (state.exerciseLists || []).forEach((l) => {
      if (l.items && typeof l.items === 'object') Object.keys(l.items).forEach((k) => add(l.items[k]));
    });
    (state.questionBank || []).forEach(add);
    return cards;
  }

  // Erro médio de previsão. Só pontua revisões com >= 1 dia desde a anterior e
  // cuja data cai em [from, to). O estado sempre é recalculado desde a 1ª revisão.
  function evaluate(cards, w, from, to) {
    const st = makeStepper(w);
    const lo = Number.isFinite(from) ? from : -Infinity, hi = Number.isFinite(to) ? to : Infinity;
    let loss = 0, n = 0, pred = 0, yes = 0;
    for (let c = 0; c < cards.length; c++) {
      const { at, r, el } = cards[c];
      let s = 0, d = 0;
      for (let i = 0; i < r.length; i++) {
        if (i === 0) { st.init(r[i]); } else {
          const t = el[i];
          if (t >= 1 && at[i] >= lo && at[i] < hi) {
            const p = clamp(st.retrievability(t, s), 1e-6, 1 - 1e-6);
            const y = r[i] > 1 ? 1 : 0;
            loss -= y ? Math.log(p) : Math.log(1 - p);
            pred += p; yes += y; n += 1;
          }
          st.step(s, d, r[i], t);
        }
        s = st.out.s; d = st.out.d;
      }
    }
    return { loss, n, mean: n ? loss / n : 0, predicted: n ? pred / n : 0, observed: n ? yes / n : 0 };
  }

  function countedOf(cards) {
    let n = 0;
    cards.forEach((c) => { for (let i = 1; i < c.el.length; i++) if (c.el[i] >= 1) n += 1; });
    return n;
  }

  // ---------- OTIMIZADOR ----------
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const PRIOR = 3; // força da âncora nos parâmetros de partida

  async function fit(cards, anchor, start, win, opts) {
    opts = opts || {};
    const iters = opts.iters || 150, lr = 0.03, h = 1e-3;
    const scale = anchor.map((x) => Math.max(Math.abs(x), 0.3));
    const zlo = anchor.map((x, i) => (LOWER[i] - x) / scale[i]);
    const zhi = anchor.map((x, i) => (UPPER[i] - x) / scale[i]);
    const probe = evaluate(cards, start, win.from, win.to);
    if (!probe.n) return { w: start.slice(), n: 0 };
    // parâmetros que os dados não conseguem mexer (ninguém marca "fácil"; sem revisão no mesmo dia)
    const used4 = cards.some((c) => c.r.some((x, i) => i > 0 && x === 4) || c.r[0] === 4);
    const sameDay = cards.some((c) => c.el.some((t, i) => i > 0 && t < 1));
    const active = [];
    for (let i = 0; i < 21; i++) {
      if ((i === 3 || i === 16) && !used4) continue;
      if (i === 19 && !sameDay) continue;
      active.push(i);
    }
    const toW = (z) => z.map((v, i) => anchor[i] + v * scale[i]);
    const J = (z) => {
      const e = evaluate(cards, toW(z), win.from, win.to);
      let pen = 0;
      for (let i = 0; i < 21; i++) pen += z[i] * z[i];
      return (e.loss + PRIOR * pen) / e.n;
    };
    let z = start.map((x, i) => clamp((x - anchor[i]) / scale[i], zlo[i], zhi[i]));
    const m = new Array(21).fill(0), v = new Array(21).fill(0);
    let best = z.slice(), bestJ = J(z), prevJ = bestJ, still = 0;
    for (let it = 1; it <= iters; it++) {
      const g = new Array(21).fill(0);
      active.forEach((i) => {
        const keep = z[i];
        z[i] = clamp(keep + h, zlo[i], zhi[i]); const up = J(z);
        z[i] = clamp(keep - h, zlo[i], zhi[i]); const dn = J(z);
        const span = (clamp(keep + h, zlo[i], zhi[i]) - clamp(keep - h, zlo[i], zhi[i])) || 1;
        z[i] = keep;
        g[i] = (up - dn) / span;
      });
      active.forEach((i) => {
        m[i] = 0.9 * m[i] + 0.1 * g[i];
        v[i] = 0.999 * v[i] + 0.001 * g[i] * g[i];
        const mh = m[i] / (1 - Math.pow(0.9, it)), vh = v[i] / (1 - Math.pow(0.999, it));
        z[i] = clamp(z[i] - lr * mh / (Math.sqrt(vh) + 1e-8), zlo[i], zhi[i]);
      });
      const cur = J(z);
      if (cur < bestJ) { bestJ = cur; best = z.slice(); }
      still = Math.abs(prevJ - cur) < 1e-7 ? still + 1 : 0;
      prevJ = cur;
      if (still >= 8) break;
      if (opts.onProgress && it % 5 === 0) opts.onProgress(it / iters);
      if (it % 3 === 0) await tick();
    }
    return { w: toW(best).map((x, i) => clamp(x, LOWER[i], UPPER[i])), n: probe.n };
  }

  const round4 = (x) => Math.round(x * 1e4) / 1e4;

  // Ajusta os pesos ao histórico. Devolve:
  //   { status: 'insufficient', counted, needed }
  //   { status: 'unchanged', ... }  (sem melhora nas revisões recentes)
  //   { status: 'improved', w, meta }
  async function optimize(state, opts) {
    opts = opts || {};
    const cards = collectCards(state);
    const counted = countedOf(cards);
    if (counted < MIN_COUNTED) return { status: 'insufficient', counted, needed: MIN_COUNTED };
    const settings = state.settings || {};
    const anchorPreset = settings.fsrsPreset === 'official' ? 'official' : 'base';
    const anchor = presetWeights(anchorPreset);
    const current = weightsFor(settings);

    // Separa as ~20% revisões mais recentes para conferir se o ajuste vale a pena.
    const times = [];
    cards.forEach((c) => c.el.forEach((t, i) => { if (i > 0 && t >= 1) times.push(c.at[i]); }));
    times.sort((a, b) => a - b);
    const cut = times[Math.floor(times.length * 0.8)];
    const trainWin = { from: -Infinity, to: cut }, testWin = { from: cut, to: Infinity };

    const trained = await fit(cards, anchor, current, trainWin, { iters: 150,
      onProgress: (p) => opts.onProgress && opts.onProgress(p * 0.6) });
    const testBefore = evaluate(cards, current, cut, Infinity);
    const testAfter = evaluate(cards, trained.w, cut, Infinity);
    if (!(testAfter.mean < testBefore.mean - 0.001)) {
      return { status: 'unchanged', counted, testBefore: round4(testBefore.mean), testAfter: round4(testAfter.mean) };
    }
    // Vale a pena: refaz o ajuste com todas as revisões, partindo do que já funcionou.
    const all = await fit(cards, anchor, trained.w, { from: -Infinity, to: Infinity }, { iters: 80,
      onProgress: (p) => opts.onProgress && opts.onProgress(0.6 + p * 0.4) });
    const before = evaluate(cards, current, -Infinity, Infinity);
    const after = evaluate(cards, all.w, -Infinity, Infinity);
    return { status: 'improved', w: all.w.map(round4), meta: {
      at: Date.now(), counted, loss0: round4(before.mean), loss1: round4(after.mean),
      test0: round4(testBefore.mean), test1: round4(testAfter.mean),
      observed: round4(after.observed), predicted: round4(after.predicted) } };
  }

  // Panorama para a tela de configurações.
  function summary(state) {
    const cards = collectCards(state);
    const w = weightsFor(state.settings);
    const e = evaluate(cards, w, -Infinity, Infinity);
    return { cards: cards.length, counted: e.n, needed: MIN_COUNTED, observed: e.observed, predicted: e.predicted,
      loss: e.mean, meta: (state.settings && state.settings.fsrsMeta) || null,
      preset: (state.settings && state.settings.fsrsPreset) || 'base' };
  }

  // Aplica o resultado de optimize() ao estado (configurações + reagendamento).
  function applyResult(state, result) {
    if (!result || result.status !== 'improved') return 0;
    state.settings = Object.assign({}, state.settings, { fsrsWeights: result.w, fsrsPreset: 'custom', fsrsMeta: result.meta });
    const cfg = config(state.settings);
    if (!cfg) return 0;
    const r = rescheduleAll(state, cfg, Date.now());
    state.exerciseLists = r.lists; state.questionBank = r.questions;
    return r.changed;
  }

  // Chamado ao abrir o app: ajusta sozinho a cada ~40 revisões novas (no máx. 1x por dia).
  let autoRunning = false;
  async function maybeAutoOptimize() {
    const st = SC.state;
    if (autoRunning || !st || !config(st.settings) || st.settings.fsrsAuto === false || st.modal) return null;
    const meta = st.settings.fsrsMeta;
    if (meta && Date.now() - (meta.at || 0) < MS_DAY) return null;
    const counted = countedOf(collectCards(st));
    if (counted < MIN_COUNTED || (meta && counted < (meta.counted || 0) + AUTO_EVERY)) return null;
    autoRunning = true;
    try {
      const res = await optimize(st);
      if (res.status === 'improved') {
        applyResult(st, res);
      } else {
        // Registra a tentativa para não repetir antes de juntar mais revisões.
        st.settings = Object.assign({}, st.settings, { fsrsMeta: Object.assign({}, meta || {}, { at: Date.now(), counted }) });
      }
      SC.saveState();
      if (SC.render && !st.modal) SC.render({ screenOnly: true });
      if (res.status === 'improved' && SC.toast) SC.toast(`FSRS ajustado ao seu histórico (${counted} revisões).`);
      return res;
    } finally { autoRunning = false; }
  }

  SC.fsrs = { OFFICIAL_W, BASE_W, LOWER, UPPER, RETENTIONS, DEFAULT_RETENTION, MAX_DAYS, MIN_COUNTED,
    makeStepper, ratingFromQuality, ratingOfEntry, eventsOf, validWeights, presetWeights, weightsFor, retentionOf,
    config, next, stateOf, rescheduleAll, collectCards, evaluate, optimize, summary, applyResult, maybeAutoOptimize };
})();
