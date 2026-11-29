// Перенос physiognomy-trainer/test/srs.test.js и SRS-части test/forgot.test.js без изменения проверок.
// Новое только в конце: равенство в chooseDirection решает переданный генератор, а не Math.random().
import assert from 'node:assert/strict';
import { test } from 'vitest';
import * as SRS from '../../src/core/srs';

const { DAY, applyAnswer, newForm, decayForm } = SRS;
// Реалистичная метка времени: не 0, т.к. decayForm использует f.due как truthy-флаг.
const BASE = 1_700_000_000_000;
const NOW = 1700000000000;
const noRandom = () => {
  throw new Error('здесь генератор не нужен');
};

test('cards: верные ответы растят уровень 1,2,3 подряд', () => {
  let f = newForm();

  let r = applyAnswer(f, { ok: true, mode: 'cards', now: BASE });
  assert.equal(r.form.lvl, 1);
  f = r.form;

  r = applyAnswer(f, { ok: true, mode: 'cards', now: BASE });
  assert.equal(r.form.lvl, 2);
  f = r.form;

  r = applyAnswer(f, { ok: true, mode: 'cards', now: BASE });
  assert.equal(r.form.lvl, 3);
  assert.ok(r.form.due > BASE, 'на гейте расписания должен появиться срок в будущем');
  f = r.form;

  // сейчас lvl>=SCHEDULE_GATE(3), now всё ещё меньше due – дальше расти не должно
  r = applyAnswer(f, { ok: true, mode: 'cards', now: BASE });
  assert.equal(r.form.lvl, 3, 'до наступления due уровень не должен расти дальше');
  assert.equal(r.hint, 'Засчитано – вернётся в повторение позже');
});

test('ошибка снимает 2 уровня и переносит due на now, peak не падает', () => {
  const f = { lvl: 5, due: BASE + 10 * DAY, peak: 5, correct: 5, wrong: 0 };
  const now = BASE + 3 * DAY;
  const r = applyAnswer(f, { ok: false, mode: 'cards', now });
  assert.equal(r.form.lvl, 3);
  assert.equal(r.form.due, now);
  assert.equal(r.form.wrong, 1);
  assert.equal(r.form.peak, 5, 'peak не должен падать при ошибке');
});

test('ошибка не уходит ниже нуля', () => {
  const f = { lvl: 1, due: BASE, peak: 1, correct: 0, wrong: 0 };
  const r = applyAnswer(f, { ok: false, mode: 'cards', now: BASE });
  assert.equal(r.form.lvl, 0);
});

test('режим quiz не поднимает форму выше QUIZ_FORM_CAP (3)', () => {
  let f = newForm();
  for (let i = 0; i < 3; i++) {
    f = applyAnswer(f, { ok: true, mode: 'quiz', now: BASE }).form;
  }
  assert.equal(f.lvl, 3);

  const r = applyAnswer(f, { ok: true, mode: 'quiz', now: BASE });
  assert.equal(r.form.lvl, 3, 'quiz не должен поднимать уровень выше 3');
  assert.equal(r.hint, 'Дальше – только в режиме карточек');

  // форма, уже прокачанная карточками выше кепа quiz – quiz её не роняет и не растит дальше
  const strong = { lvl: 7, due: BASE, peak: 7, correct: 0, wrong: 0 };
  const r2 = applyAnswer(strong, { ok: true, mode: 'quiz', now: BASE });
  assert.equal(r2.form.lvl, 7);
});

test('trouble: верный ответ по слабой форме сразу подтягивает её до SCHEDULE_GATE', () => {
  const f = { lvl: 1, due: 0, peak: 1, correct: 0, wrong: 2 };
  const r = applyAnswer(f, { ok: true, mode: 'trouble', now: BASE });
  assert.equal(r.form.lvl, 3);
  assert.equal(r.form.peak, 3);
  assert.equal(r.hint, 'Закреплено');
});

