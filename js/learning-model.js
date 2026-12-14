/* =========================================================
   Study Cycle — evidências de aprendizagem

   Tentativas são eventos append-only. Competências só são agrupadas por um
   vínculo explícito; itens sem vínculo permanecem unidades individuais.
   O agendador por competência é uma política piloto separada do SM-2 legado.
   ========================================================= */
(function () {
  'use strict';
  const SC = window.SC;
  const PILOT_VERSION = 'competency-pilot-1';
  const INTERVALS = [3, 7, 14, 30, 60, 90, 180];
  const normalize = (value) => String(value || '').trim().toLocaleLowerCase('pt-BR');

  function skillName(id) {
    const skill = (SC.state.learningSkills || []).find((x) => x.id === id);
    return skill ? skill.name : '';
  }

  function getOrCreateSkill(name, subject) {
    const label = String(name || '').trim().slice(0, 120);
    if (!label) return null;
    const subjectName = String(subject || '').trim();
    const key = normalize(label), subjectKey = normalize(subjectName);
    let skill = SC.state.learningSkills.find((x) => normalize(x.name) === key && normalize(x.subject) === subjectKey);
    if (!skill) {
      skill = { id: SC.uid(), name: label, subject: subjectName, stage: -1, nextReviewAt: Date.now(),
        lastOutcome: null, provisionalMastery: false, createdAt: Date.now(), schedulerVersion: PILOT_VERSION };
      SC.state.learningSkills = SC.state.learningSkills.concat([skill]);
    }
    return skill.id;
  }

  function parseSkillMap(text, validKeys) {
    const valid = new Set((validKeys || []).map(String));
    const specs = [], invalid = [], seen = new Set();
    String(text || '').split(/[;\n]+/).forEach((part) => {
      if (!part.trim()) return;
      const match = /^\s*(\d+[a-zA-Z]?)\s*[:=]\s*(.*?)\s*$/.exec(part);
      if (!match || !match[2]) { invalid.push(part.trim().slice(0, 24)); return; }
      const key = match[1].toLowerCase(), name = match[2].slice(0, 120);
      if (!valid.has(key) || seen.has(key)) { invalid.push(key); return; }
      seen.add(key);
      specs.push({ key, name });
    });
    return { specs, invalid };
  }

  function formatSkillMap(map, subject) {
    return Object.keys(map || {}).sort(SC.compareKeys).map((key) => {
      const id = map[key];
      const skill = SC.state.learningSkills.find((x) => x.id === id);
      return skill && (!subject || normalize(skill.subject) === normalize(subject)) ? `${key}: ${skill.name}` : '';
    }).filter(Boolean).join('\n');
  }

  function materializeSkillMap(specs, subject) {
    const map = {};
    (specs || []).forEach(({ key, name }) => { map[key] = getOrCreateSkill(name, subject); });
    return map;
  }

  function createAttempt(input, now) {
    const outcomes = ['fail', 'assisted', 'independent'];
    const representations = ['same', 'variant', 'novel', 'mixed'];
    if (!input || !outcomes.includes(input.outcome)) throw new Error('Resultado de tentativa inválido.');
    if (!input.skillId || !input.exerciseRef || typeof input.exerciseRef !== 'object') throw new Error('A tentativa precisa identificar a unidade.');
    const seconds = input.activeSeconds == null || input.activeSeconds === '' ? NaN : Number(input.activeSeconds);
    const confidence = Number(input.confidence);
    return {
      id: SC.uid(), version: 1, attemptedAt: Number.isFinite(now) ? now : Date.now(),
      skillId: String(input.skillId), exerciseRef: Object.assign({}, input.exerciseRef),
      outcome: input.outcome, representation: representations.includes(input.representation) ? input.representation : 'same',
      solutionShown: !!input.solutionShown, hintUsed: !!input.hintUsed,
      activeSeconds: Number.isFinite(seconds) && seconds >= 0 && seconds <= 86400 ? Math.round(seconds) : null,
      confidence: Number.isInteger(confidence) && confidence >= 1 && confidence <= 3 ? confidence : null,
      schedulerVersion: input.schedulerVersion || 'sm2-legacy',
    };
  }

  function applyCompetencyAttempt(skill, events, event) {
    const stage = Number.isInteger(skill.stage) ? skill.stage : -1;
    let nextStage = stage, intervalDays = 1;
    if (event.outcome === 'fail') { nextStage = -1; intervalDays = 1; }
    else if (event.outcome === 'assisted') { nextStage = Math.max(-1, stage - 1); intervalDays = 2; }
    else {
      nextStage = Math.min(INTERVALS.length - 1, stage + 1);
      intervalDays = INTERVALS[nextStage];
    }
    const recent = events.filter((x) => x.skillId === skill.id && x.attemptedAt <= event.attemptedAt)
      .sort((a, b) => a.attemptedAt - b.attemptedAt);
    let lastFail = -1;
    recent.forEach((x, i) => { if (x.outcome === 'fail') lastFail = i; });
    const evidence = recent.slice(lastFail + 1).filter((x) => x.outcome === 'independent');
    const refs = new Set(evidence.map((x) => `${x.exerciseRef.kind || ''}:${x.exerciseRef.id || ''}:${x.exerciseRef.key || ''}`));
    const times = evidence.map((x) => x.attemptedAt);
    const days = new Set(times.map((at) => SC.localDateValue(new Date(at))));
    const spansWeek = times.length > 1 && Math.max.apply(null, times) - Math.min.apply(null, times) >= 7 * 86400000;
    const hasVariant = evidence.some((x) => x.representation === 'variant' || x.representation === 'novel');
    const provisionalMastery = refs.size >= 3 && days.size >= 3 && spansWeek && hasVariant;
    return Object.assign({}, skill, { stage: nextStage, nextReviewAt: SC.addCalendarDays(event.attemptedAt, intervalDays),
      lastAttemptAt: event.attemptedAt, lastOutcome: event.outcome, provisionalMastery,
      schedulerVersion: PILOT_VERSION });
  }

  function appendAttempt(state, input, now) {
    const event = createAttempt(input, now);
    state.learningEvents = (state.learningEvents || []).concat([event]);
    const skillIndex = (state.learningSkills || []).findIndex((x) => x.id === event.skillId);
    if (skillIndex >= 0) {
      const skills = state.learningSkills.slice();
      skills[skillIndex] = applyCompetencyAttempt(skills[skillIndex], state.learningEvents, event);
      state.learningSkills = skills;
    }
    return event;
  }

  Object.assign(SC, { PILOT_VERSION, skillName, getOrCreateSkill, parseSkillMap, formatSkillMap,
    materializeSkillMap, createAttempt, applyCompetencyAttempt, appendAttempt });
})();
