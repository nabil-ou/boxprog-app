import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge3D, type Badge3DHandle } from './Badge3D';
import { BadgeThumb } from './BadgeThumb';
import { preloadBadge } from './assets';
import { badgeId, getBadge, MOVEMENT_GROUPS, TIERS, type MovementId, type TierId } from './catalog';

export interface BadgeGalleryProps {
  /** badge débloqué ? (par défaut : tous, pour la démo) */
  isUnlocked?: (id: string) => boolean;
}

/**
 * Écran d'exemple : la collection en vignettes 2D, et la vue 3D au tap.
 * À adapter (ou à remplacer) selon ton design.
 */
export function BadgeGallery({ isUnlocked = () => true }: BadgeGalleryProps) {
  const [open, setOpen] = useState<{ movement: MovementId; tier: TierId } | null>(null);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.list}>
        {MOVEMENT_GROUPS.map(({ group, movements }) => (
          <View key={group} style={styles.group}>
            <Text style={styles.groupTitle}>{group}</Text>
            {movements.map(mv => (
              <View key={mv.id} style={styles.row}>
                <Text style={styles.rowLabel} numberOfLines={2}>{mv.label}</Text>
                <View style={styles.tiers}>
                  {TIERS.map(t => {
                    const id = badgeId(mv.id, t.id);
                    const unlocked = isUnlocked(id);
                    return (
                      <Pressable
                        key={t.id}
                        disabled={!unlocked}
                        onPress={() => setOpen({ movement: mv.id, tier: t.id })}
                        style={({ pressed }) => [styles.thumb, pressed && { opacity: 0.6 }]}
                        hitSlop={4}
                      >
                        <BadgeThumb id={id} size={52} locked={!unlocked} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
      {open && (
        <BadgeViewer
          movement={open.movement}
          tier={open.tier}
          isUnlocked={isUnlocked}
          onTier={tier => setOpen({ ...open, tier })}
          onClose={() => setOpen(null)}
        />
      )}
    </View>
  );
}

function BadgeViewer({ movement, tier, isUnlocked, onTier, onClose }: {
  movement: MovementId; tier: TierId; isUnlocked: (id: string) => boolean;
  onTier: (t: TierId) => void; onClose: () => void;
}) {
  const id = badgeId(movement, tier);
  const info = getBadge(id);
  const badge = useRef<Badge3DHandle>(null);

  // précharge les autres niveaux du même mouvement pour un changement instantané
  useEffect(() => { TIERS.forEach(t => preloadBadge(badgeId(movement, t.id))); }, [movement]);

  return (
    <Modal animationType="fade" transparent visible onRequestClose={onClose}>
      <View style={styles.viewer}>
        <Text style={styles.title}>{info?.movement.label}</Text>
        <Text style={[styles.tierLabel, { color: info?.tier.metal }]}>{info?.tier.label}</Text>
        <Badge3D ref={badge} id={id} height={400} />
        <View style={styles.tierRow}>
          {TIERS.map(t => {
            const tid = badgeId(movement, t.id);
            const unlocked = isUnlocked(tid);
            return (
              <Pressable
                key={t.id}
                disabled={!unlocked}
                onPress={() => onTier(t.id)}
                style={[styles.tierChip, t.id === tier && styles.tierChipOn]}
                accessibilityState={{ selected: t.id === tier, disabled: !unlocked }}
              >
                <BadgeThumb id={tid} size={40} locked={!unlocked} />
                <Text style={styles.tierChipText}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.actions}>
          <Pressable style={styles.button} onPress={() => badge.current?.flip()}>
            <Text style={styles.buttonText}>Retourner</Text>
          </Pressable>
          <Pressable style={[styles.button, styles.buttonGhost]} onPress={onClose}>
            <Text style={styles.buttonText}>Fermer</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const ink = '#f1e6d8', mute = '#9aa6bf', line = 'rgba(241,230,216,0.14)';
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1325' },
  list: { padding: 16, paddingBottom: 48 },
  group: { marginBottom: 18 },
  groupTitle: { color: mute, fontSize: 14, fontWeight: '600', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: line },
  rowLabel: { flex: 1, color: ink, fontSize: 16, fontWeight: '600', paddingRight: 8 },
  tiers: { flexDirection: 'row', gap: 4 },
  thumb: { padding: 2 },
  viewer: { flex: 1, backgroundColor: '#0b1325', paddingTop: 72, paddingHorizontal: 16, alignItems: 'center' },
  title: { color: ink, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  tierLabel: { fontSize: 18, fontWeight: '600', marginTop: 2, marginBottom: 8 },
  tierRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  tierChip: { alignItems: 'center', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  tierChipOn: { backgroundColor: 'rgba(241,230,216,0.1)', borderColor: line },
  tierChipText: { color: ink, fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20 },
  button: { minHeight: 44, paddingHorizontal: 22, borderRadius: 22, justifyContent: 'center', backgroundColor: 'rgba(208,138,94,0.18)', borderWidth: 1, borderColor: 'rgba(208,138,94,0.55)' },
  buttonGhost: { backgroundColor: 'transparent', borderColor: line },
  buttonText: { color: ink, fontSize: 16, fontWeight: '600' },
});
