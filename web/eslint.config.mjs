import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The engine is pure TypeScript: no browser globals, no React, no path aliases, so it
    // runs unchanged under node:test and stays independent of the UI.
    files: ["src/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["@/*"], message: "Engine code uses relative imports with .ts extensions." },
          { group: ["react", "react-dom", "next", "next/*"], message: "The engine must not depend on React or Next." },
        ],
      }],
      "no-restricted-globals": ["error", "window", "document", "localStorage", "sessionStorage", "navigator", "fetch"],
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/vendor/**", "test-results/**", "playwright-report/**"]),
]);

export default eslintConfig;
