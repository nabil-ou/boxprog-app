import { createAudioPlayer, setAudioModeAsync, setIsAudioActiveAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

let audioReady = false;

/**
 * Session audio rendue après le dernier bip. Tant qu'elle est active, iOS garde la musique
 * des autres apps baissée (duckOthers) : il faut la désactiver pour que le volume remonte.
 * Le délai couvre l'écart d'une seconde entre les bips du décompte (3, 2, 1, GO) pour que
 * la musique reste baissée pendant tout le décompte au lieu de pomper à chaque bip.
 */
const RELEASE_DELAY_MS = 1200;
/** iOS refuse la désactivation tant que le lecteur n'a pas fini de relâcher l'audio. */
const RELEASE_RETRY_MS = 400;
const RELEASE_MAX_RETRIES = 6;

let sessionActive = false;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;
let releasing: Promise<void> | null = null;

async function ensureAudio() {
  if (audioReady) return;
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: false,
    shouldPlayInBackground: false,
    shouldRouteThroughEarpiece: false,
    // Baisse la musique du téléphone le temps du bip, sur iOS comme sur Android.
    interruptionMode: 'duckOthers',
  });
  audioReady = true;
}

/** Square-ish beep: louder and more piercing than a pure sine (gym floor). */
function toneWavBase64(freq: number, durationSec: number, volume = 0.9): string {
  const sampleRate = 22050;
  const n = Math.floor(sampleRate * durationSec);
  const dataSize = n * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const attack = Math.floor(sampleRate * 0.004);
  const release = Math.floor(sampleRate * 0.02);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    let env = 1;
    if (i < attack) env = i / attack;
    else if (i > n - release) env = Math.max(0, (n - i) / release);
    // Fundamental + odd harmonics ≈ square wave, cuts through ambient noise better.
    const wave =
      Math.sin(2 * Math.PI * freq * t) +
      (1 / 3) * Math.sin(2 * Math.PI * freq * 3 * t) +
      (1 / 5) * Math.sin(2 * Math.PI * freq * 5 * t);
    const sample = (wave / (1 + 1 / 3 + 1 / 5)) * volume * env;
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, sample * 32767)), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return typeof btoa !== 'undefined' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

const TONES = {
  /** Last 3 seconds — short sharp tick */
  tick: { freq: 1100, durationSec: 0.1 },
  /** GO / top départ — higher double-feel longer tone */
  go: { freq: 880, durationSec: 0.28 },
  /** Fin de séance — lower longer tone */
  end: { freq: 420, durationSec: 0.4 },
};

type Beep = keyof typeof TONES;

const SOURCES = Object.fromEntries(
  Object.entries(TONES).map(([k, t]) => [k, `data:audio/wav;base64,${toneWavBase64(t.freq, t.durationSec, 0.95)}`]),
) as Record<Beep, string>;

/**
 * Un lecteur par bip, créé au premier son puis rejoué : pas de latence de chargement
 * à chaque seconde du décompte (et sur iOS, pas un nouveau fichier temporaire par bip).
 */
const players: Partial<Record<Beep, AudioPlayer>> = {};

function cancelRelease() {
  if (releaseTimer) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
}

/** Rend la session audio (et donc le volume de la musique) une fois les bips finis. */
function scheduleRelease(delayMs: number, attempt = 0) {
  cancelRelease();
  releaseTimer = setTimeout(() => {
    releaseTimer = null;
    if (!sessionActive) return;
    // Un bip encore en cours : on attend qu'il se termine.
    if (Object.values(players).some((p) => p?.playing)) {
      if (attempt < RELEASE_MAX_RETRIES) scheduleRelease(RELEASE_RETRY_MS, attempt + 1);
      return;
    }
    releasing = (async () => {
      try {
        await setIsAudioActiveAsync(false);
        sessionActive = false;
      } catch {
        if (attempt < RELEASE_MAX_RETRIES) scheduleRelease(RELEASE_RETRY_MS, attempt + 1);
      }
    })().finally(() => {
      releasing = null;
    });
  }, delayMs);
}

async function play(beep: Beep) {
  cancelRelease();
  await ensureAudio();
  // Ne pas réactiver la session pendant qu'on est en train de la rendre.
  if (releasing) await releasing;
  if (!sessionActive) {
    // Indispensable aussi sur Android : après setIsAudioActiveAsync(false), play() est ignoré.
    await setIsAudioActiveAsync(true);
    sessionActive = true;
  }
  try {
    let player = players[beep];
    if (!player) {
      // On gère nous-mêmes la fin de session (scheduleRelease) : la désactivation automatique
      // d'expo-audio échoue sans bruit sur iOS et laisse la musique baissée.
      player = createAudioPlayer(SOURCES[beep], { keepAudioSessionActive: true });
      players[beep] = player;
    }
    // Rejoué depuis le début, même si le bip précédent n'était pas fini.
    if (player.currentTime > 0) await player.seekTo(0);
    player.play();
  } finally {
    scheduleRelease(TONES[beep].durationSec * 1000 + RELEASE_DELAY_MS);
  }
}

/** Countdown tick — each of the last 3 seconds. */
export async function beepTick() {
  try {
    await play('tick');
  } catch {
    /* ignore */
  }
}

/** Top départ / GO. */
export async function beepGo() {
  try {
    await play('go');
  } catch {
    /* ignore */
  }
}

/** Fin de chrono. */
export async function beepEnd() {
  try {
    await play('end');
  } catch {
    /* ignore */
  }
}

/** @deprecated use beepTick / beepGo / beepEnd */
export async function beep(_freq = 880) {
  return beepTick();
}

export function stopSpeech() {
  /* voice removed — no-op kept for call sites */
}

export async function buzz(enabled: boolean, pattern: 'short' | 'phase' | 'end' | 'tick' = 'short') {
  if (!enabled) return;
  try {
    if (pattern === 'end') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else if (pattern === 'phase') {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else if (pattern === 'tick') {
      await Haptics.selectionAsync();
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    /* ignore */
  }
}
