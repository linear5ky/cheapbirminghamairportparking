import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/", "uploads/"] },
  js.configs.recommended,
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: { ...globals.node } },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", caughtErrors: "none" }],
      "no-console": "warn"
    }
  },
  // Command-line scripts report to the terminal.
  { files: ["scripts/**", "src/config/seed.js"], rules: { "no-console": "off" } }
];