test('decayForm снижает уровень после просрочки grace-окна, peak сохраняется', () => {
  const f = { lvl: 5, due: BASE, peak: 5, correct: 10, wrong: 0 };
  // grace для lvl=5: max(2, 2*INTERVAL_DAYS[5]) = max(2, 2*3) = 6 дней
  const now = BASE + 6 * DAY + DAY; // на день дальше окна прощения – ровно один шаг распада
  decayForm(f, now);
  assert.equal(f.lvl, 4);
  assert.equal(f.peak, 5, 'peak должен сохраняться при распаде');
});

test('decayForm ничего не делает, пока просрочка внутри grace-окна', () => {
  const f = { lvl: 5, due: BASE, peak: 5, correct: 0, wrong: 0 };
  const now = BASE + 3 * DAY; // меньше grace-окна (6 дней)
  decayForm(f, now);
  assert.equal(f.lvl, 5);
});

test('decayForm может пройти несколько шагов подряд при долгом отсутствии', () => {
  const f = { lvl: 5, due: BASE, peak: 5, correct: 0, wrong: 0 };
  const now = BASE + 400 * DAY;
  decayForm(f, now);
  assert.equal(f.lvl, 0);
  assert.equal(f.peak, 5, 'peak сохраняется даже после полного распада');
});

test('peak сохраняется и интервал переучивания вдвое короче обычного', () => {
  // форма когда-то доросла до peak=5, затем ошиблись – lvl упал до 3
  const afterMistake = { lvl: 3, due: BASE, peak: 5, correct: 5, wrong: 1 };
  const relearn = applyAnswer(afterMistake, { ok: true, mode: 'cards', now: BASE });
  // переход 3 -> 4 при peak=5: обычный интервал INTERVAL_DAYS[4]=2 дня, при переучивании ceil(2/2)=1
  assert.equal(relearn.form.lvl, 4);
  assert.equal(relearn.form.peak, 5);
  assert.equal(relearn.form.due - BASE, 1 * DAY, 'при переучивании интервал должен быть вдвое короче');

  // для сравнения: свежий рост до того же уровня 4 без более высокого peak – интервал полный
  const fresh = { lvl: 3, due: BASE, peak: 3, correct: 3, wrong: 0 };
  const freshGrow = applyAnswer(fresh, { ok: true, mode: 'cards', now: BASE });
  assert.equal(freshGrow.form.lvl, 4);
  assert.equal(freshGrow.form.due - BASE, 2 * DAY, 'без переучивания интервал полный');
});

test('minLvl, stageOf и chooseDirection согласованы между собой', () => {
  const p = {
    fwd: { lvl: 2, due: 0, peak: 2, correct: 0, wrong: 0 }, // ниже гейта – всегда "due"
    rev: { lvl: 7, due: BASE + 1000 * DAY, peak: 7, correct: 0, wrong: 0 }, // высокий уровень, срок далеко впереди
    lastSeen: 0,
  };
  assert.equal(SRS.minLvl(p), 2);
  assert.equal(SRS.stageOf(p), 'learning'); // минимум определяет стадию карточки

  assert.equal(SRS.stageOf({ fwd: newForm(), rev: newForm() }), 'new');
  assert.equal(SRS.stageOf({ fwd: { ...newForm(), lvl: 10 }, rev: { ...newForm(), lvl: 10 } }), 'gold');

  // chooseDirection: fwd просрочена (formDue=true) и слабее – должна перевешивать rev, у которой срок ещё не наступил
  const dir = SRS.chooseDirection(p, BASE, noRandom);
  assert.equal(dir, 'fwd');
});

test('formDue и isReviewDue: ниже гейта расписания форма всегда доступна', () => {
  const f = { lvl: 2, due: BASE + 1000 * DAY, peak: 2, correct: 0, wrong: 0 };
  assert.equal(SRS.formDue(f, BASE), true, 'ниже SCHEDULE_GATE due не важен');
  assert.equal(SRS.isReviewDue(f, BASE), false, 'isReviewDue требует lvl>=SCHEDULE_GATE');
});

