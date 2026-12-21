// Règles des formats de score. Lancer : node --experimental-strip-types --test scripts/scoreFormat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkScore, compareScores, decodeScore, encodeScore, fmtClock, parseScoreInput, scoreLabels, showScore,
} from '../src/lib/scoreFormat.ts';

const rank = (type, rows, order) => [...rows].sort(compareScores(type, order)).map((r) => r.n);

test('chrono : le plus court gagne', () => {
  assert.deepEqual(rank('time', [{ n: 'a', value: 600 }, { n: 'b', value: 540 }, { n: 'c', value: 720 }]), ['b', 'a', 'c']);
});

test('chrono : les scores au time cap passent après les chronos terminés, par reps décroissantes', () => {
  const rows = [
    { n: 'cap80', value: 80, capped: true },
    { n: 'fini', value: 719 },
    { n: 'cap95', value: 95, capped: true },
    { n: 'rapide', value: 400, capped: false },
  ];
  assert.deepEqual(rank('time', rows), ['rapide', 'fini', 'cap95', 'cap80']);
});

test('reps, charge, calories, rounds : le plus grand gagne', () => {
  for (const t of ['reps', 'load', 'calories', 'rounds']) {
    assert.deepEqual(rank(t, [{ n: 'a', value: 50 }, { n: 'b', value: 90 }, { n: 'c', value: 70 }]), ['b', 'c', 'a'], t);
  }
});

test('durée : le sens du tri est un réglage du bloc', () => {
  const rows = [{ n: 'a', value: 60 }, { n: 'b', value: 120 }, { n: 'c', value: 90 }];
  assert.deepEqual(rank('duration', rows, 'desc'), ['b', 'c', 'a']);
  assert.deepEqual(rank('duration', rows), ['b', 'c', 'a']);
  assert.deepEqual(rank('duration', rows, 'asc'), ['a', 'c', 'b']);
});

test('encodage et décodage', () => {
  assert.equal(encodeScore('time', 9, 30), 570);
  assert.deepEqual(decodeScore('time', 570), [9, 30]);
  assert.equal(encodeScore('duration', 2, 5), 125);
  assert.equal(encodeScore('rounds', 7, 12), 712);
  assert.deepEqual(decodeScore('rounds', 712), [7, 12]);
  assert.equal(encodeScore('time', 85, 0, true), 85);
  assert.deepEqual(decodeScore('time', 85, true), [85, 0]);
  assert.equal(encodeScore('load', 42.5, 0), 42.5);
  assert.equal(encodeScore('reps', 30, 0), 30);
  assert.deepEqual(decodeScore('load', '42.50'), [42.5, 0]);
});

test('affichage', () => {
  assert.equal(showScore('time', 570), '09:30');
  assert.equal(showScore('time', 85, true), '85 reps (cap)');
  assert.equal(showScore('duration', 125), '02:05');
  assert.equal(showScore('rounds', 712), '7 + 12');
  assert.equal(showScore('reps', 30), '30');
  assert.equal(showScore('load', 42.5), '42,5 kg');
  assert.equal(showScore('load', '100.00'), '100 kg');
  assert.equal(showScore('calories', 120), '120 cal');
  assert.equal(fmtClock(3599), '59:59');
});

test('une saisie invalide est refusée au lieu d\'être tronquée', () => {
  assert.equal(checkScore('time', 9, 90), 'Secondes : 59 au maximum');
  assert.equal(checkScore('duration', 1, 60), 'Secondes : 59 au maximum');
  assert.equal(checkScore('rounds', 5, 100), 'Reps en plus : 99 au maximum');
  assert.ok(checkScore('time', 9.5, 0));
  assert.ok(checkScore('reps', 12.5, 0));
  assert.ok(checkScore('calories', -1, 0));
  assert.ok(checkScore('load', 42.555, 0));
  assert.equal(checkScore('load', 42.5, 0), null);
  assert.equal(checkScore('time', 12, 59), null);
  assert.equal(checkScore('time', 150, 0, true), null);
  assert.equal(checkScore('rounds', 5, 99), null);
});

test('champs de saisie', () => {
  assert.deepEqual(scoreLabels('time'), ['Minutes', 'Secondes']);
  assert.deepEqual(scoreLabels('time', true), ['Reps faites au cap']);
  assert.deepEqual(scoreLabels('duration'), ['Minutes', 'Secondes']);
  assert.deepEqual(scoreLabels('rounds'), ['Rounds', 'Reps en plus']);
  assert.equal(scoreLabels('calories').length, 1);
  assert.equal(parseScoreInput('42,5'), 42.5);
  assert.equal(parseScoreInput(''), 0);
});
