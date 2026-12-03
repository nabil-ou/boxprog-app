// Hermes (moteur JS de React Native) n'a pas FinalizationRegistry, que WebGLRenderer
// (three ≥ 0.18x) crée au démarrage pour nettoyer ses caches quand un objet est
// ramassé sans dispose(). Sans lui : « Property 'FinalizationRegistry' doesn't exist ».
// Version inerte : le rappel n'est jamais appelé, ce qui ne coûte rien ici puisque
// react-three-fiber appelle dispose() sur les géométries et textures au démontage.
const g = globalThis as Record<string, unknown>;

if (typeof g.FinalizationRegistry === 'undefined') {
  // (le rappel de nettoyage passé au constructeur est ignoré)
  g.FinalizationRegistry = class FinalizationRegistry<T> {
    register(_target: object, _heldValue: T, _unregisterToken?: object): void {}
    unregister(_unregisterToken: object): boolean {
      return false;
    }
  };
}

// Hermes a performance.measure mais pas clearMeasures. Le reconciler de dev
// embarqué par @react-three/fiber l'appelle à chaque rendu du Canvas.
const perf = globalThis.performance as (Performance & Record<string, unknown>) | undefined;
if (perf && typeof perf.clearMeasures !== 'function') {
  perf.clearMeasures = () => {};
}
if (perf && typeof perf.clearMarks !== 'function') {
  perf.clearMarks = () => {};
}

// Présent dans Hermes récent ; repli au cas où (référence forte).
if (typeof g.WeakRef === 'undefined') {
  g.WeakRef = class WeakRef<T extends object> {
    private readonly target: T;
    constructor(target: T) {
      this.target = target;
    }
    deref(): T | undefined {
      return this.target;
    }
  };
}

export {};
