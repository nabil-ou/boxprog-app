// Web (Expo web) : rendu WebGL classique.
import './threeConsole';
import type { WebGLRenderer } from 'three';

export { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';

/** Pas de partage d'image sur le web : le partage se fait avec le texte seul. */
export async function snapshotCanvas(_gl: WebGLRenderer): Promise<string | null> {
  return null;
}
