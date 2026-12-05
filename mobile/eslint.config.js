// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "android/*", ".tools/*", "shims/*"],
  },
  {
    settings: {
      react: { version: "19.3" },
      "import/resolver": { typescript: { project: "./tsconfig.json" } },
    },
  },
]);
