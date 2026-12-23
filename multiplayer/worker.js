// Laibercity multiplayer server — Cloudflare Worker + Durable Object (free plan).
// One room ("laibercity-main"), max 24 players. WebSocket Hibernation API:
// idle rooms cost nothing; incoming messages billed 20:1 on Cloudflare.
const MAX_PLAYERS = 24;

function cleanStr(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}
function num(v, lo, hi, dflt) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
}
function cleanCustom(c) {
  c = c && typeof c === "object" ? c : {};
  return {
    gender: c.gender === "female" ? "female" : "male",
    skin: Math.round(num(c.skin, 0, 4, 2)),
    hairStyle: Math.round(num(c.hairStyle, 0, 4, 0)),
    hairColor: Math.round(num(c.hairColor, 0, 7, 0)),
    shirt: Math.round(num(c.shirt, 0, 9, 0)),
    pants: Math.round(num(c.pants, 0, 7, 0)),
    hat: Math.round(num(c.hat, 0, 3, 0)),
    glasses: Math.round(num(c.glasses, 0, 2, 0)),
    backpack: Math.round(num(c.backpack, 0, 1, 0)),
    accColor: Math.round(num(c.accColor, 0, 7, 0)),
  };
}
function cleanShop(s) {
  if (!s || typeof s !== "object") return null;
  return {
    plotIdx: Math.round(num(s.plotIdx, 0, 5, 0)),
    type: Math.round(num(s.type, 0, 3, 0)),
    name: cleanStr(s.name, 32) || "Hàng Quán",
    color: Math.round(num(s.color, 0, 5, 0)),
    umbrella: !!s.umbrella,
    tables: Math.round(num(s.tables, 0, 3, 0)),
    led: !!s.led,
    price: Math.round(num(s.price, 5000, 150000, 12000)),
    stock: Math.round(num(s.stock, 0, 50, 0)),
    open: s.open !== false,
  };
}

export class CityRoom {
  constructor(state) {
    this.state = state;
    try { state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); } catch (e) {}
  }
  players() {
    const out = [];
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.id) out.push({ ws, a });
    }
    return out;
  }
  send(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch (e) {} }
  broadcast(obj, exceptId) {
    const msg = JSON.stringify(obj);
    for (const { ws, a } of this.players()) {
      if (a.id === exceptId) continue;
      try { ws.send(msg); } catch (e) {}
    }
  }
  publicPlayer(a) {
    return { id: a.id, name: a.name, custom: a.custom, x: a.x, z: a.z, h: a.h, anim: a.anim, driving: a.driving, shop: a.shop };
  }
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Laibercity multiplayer server. Connect via WebSocket.", { status: 426 });
    }
    if (this.players().length >= MAX_PLAYERS) {
      return new Response("Room full", { status: 503 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ id: null, lastChat: 0, lastState: 0 });
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > 4096) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    const att = ws.deserializeAttachment() || {};
    const now = Date.now();

    if (m.t === "join") {
      if (att.id) return;
      att.id = crypto.randomUUID().slice(0, 8);
      att.name = cleanStr(m.name, 20) || "Khách";
      att.custom = cleanCustom(m.custom);
      att.x = num(m.x, -160, 160, 1.8); att.z = num(m.z, -160, 160, 26.6);
      att.h = num(m.h, -7, 7, Math.PI); att.anim = "idle"; att.driving = false;
      att.shop = cleanShop(m.shop);
      att.lastChat = 0; att.lastState = 0;
      ws.serializeAttachment(att);
      const others = this.players().filter(p => p.a.id !== att.id).map(p => this.publicPlayer(p.a));
      this.send(ws, { t: "welcome", id: att.id, players: others, max: MAX_PLAYERS });
      this.broadcast({ t: "join", player: this.publicPlayer(att) }, att.id);
      return;
    }
    if (!att.id) return;

    if (m.t === "state") {
      if (now - (att.lastState || 0) < 70) return; // max ~14 msg/s per player
      att.lastState = now;
      att.x = num(m.x, -170, 170, att.x); att.z = num(m.z, -170, 170, att.z);
      att.h = num(m.h, -7, 7, att.h);
      att.anim = ["idle", "walk", "sprint", "drive"].includes(m.anim) ? m.anim : "idle";
      att.driving = !!m.driving;
      ws.serializeAttachment(att);
      this.broadcast({ t: "state", id: att.id, x: att.x, z: att.z, h: att.h, anim: att.anim, driving: att.driving }, att.id);
    } else if (m.t === "custom") {
      att.custom = cleanCustom(m.custom);
      att.name = cleanStr(m.name, 20) || att.name;
      ws.serializeAttachment(att);
      this.broadcast({ t: "custom", id: att.id, name: att.name, custom: att.custom }, att.id);
    } else if (m.t === "chat") {
      if (now - (att.lastChat || 0) < 800) return;
      const text = cleanStr(m.text, 120);
      if (!text) return;
      att.lastChat = now;
      ws.serializeAttachment(att);
      this.broadcast({ t: "chat", id: att.id, name: att.name, text }, null);
    } else if (m.t === "shop") {
      att.shop = cleanShop(m.shop);
      ws.serializeAttachment(att);
      this.broadcast({ t: "shop", id: att.id, shop: att.shop }, att.id);
    } else if (m.t === "buy") {
      const target = this.players().find(p => p.a.id === m.targetId);
      if (!target || target.a.id === att.id || !target.a.shop || !target.a.shop.open) {
        this.send(ws, { t: "buyResult", ok: false, reason: "Quán không còn mở." });
        return;
      }
      const shop = target.a.shop;
      if (shop.stock <= 0) {
        this.send(ws, { t: "buyResult", ok: false, reason: "Quán hết hàng rồi." });
        return;
      }
      shop.stock -= 1;
      target.ws.serializeAttachment(target.a);
      this.send(ws, { t: "buyResult", ok: true, price: shop.price, shopName: shop.name, type: shop.type, stock: shop.stock });
      this.send(target.ws, { t: "sold", amount: shop.price, buyerName: att.name, stock: shop.stock });
      this.broadcast({ t: "shop", id: target.a.id, shop }, null);
    }
  }
  async webSocketClose(ws) {
    const att = ws.deserializeAttachment();
    if (att && att.id) this.broadcast({ t: "leave", id: att.id }, att.id);
  }
  async webSocketError(ws) {
    const att = ws.deserializeAttachment();
    if (att && att.id) this.broadcast({ t: "leave", id: att.id }, att.id);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "laibercity-multiplayer", maxPlayers: MAX_PLAYERS });
    }
    const id = env.CITY.idFromName("laibercity-main");
    return env.CITY.get(id).fetch(request);
  },
};
