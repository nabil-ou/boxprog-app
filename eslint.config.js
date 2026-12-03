// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'crossfit-badges-code/*'],
  },
  {
    // JSX react-three-fiber (<mesh geometry=…>, <directionalLight intensity=…>)
    files: ['src/components/badges/**'],
    rules: { 'react/no-unknown-property': 'off' },
  },
]);
