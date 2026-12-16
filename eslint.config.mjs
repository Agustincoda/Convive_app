import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const frontera = (carpeta, patterns) => ({
  files: [carpeta],
  ignores: ["**/*.test.ts"],
  rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns }] },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Las fronteras entre carpetas (ver ARQUITECTURA.md). Si un import las cruza, falla `npm run lint`.
  frontera("src/reglas/**", [
    { regex: "^(@/(front|back|app)/|next|react|@supabase)", message: "Las reglas no dependen de nada: las usan el front y el back." },
  ]),
  frontera("src/front/**", [
    {
      regex: "^@/back/(?!acciones/(?!comun$))",
      allowTypeImports: true,
      message: "El front le habla al back solo por sus acciones (@/back/acciones/…).",
    },
  ]),
  frontera("src/back/**", [{ regex: "^@/(front|app)/", message: "El back no depende de las pantallas." }]),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
