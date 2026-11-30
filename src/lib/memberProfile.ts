import type { RewardEntry, RewardStatus } from '@/lib/bookingStats';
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

/** Fiche visible par les adhérents de la box : nom choisi, photo, PR, badges atteints. */
export type MemberProfile = {
  displayName: string;
  avatarUrl: string | null;
  /** false : les autres adhérents ne reçoivent ni PR ni badges. */
  isPublic: boolean;
  records: PublicRecord[];
  /** null tant que la base ne renvoie pas encore la colonne badges. */
  badges: RewardEntry[] | null;
};

const cache = new Map<string, MemberProfile>();

function cacheKey(boxId: string, userId: string) {
  return `${boxId}:${userId}`;
}

export function peekMemberProfile(boxId: string, userId: string) {
  return cache.get(cacheKey(boxId, userId)) ?? null;
}

const STATUSES = new Set<RewardStatus>(['delivered', 'pending', 'already', 'reached']);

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

function asBadges(value: unknown): RewardEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    const status = typeof row.status === 'string' && STATUSES.has(row.status as RewardStatus) ? (row.status as RewardStatus) : null;
    if (!status) return [];
    const threshold = Number(row.threshold);
    if (!Number.isFinite(threshold)) return [];
    return [
      {
        threshold,
        title: typeof row.title === 'string' ? row.title.trim() : '',
        reward: typeof row.reward === 'string' ? row.reward.trim() : '',
        reachedOn: typeof row.reached_on === 'string' ? row.reached_on.slice(0, 10) : null,
        status,
      },
    ];
  });
}

export async function loadMemberProfile(boxId: string, userId: string): Promise<MemberProfile> {
  const { data, error } = await supabase.rpc('member_public_profile', { p_box: boxId, p_user: userId });
  if (error) throw new Error(errMsg(error));
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Adhérent introuvable');
  const profile: MemberProfile = {
    displayName: typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name.trim() : 'Adhérent',
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    isPublic: row.is_public !== false,
    records: asRecords(row.records),
    badges: Object.prototype.hasOwnProperty.call(row, 'badges') ? asBadges(row.badges) : null,
  };
  cache.set(cacheKey(boxId, userId), profile);
  return profile;
}

export function asPersonalRecords(records: PublicRecord[], movementId: string): PersonalRecord[] {
  return records
    .filter((row) => row.movement_id === movementId)
    .map((row) => ({ ...row, note: '' }));
}

/** Meilleure valeur par mouvement connu du catalogue. */
export function bestValues(records: PublicRecord[]): Record<string, number> {
  const grouped = new Map<string, PersonalRecord[]>();
  for (const row of records) {
    if (!getMovement(row.movement_id)) continue;
    const list = grouped.get(row.movement_id) ?? [];
    list.push({ ...row, note: '' });
    grouped.set(row.movement_id, list);
  }
  const values: Record<string, number> = {};
  for (const [id, rows] of grouped) {
    const movement = getMovement(id);
    const best = movement ? bestRecord(rows, movement.unit) : undefined;
    if (best) values[id] = best.value;
  }
  return values;
}

export function prGroups(
  records: PublicRecord[],
  category: PrCategory,
): { family: PrFamily; items: PrMovement[] }[] {
  const values = bestValues(records);
  return groupByFamily(PR_MOVEMENTS.filter((movement) => movement.category === category && values[movement.id] != null));
}
