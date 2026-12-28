import { json, bad, staffGuard } from "@/lib/api";
import { loadSystem } from "@/lib/system-page";
import { homeBlocks } from "@/lib/core/home-blocks.js";
import { DIV, figureForApp, panelsForApp } from "@/lib/app-blocks";

export const dynamic = "force-dynamic";

/** System health for the app: the website page's system dashboard (figures and panels), the configuration list
 *  (set or not, never values) and, for the protected owner only, the test-data panel's status. */
export async function GET() {
  const g = await staffGuard("system:view");
  if (g.error) return g.error;
  const v = await loadSystem(g.staff, { count: true });
  if (v.denied) return bad("You do not have permission for this action", 403);
  const b = homeBlocks("system", v.data, DIV);
  const td = v.tdStatus || {};
  return json({
    attention: b.attention || null,
    figures: b.figures.map(figureForApp),
    panels: panelsForApp(b.panels),
    config: v.cfg,
    owner: v.owner,
    testdata: v.owner
      ? {
          locked: !!td.locked,
          seededAt: td.seededAt || null,
          password: td.password || null,
          logins: td.logins || [],
          problems: td.problems || [],
          preview: v.tdPreview || {},
        }
      : null,
  });
}
