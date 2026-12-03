import { setConsoleFunction } from 'three';

// Avertissements sans effet ici ; tous les autres messages de three passent tels quels.
const IGNORED = [
  // @react-three/fiber 9 (dernière version stable) crée encore un THREE.Clock, déclaré obsolète
  // par three ≥ 0.183. À retirer quand @react-three/fiber utilisera THREE.Timer (prévu en v10).
  'THREE.Clock: This module has been deprecated',
  // L'environnement de reflets (PMREMGenerator) rend dans des textures 16 bits. three réclame
  // l'extension 32 bits, que le GPU de l'iPhone n'annonce pas ; le rendu 16 bits, lui, est pris
  // en charge. Si le métal paraissait un jour noir ou terne, retirer cette ligne pour diagnostiquer.
  'THREE.WebGLRenderer: EXT_color_buffer_float extension not supported',
];

setConsoleFunction((type: 'log' | 'warn' | 'error', message: string, ...params: unknown[]) => {
  if (type === 'warn' && IGNORED.some(prefix => message.startsWith(prefix))) return;
  console[type](message, ...params);
});
