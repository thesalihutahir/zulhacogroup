import { cronAuthorized } from "@/lib/cron";
import { json, bad } from "@/lib/api";
import { runMailTimers } from "@/lib/mail-send";

export const maxDuration = 60;
/** Every five minutes (live/jobs.js): sends the emails whose time has come and brings back hidden conversations. */
export async function GET(req) {
  if (!cronAuthorized(req)) return bad("Unauthorized", 401);
  return json(await runMailTimers());
}
