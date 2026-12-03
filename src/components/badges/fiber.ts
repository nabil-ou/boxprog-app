// iOS / Android : rendu via expo-gl. (Sur le web, Metro prend fiber.web.ts.)
import './polyfills'; // avant tout WebGLRenderer : FinalizationRegistry absent de Hermes
import './threeConsole';
export { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber/native';
