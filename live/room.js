import { DurableObject } from "cloudflare:workers";

// One live room: the open pages and phones that should hear about something the moment it happens. There is a room for
// all staff, one per customer, and one per job chat (names in lib/live.js). A room stores nothing and never carries
// message text or figures: it says "this changed", and each page then loads what its own sign-in allows.
// Connections use hibernation, so an idle room costs nothing while its pages stay connected.
const MOST = 300;

export class LiveRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /** Opens a connection. live/worker.js has already checked the pass and says who it is for. */
  async fetch(request) {
    const who = JSON.parse(request.headers.get("x-live-who") || "null");
    if (!who || this.ctx.getWebSockets().length >= MOST) return new Response("Busy", { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(who);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Called by the website after a change. `side` limits it to staff or to customers. */
  tell(event, side = null) {
    this.#pass(event, (who) => !side || who.side === side);
  }

  /** The only thing a page may say: "I am typing" (or stopped), in a chat. */
  webSocketMessage(ws, text) {
    if (typeof text !== "string" || text.length > 100) return;
    const me = ws.deserializeAttachment();
    if (!me?.chat) return;
    let said;
    try {
      said = JSON.parse(text);
    } catch {
      return;
    }
    if (said?.t === "typing")
      this.#pass({ t: "typing", id: me.id, name: me.name, side: me.side, on: said.on === true }, (w) => w.id !== me.id);
  }
  webSocketClose(ws) {
    const me = ws.deserializeAttachment();
    if (me?.chat)
      this.#pass({ t: "typing", id: me.id, name: me.name, side: me.side, on: false }, (w) => w.id !== me.id);
  }

  #pass(event, wants) {
    const text = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        if (wants(ws.deserializeAttachment() || {})) ws.send(text);
      } catch {
        // that page has just gone; the others still hear it
      }
    }
  }
}
