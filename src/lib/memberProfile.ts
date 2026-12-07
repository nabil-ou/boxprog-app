import { allWithStatus, recentUnlocked, type AthleteSex, type BadgeWithStatus } from '@/lib/badges';
import {
  PR_MOVEMENTS,
  bestRecord,
  getMovement,
  groupByFamily,
  type PersonalRecord,
  type PrCategory,
  type PrFamily,
  type PrMovement,
} from '@/lib/records';
import { errMsg, supabase } from '@/lib/supabase';

export type PublicRecord = {
  id: string;
  movement_id: string;
  value: number;
  performed_on: string;
  created_at: string;
};

/** Fiche visible par les adhérents de la box : nom choisi, photo, PR (les trophées en découlent). */
export type MemberProfile = {
  displayName: string;
  avatarUrl: string | null;
  /** PR visibles des autres adhérents (toujours vrai sur sa propre fiche côté serveur). */
  shareRecords: boolean;
  /** Collection de trophées visible des autres adhérents. */
  shareCollection: boolean;
  records: PublicRecord[];
  /** Barème H/F de ses trophées de course (null : non renseigné). */
  sex: AthleteSex | null;
};

const cache = new Map<string, MemberProfile>();

function cacheKey(boxId: string, userId: string) {
  return `${boxId}:${userId}`;
}

export function peekMemberProfile(boxId: string, userId: string) {
  return cache.get(cacheKey(boxId, userId)) ?? null;
}

function asRecords(value: unknown): PublicRecord[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id : '';
    const movementId = typeof row.movement_id === 'string' ? row.movement_id : '';
    const amount = Number(row.value);
    const performedOn = typeof row.performed_on === 'string' ? row.performed_on.slice(0, 10) : '';
    const createdAt = typeof row.created_at === 'string' ? row.created_at : '';
    if (!id || !movementId || !Number.isFinite(amount) || !performedOn) return [];
    return [{ id, movement_id: movementId, value: amount, performed_on: performedOn, created_at: createdAt }];
  });
}

export async function loadMemberProfile(boxId: string, userId: string): Promise<MemberProfile> {
  const [{ data, error }, membership] = await Promise.all([
    supabase.rpc('member_public_profile', { p_box: boxId, p_user: userId }),
    // Lisible par les adhérents de la box (comme au classement) ; sans lui, barème par défaut.
    supabase.from('memberships').select('sex').eq('box_id', boxId).eq('user_id', userId).maybeSingle(),
  ]);
  if (error) throw new Error(errMsg(error));
  const sex = membership.data?.sex;
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Adhérent introuvable');
  const profile: MemberProfile = {
    displayName: typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name.trim() : 'Adhérent',
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    // Avant la migration du partage, seul is_public existe et vaut pour les deux.
    shareRecords: typeof row.share_records === 'boolean' ? row.share_records : row.is_public !== false,
    shareCollection: typeof row.share_collection === 'boolean' ? row.share_collection : row.is_public !== false,
    records: asRecords(row.records),
    sex: sex === 'F' || sex === 'H' ? sex : null,
  };
  cache.set(cacheKey(boxId, userId), profile);
  return profile;
}

export function asPersonalRecords(records: PublicRecord[], movementId: string): PersonalRecord[] {
  return toPersonalRecords(records.filter((row) => row.movement_id === movementId));
}

/** Meilleure valeur par mouvement connu du catalogue ou épreuve de la box (`extra`). */
export function bestValues(records: PublicRecord[], extra: PrMovement[] = []): Record<string, number> {
  const grouped = new Map<string, PersonalRecord[]>();
  for (const row of records) {
    if (!getMovement(row.movement_id, extra)) continue;
    const list = grouped.get(row.movement_id) ?? [];
    list.push({ ...row, note: '' });
    grouped.set(row.movement_id, list);
  }
  const values: Record<string, number> = {};
  for (const [id, rows] of grouped) {
    const movement = getMovement(id, extra);
    const best = movement ? bestRecord(rows, movement.unit) : undefined;
    if (best) values[id] = best.value;
  }
  return values;
}

export function prGroups(
  records: PublicRecord[],
  category: PrCategory,
  extra: PrMovement[] = [],
): { family: PrFamily; items: PrMovement[] }[] {
  const values = bestValues(records, extra);
  return groupByFamily(
    [...PR_MOVEMENTS, ...extra].filter((movement) => movement.category === category && values[movement.id] != null),
  );
}

/** PR de l'adhérent au format des tiens (sans note). */
export function toPersonalRecords(records: PublicRecord[]): PersonalRecord[] {
  return records.map((row) => ({ ...row, note: '' }));
}

/** Tous les trophées du catalogue, avec le niveau atteint par l'adhérent (barème de son sexe). */
export function memberBadges(records: PublicRecord[], sex: AthleteSex | null): BadgeWithStatus[] {
  return allWithStatus(toPersonalRecords(records), sex);
}

/** Trophées débloqués par les PR de l'adhérent, du plus récent au plus ancien. */
export function memberTrophies(records: PublicRecord[], sex: AthleteSex | null): BadgeWithStatus[] {
  const all = memberBadges(records, sex);
  return recentUnlocked(all, all.length);
}
