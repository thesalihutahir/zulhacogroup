import { FlatCompat } from "@eslint/eslintrc";

// Next.js's recommended rules (React, hooks, accessibility basics, Core Web Vitals).
// Run with `npm run lint`; CI runs it on every pull request. Builds don't run it (next.config.js).
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  ...compat.config({ extends: ["next/core-web-vitals"] }),
  {
    rules: {
      // Images come from our own registry or Firebase; next/image is not used so the site also runs on Cloudflare.
      "@next/next/no-img-element": "off",
    },
  },
  { ignores: ["node_modules/**", ".next/**", ".open-next/**", ".wrangler/**", "out/**", "backups/**", "public/**"] },
];
export default config;
