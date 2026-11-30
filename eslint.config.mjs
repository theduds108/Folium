import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "out/**", "node_modules/**", "next-env.d.ts", "public/**", "testes/e2e/**"] },
  ...nextVitals,
  ...nextTs,
  {
    // Regras novas do eslint-config-next 16 (compilador do React). Eram inexistentes na versão 15,
    // então o código atual não foi escrito para elas: ficam como aviso, sem travar a verificação.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/immutability": "warn",
    },
  },
];

export default config;
