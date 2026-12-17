// Runs before every build ("prebuild"). Unzipping a new version over the repository cannot delete files that a
// version removed, so this deletes them. Safe to run repeatedly. Add paths here whenever a release removes a file.
import { rmSync, existsSync } from "node:fs";

const STALE = [
  "app/manifest.js",                    // Stage 10: the public site is no longer installable (admin app only)
  "components/site/RegisterSW.jsx",     // Stage 10: replaced by components/admin/AdminApp.jsx
  "components/site/InstallButton.jsx",  // Stage 10: install moved to the admin
  "public/fonts/Questrial-Regular.woff",// Stage 10: font changed to Inter
  "public/fonts/OFL-Questrial.txt",
];
for (const f of STALE) if (existsSync(f)) { rmSync(f, { force: true }); console.log(`removed old file: ${f}`); }
