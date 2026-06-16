// @ts-check

import { tanstackConfig } from "@tanstack/eslint-config";

const repoIgnores = [
  "**/node_modules/**",
  "**/dist/**",
  "**/dist-ssr/**",
  "**/out/**",
  "**/coverage/**",
  "**/.nitro/**",
  "**/.output/**",
  "**/.tanstack/**",
  "**/.vinxi/**",
  "**/.vite/**",
  "**/.wrangler/**",
  "**/__unconfig*/**",
  "**/routeTree.gen.ts",
  "**/vite.config.ts",
  "**/eslint.config.*",
  "**/prettier.config.*",
];

const sharedRuleOverrides = {
  "import/no-cycle": "off",
  "import/order": "off",
  "sort-imports": "off",
  "@typescript-eslint/array-type": "off",
  "@typescript-eslint/require-await": "off",
  "pnpm/json-enforce-catalog": "off",
};

export default [
  {
    ignores: repoIgnores,
  },
  ...tanstackConfig,
  {
    rules: sharedRuleOverrides,
  },
];
