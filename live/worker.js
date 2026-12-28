// The Cloudflare entry point: the website as OpenNext builds it, plus what Next.js cannot host:
// the live rooms, the regular jobs and incoming email.
import site from "../.open-next/worker.js";
import { runJobs } from "./jobs.js";
import { takeMail } from "./mail.js";
import { readNote } from "../lib/core/ticket.js";

export { LiveRoom } from "./room.js";

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/live/socket") return site.fetch(request, env, ctx);
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket")
      return new Response("Expected a WebSocket", { status: 426 });
    // The pass comes from /api/live, which checked who is signed in and what they may follow.
    const pass = await readNote(env.SESSION_SECRET, "live", url.searchParams.get("pass"));
    if (!pass?.room) return new Response("Not authorised", { status: 403 });
    const headers = new Headers(request.headers);
    headers.set("x-live-who", JSON.stringify({ id: pass.id, side: pass.side, name: pass.name, chat: pass.chat }));
    return env.LIVE.getByName(pass.room).fetch(new Request(request, { headers }));
  },
  async email(message, env, ctx) {
    await takeMail(message, env, (req) => site.fetch(req, env, ctx));
  },
  async scheduled(event, env, ctx) {
    await runJobs(event.cron, env.CRON_SECRET, (req) => site.fetch(req, env, ctx));
  },
};
export default worker;
