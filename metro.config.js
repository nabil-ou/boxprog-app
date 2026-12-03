const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Une seule copie de three.js : @react-three/fiber/native le charge en CommonJS, le reste
// du code en module ES. Sans ça, Metro peut embarquer deux copies et la correction des
// textures de react-three-fiber (iOS / Android) ne s'applique qu'à l'une d'elles.
// On vise le build ES : depuis three 0.187, three.cjs n'est qu'un relais qui appelle
// process.emitWarning, absent de React Native (plantage à l'import).
const THREE_ENTRY = path.join(path.dirname(require.resolve('three')), 'three.module.js');
const previousResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: THREE_ENTRY };
  return (previousResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
