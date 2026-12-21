/**
 * Formats de score : saisie, affichage et classement. Fichier identique dans le site (boxprog) et l'app
 * (boxprog-app) : sans import, pour que les deux gardent exactement les mêmes règles. Le modifier des deux côtés.
 *
 *   time      Chrono mm:ss, le plus court gagne. Au time cap (capped), le score est le nombre de reps faites
 *             et se classe après tous les chronos terminés.
 *   rounds    Rounds + reps (AMRAP), le plus grand gagne.
 *   reps      Répétitions, le plus grand gagne.
 *   load      Charge en kg, la plus grande gagne.
 *   calories  Calories, le plus grand gagne.
 *   duration  Durée mm:ss. Le sens du tri est un réglage du bloc (score_order) : desc = la plus longue gagne.
 */
export type ScoreType = '' | 'rounds' | 'time' | 'reps' | 'load' | 'calories' | 'duration';
export type ScoreOrder = 'asc' | 'desc';

export const SCORE_TYPES: Record<ScoreType, string> = {
  '': 'Pas de score',
  time: 'Chrono (mm:ss)',
  rounds: 'Rounds + reps',
  reps: 'Répétitions',
  load: 'Charge (kg)',
  calories: 'Calories',
  duration: 'Durée (mm:ss)',
};
export const SCORE_ORDERS: Record<ScoreOrder, string> = {
  desc: 'La plus longue gagne',
  asc: 'La plus courte gagne',
};

/** Ce que le classement lit d'un score. */
export interface ScoreSort { value: number; capped?: boolean | null }

const isClock = (t: ScoreType) => t === 'time' || t === 'duration';
/** Le chrono arrêté par le time cap se saisit en répétitions. */
export const canCap = (t: ScoreType) => t === 'time';

const pad2 = (n: number) => String(n).padStart(2, '0');

export const fmtClock = (s: number) => {
  s = Math.max(0, Math.round(s));
  return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
};

/** 42,5 · 100 : deux décimales au plus, virgule française. */
export const fmtNum = (v: number) => String(Math.round(Number(v) * 100) / 100).replace('.', ',');

/** Nombre saisi : accepte la virgule, vide ou illisible = 0. */
export const parseScoreInput = (s: string) => Number(String(s).trim().replace(',', '.')) || 0;

/** Libellés des champs de saisie : un ou deux. */
export function scoreLabels(type: ScoreType, capped = false): string[] {
  if (type === 'rounds') return ['Rounds', 'Reps en plus'];
  if (type === 'time') return capped ? ['Reps faites au cap'] : ['Minutes', 'Secondes'];
  if (type === 'duration') return ['Minutes', 'Secondes'];
  if (type === 'reps') return ['Répétitions'];
  if (type === 'load') return ['Charge (kg)'];
  if (type === 'calories') return ['Calories'];
  return [];
}

/** Encodage : rounds = r*100+reps · time/duration = secondes · reps, charge, calories = valeur brute.
 *  Au time cap, la valeur est le nombre de reps. */
export function encodeScore(type: ScoreType, a: number, b: number, capped = false): number {
  if (capped && canCap(type)) return a;
  if (type === 'rounds') return a * 100 + b;
  if (isClock(type)) return a * 60 + b;
  return a;
}

export function decodeScore(type: ScoreType, v: number, capped = false): [number, number] {
  v = Number(v);
  if (capped && canCap(type)) return [v, 0];
  if (type === 'rounds') return [Math.floor(v / 100), v % 100];
  if (isClock(type)) return [Math.floor(v / 60), v % 60];
  return [v, 0];
}

/** Message d'erreur si la saisie n'est pas valide, sinon null. Un score vide (0) n'est pas une erreur ici. */
export function checkScore(type: ScoreType, a: number, b: number, capped = false): string | null {
  if (![a, b].every((n) => Number.isFinite(n) && n >= 0)) return 'Entre des nombres positifs';
  const whole = (n: number) => Number.isInteger(n);
  if (type === 'rounds') {
    if (!whole(a) || !whole(b)) return 'Rounds et reps : des nombres entiers';
    if (b > 99) return 'Reps en plus : 99 au maximum';
  } else if (isClock(type) && !(capped && canCap(type))) {
    if (!whole(a) || !whole(b)) return 'Minutes et secondes : des nombres entiers';
    if (b > 59) return 'Secondes : 59 au maximum';
  } else if (type === 'load') {
    if (Math.abs(a * 100 - Math.round(a * 100)) > 1e-6) return 'Charge : deux décimales au maximum';
    if (a > 9999) return 'Charge : 9999 kg au maximum';
  } else if (!whole(a)) {
    return 'Entre un nombre entier';
  }
  if (encodeScore(type, a, b, capped) > 99999999) return 'Score trop grand';
  return null;
}

export function showScore(type: ScoreType, v: number, capped = false): string {
  v = Number(v);
  if (capped && canCap(type)) return fmtNum(v) + ' reps (cap)';
  if (isClock(type)) return fmtClock(v);
  if (type === 'rounds') return Math.floor(v / 100) + ' + ' + (v % 100);
  if (type === 'load') return fmtNum(v) + ' kg';
  if (type === 'calories') return fmtNum(v) + ' cal';
  return fmtNum(v);
}

/** Meilleur en premier.
 *  Chrono : les terminés par temps croissant, puis ceux arrêtés au cap par reps décroissantes.
 *  Durée : selon le réglage du bloc. Les autres formats : le plus grand d'abord. */
export const compareScores = (type: ScoreType, order: ScoreOrder | null | undefined = 'desc') =>
  (x: ScoreSort, y: ScoreSort): number => {
    if (type === 'time') {
      const cx = Boolean(x.capped), cy = Boolean(y.capped);
      if (cx !== cy) return cx ? 1 : -1;
      return cx ? y.value - x.value : x.value - y.value;
    }
    if (type === 'duration' && order === 'asc') return x.value - y.value;
    return y.value - x.value;
  };
