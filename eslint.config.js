import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist/",
      "coverage/",
      "node_modules/",
      "playwright-report/",
      "test-results/",
      ".sandcastle/",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,mjs,js}"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  {
    // A short typed wait fails on a slow CI runner, because the game state
    // follows the frames. Tests use the named waits from e2e/helpers.ts.
    files: ["e2e/**/*.ts"],
    ignores: ["e2e/helpers.ts", "e2e/origin.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Property[key.name='timeout'] > Literal",
          message:
            "Do not type a wait time. Use a named wait from e2e/helpers.ts.",
        },
        {
          selector: "Literal[value=/127\\.0\\.0\\.1|localhost|:4173/]",
          message:
            "Do not type the server address. Use ORIGIN from e2e/origin.ts.",
        },
        {
          selector:
            "CallExpression[callee.property.name='setTimeout'][callee.object.name='test']",
          message:
            "Do not set a test time in a test. Use a named wait from e2e/helpers.ts.",
        },
      ],
    },
  },
  {
    // The server port changes for each run. Only e2e/origin.ts knows it.
    files: ["e2e/helpers.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/127\\.0\\.0\\.1|localhost|:4173/]",
          message:
            "Do not type the server address. Use ORIGIN from e2e/origin.ts.",
        },
      ],
    },
  },
  {
    // A scratch probe reads a file outside the repository. It fails on
    // every other machine. Keep scratch files out of the repository.
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/^\\/tmp\\//]",
          message:
            "Do not read a file from /tmp in the source. Keep scratch files out of the repository.",
        },
      ],
    },
  },
  eslintConfigPrettier,
);