// --- из test/forgot.test.js ---

test('grade «forgot»: минус один уровень, ревью немедленно, peak и счётчики не тронуты', () => {
  const form = { lvl: 5, due: NOW + 5 * SRS.DAY, peak: 5, correct: 10, wrong: 1 };
  const r = SRS.applyAnswer(form, { grade: 'forgot', mode: 'cards', now: NOW });
  assert.equal(r.form.lvl, 4);
  assert.equal(r.form.due, NOW);
  assert.equal(r.form.peak, 5);
  assert.equal(r.form.correct, 10);
  assert.equal(r.form.wrong, 1);
  assert.equal(form.lvl, 5); // исходная форма не мутирована
});

test('grade «forgot» на нулевом уровне не уходит в минус', () => {
  const r = SRS.applyAnswer(SRS.newForm(), { grade: 'forgot', mode: 'cards', now: NOW });
  assert.equal(r.form.lvl, 0);
  assert.equal(r.form.due, NOW);
});

test('после «forgot» верный ответ возвращает уровень (форма снова due)', () => {
  const dropped = SRS.applyAnswer(
    { lvl: 5, due: NOW + 3 * SRS.DAY, peak: 5, correct: 0, wrong: 0 },
    { grade: 'forgot', mode: 'cards', now: NOW },
  ).form;
  const r = SRS.applyAnswer(dropped, { grade: 'yes', mode: 'cards', now: NOW });
  assert.equal(r.form.lvl, 5);
  assert.equal(r.form.peak, 5);
});

test('обратная совместимость: ok эквивалентен grade yes/no', () => {
  const viaOk = SRS.applyAnswer(SRS.newForm(), { ok: true, mode: 'cards', now: NOW });
  const viaGrade = SRS.applyAnswer(SRS.newForm(), { grade: 'yes', mode: 'cards', now: NOW });
  assert.deepEqual(viaOk.form, viaGrade.form);

  const failOk = SRS.applyAnswer({ lvl: 4, due: 0, peak: 4, correct: 0, wrong: 0 }, { ok: false, mode: 'cards', now: NOW });
  const failGrade = SRS.applyAnswer({ lvl: 4, due: 0, peak: 4, correct: 0, wrong: 0 }, { grade: 'no', mode: 'cards', now: NOW });
  assert.deepEqual(failOk.form, failGrade.form);
  assert.equal(failOk.form.lvl, 2); // «не знал» по-прежнему срезает два уровня
});

// --- новое в переносе ---

test('константы те же, что в physiognomy-trainer/js/srs.js', () => {
  assert.equal(SRS.DAY, 86400000);
  assert.equal(SRS.FORM_MAX, 10);
  assert.equal(SRS.QUIZ_FORM_CAP, 3);
  assert.equal(SRS.SCHEDULE_GATE, 3);
  assert.deepEqual(SRS.INTERVAL_DAYS, [0, 0, 0, 1, 2, 3, 3, 4, 5, 6, 21]);
  assert.deepEqual(SRS.STAGE_MIN, { learning: 1, working: 3, known: 7, gold: 10 });
});

test('chooseDirection: точное равенство решает переданный генератор', () => {
  const p = { fwd: newForm(), rev: newForm() };
  assert.equal(SRS.chooseDirection(p, BASE, () => 0.1), 'fwd');
  assert.equal(SRS.chooseDirection(p, BASE, () => 0.9), 'rev');
});

test('стадии: учу от 1, в работе от 3, знаю от 7, золото на 10 – по слабейшей форме', () => {
  const at = (fwd: number, rev: number) => SRS.stageOf({ fwd: { ...newForm(), lvl: fwd }, rev: { ...newForm(), lvl: rev } });
  assert.equal(at(1, 9), 'learning');
  assert.equal(at(3, 4), 'working');
  assert.equal(at(7, 10), 'known');
  assert.equal(at(10, 10), 'gold');
  assert.equal(at(0, 10), 'new');
});
