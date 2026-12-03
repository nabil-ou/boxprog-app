// iOS / Android : rendu via expo-gl. (Sur le web, Metro prend fiber.web.ts.)
import './polyfills'; // avant tout WebGLRenderer : FinalizationRegistry absent de Hermes
import './threeConsole';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import type { WebGLRenderer } from 'three';

export { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber/native';

/** Capture PNG (fond transparent) de la dernière image rendue ; renvoie un `file://`. */
export async function snapshotCanvas(gl: WebGLRenderer): Promise<string | null> {
  const snap = await GLView.takeSnapshotAsync(gl.getContext() as unknown as ExpoWebGLRenderingContext, {
    format: 'png',
  });
  return typeof snap.uri === 'string' ? snap.uri : (snap.localUri ?? null);
}
