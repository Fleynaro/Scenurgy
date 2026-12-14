import js from "@eslint/js";
import tseslint from "typescript-eslint";

// Type-aware linting catches unsafe promises and accidental any at the boundary.
export default tseslint.config(
  { ignores: ["**/dist/**", "**/coverage/**", "**/test-results/**", "**/playwright-report/**"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "no-restricted-imports": [
        "error",
        { patterns: ["**/asset-packs/**", "**/packages/*/internal/**"] },
      ],
    },
  },
  {
    files: ["packages/{contracts,solver,generation,player-sdk,rule-sdk,spatial-solver}/**/*.ts", "apps/world-host/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "**/asset-packs/**",
            "**/packages/*/internal/**",
            "**/apps/**",
            "@scenurgy/*-pack",
            "@scenurgy/*-pack/**",
            "@babylonjs/**",
          ],
        },
      ],
    },
  },
  {
    files: ["asset-packs/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "**/asset-packs/**",
            "**/packages/*/internal/**",
            "**/apps/**",
            "**/tests/**",
            "@scenurgy/world-host",
            "@scenurgy/world-host/**",
            "@scenurgy/client/**",
          ],
        },
      ],
    },
  },
);
