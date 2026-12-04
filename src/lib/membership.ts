import { supabase } from '@/lib/supabase';
import type { Level } from '@/lib/types';

export type MembershipPatch = Partial<{
  display_name: string;
  sex: 'F' | 'H' | null;
  default_level: Level;
  share_photo: boolean;
  share_records: boolean;
  share_collection: boolean;
}>;

/** Met à jour l’adhésion de l’utilisateur dans la box. */
export async function updateMyMembership(boxId: string, userId: string, patch: MembershipPatch) {
  const { error } = await supabase.from('memberships').update(patch).eq('box_id', boxId).eq('user_id', userId);
  if (error) throw error;
}

export async function leaveBox(boxId: string, userId: string) {
  const { error } = await supabase.from('memberships').delete().eq('box_id', boxId).eq('user_id', userId);
  if (error) throw error;
}

export type Sharing = { photo: boolean; records: boolean; collection: boolean };

/** Ce que l’adhérent partage avec la box. Avant la migration, l’ancien « profil public » vaut pour les PR et la collection. */
export function mySharing(box: {
  my_profile_public?: boolean | null;
  my_share_photo?: boolean | null;
  my_share_records?: boolean | null;
  my_share_collection?: boolean | null;
}): Sharing {
  const legacy = box.my_profile_public !== false;
  return {
    photo: box.my_share_photo !== false,
    records: box.my_share_records ?? legacy,
    collection: box.my_share_collection ?? legacy,
  };
}
