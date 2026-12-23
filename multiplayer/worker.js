// Laibercity server — Cloudflare Worker + Durable Object (free plan).
// One city room ("laibercity-main"), max 24 players, plus player accounts:
// register/login with username + password (PBKDF2 hash + salt, never stored
// or logged in plain text), remembered sessions (HttpOnly cookie + bearer
// token fallback for browsers that block cross-site cookies), and a saved
// game (character look, money, shop, progress) stored per account in the
// same Durable Object's storage. WebSocket Hibernation API: idle rooms
// cost nothing; incoming messages billed 20:1 on Cloudflare.
const MAX_PLAYERS = 24;
const SESSION_DAYS = 60;
const PBKDF2_ITERATIONS = 60000;
const ALLOWED_ORIGINS = [
  "https://laibercity.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
];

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
    name: cleanStr(c.name, 20),
    gender: c.gender === "female" ? "female" : "male",
    skin: Math.round(num(c.skin, 0, 4, 2)),
    hairStyle: Math.round(num(c.hairStyle, 0, 6, 0)),
    hairColor: Math.round(num(c.hairColor, 0, 9, 0)),
    shirt: Math.round(num(c.shirt, 0, 13, 0)),
    pants: Math.round(num(c.pants, 0, 11, 0)),
    hat: Math.round(num(c.hat, 0, 4, 0)),
    glasses: Math.round(num(c.glasses, 0, 2, 0)),
    backpack: Math.round(num(c.backpack, 0, 1, 0)),
    accColor: Math.round(num(c.accColor, 0, 7, 0)),
    outfit: Math.round(num(c.outfit, 0, 5, 0)),
    shoes: Math.round(num(c.shoes, 0, 2, 0)),
    build: Math.round(num(c.build, 0, 3, 0)),
  };
}
function cleanShop(s) {
  if (!s || typeof s !== "object") return null;
  return {
    plotIdx: Math.round(num(s.plotIdx, 0, 7, 0)),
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
// Play history entries {t, kind, text}; capped, sanitised, and never
// allowed to carry credentials (client only sends activity text).
function cleanHistory(h) {
  if (!Array.isArray(h)) return [];
  return h.slice(-120).map(e => ({
    t: Math.round(num(e && e.t, 0, 4102444800000, Date.now())),
    kind: cleanStr(e && e.kind, 24) || "game",
    text: cleanStr(e && e.text, 160),
  })).filter(e => e.text);
}
function pushHistory(acct, kind, text) {
  if (!acct.save || typeof acct.save !== "object") acct.save = cleanSave({});
  if (!Array.isArray(acct.save.history)) acct.save.history = [];
  acct.save.history.push({ t: Date.now(), kind, text: cleanStr(text, 160) });
  acct.save.history = acct.save.history.slice(-120);
}

// Full saved game attached to an account. Everything is clamped/sanitised
// server-side; money is casual-game state, not real currency.
function cleanSave(s) {
  if (!s || typeof s !== "object") return null;
  let shop = cleanShop(s.shop);
  if (shop) {
    shop = Object.assign(shop, {
      helper: !!(s.shop && s.shop.helper),
      revenue: Math.round(num(s.shop.revenue, 0, 1e12, 0)),
      customers: Math.round(num(s.shop.customers, 0, 1e9, 0)),
      cogs: Math.round(num(s.shop.cogs, 0, 1e12, 0)),
      wages: Math.round(num(s.shop.wages, 0, 1e12, 0)),
      openedCost: Math.round(num(s.shop.openedCost, 0, 1e9, 0)),
      milestone: Math.round(num(s.shop.milestone, 0, 20, 0)),
    });
  }
  const storyIn = s.story && typeof s.story === "object" ? s.story : {};
  const affinity = {};
  if (s.affinity && typeof s.affinity === "object") {
    for (const k of Object.keys(s.affinity).slice(0, 24)) {
      affinity[cleanStr(k, 40)] = Math.round(num(s.affinity[k], -5, 30, 0));
    }
  }
  const flags = {};
  if (s.flags && typeof s.flags === "object") {
    for (const k of Object.keys(s.flags).slice(0, 80)) {
      if (s.flags[k]) flags[cleanStr(k, 60)] = true;
    }
  }
  return {
    v: 2,
    custom: cleanCustom(s.custom),
    money: Math.round(num(s.money, 0, 1e12, 0)),
    deliveries: Math.round(num(s.deliveries, 0, 1e6, 0)),
    upgradeLevel: Math.round(num(s.upgradeLevel, 0, 2, 0)),
    sideStage: Math.round(num(s.sideStage, 0, 3, 0)),
    shop,
    story: {
      chapter: Math.round(num(storyIn.chapter, 0, 5, 0)),
      step: Math.round(num(storyIn.step, 0, 8, 0)),
      done: !!storyIn.done,
    },
    affinity,
    flags,
    achievements: Array.isArray(s.achievements)
      ? s.achievements.slice(0, 60).map(a => cleanStr(a, 40)).filter(Boolean) : [],
    history: cleanHistory(s.history),
    savedAt: Date.now(),
  };
}

/* ---------------- accounts ---------------- */
const enc = new TextEncoder();
function b64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64(str) {
  str = String(str).replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function hashPassword(password, saltBytes, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations }, key, 256);
  return new Uint8Array(bits);
}
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function validUsername(u) {
  return typeof u === "string" && /^[A-Za-z0-9_.\-]{3,20}$/.test(u);
}
function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Vary": "Origin",
  };
}
function json(request, obj, status, extraHeaders) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: Object.assign({ "Content-Type": "application/json; charset=utf-8" }, corsHeaders(request), extraHeaders || {}),
  });
}
function sessionCookie(token, maxAgeSeconds) {
  return "laibercity_session=" + token + "; Path=/; Max-Age=" + maxAgeSeconds +
    "; HttpOnly; Secure; SameSite=None";
}
function tokenFromRequest(request) {
  const auth = request.headers.get("Authorization") || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  const cookie = request.headers.get("Cookie") || "";
  const m = cookie.match(/(?:^|;\s*)laibercity_session=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

export class CityRoom {
  constructor(state) {
    this.state = state;
    this.storage = state.storage;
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

  /* ----- account helpers (storage keys: acct:<lower>, sess:<sha256>) ----- */
  async createSession(usernameLower) {
    const token = b64(crypto.getRandomValues(new Uint8Array(32)));
    const key = "sess:" + (await sha256Hex(token));
    const expires = Date.now() + SESSION_DAYS * 86400000;
    await this.storage.put(key, { u: usernameLower, expires });
    const acct = await this.storage.get("acct:" + usernameLower);
    if (acct) {
      acct.sessions = (acct.sessions || []).filter(k => k !== key);
      acct.sessions.push(key);
      while (acct.sessions.length > 8) {
        const old = acct.sessions.shift();
        await this.storage.delete(old);
      }
      await this.storage.put("acct:" + usernameLower, acct);
    }
    return token;
  }
  async sessionAccount(request) {
    const token = tokenFromRequest(request);
    if (!token) return null;
    const key = "sess:" + (await sha256Hex(token));
    const sess = await this.storage.get(key);
    if (!sess) return null;
    if (sess.expires < Date.now()) { await this.storage.delete(key); return null; }
    const acct = await this.storage.get("acct:" + sess.u);
    if (!acct) return null;
    return { acct, usernameLower: sess.u, sessionKey: key };
  }
  async authResponse(request, acct, usernameLower, status) {
    const token = await this.createSession(usernameLower);
    return json(request, {
      ok: true, username: acct.username, token,
      save: acct.save || null,
    }, status || 200, { "Set-Cookie": sessionCookie(token, SESSION_DAYS * 86400) });
  }
  async handleAuth(request, url) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const path = url.pathname;
    let body = {};
    if (request.method === "POST") {
      const text = await request.text();
      if (text.length > 98304) return json(request, { ok: false, error: "Dữ liệu quá lớn." }, 413);
      try { body = text ? JSON.parse(text) : {}; } catch (e) {
        return json(request, { ok: false, error: "Dữ liệu không hợp lệ." }, 400);
      }
    }

    if (path === "/auth/register" && request.method === "POST") {
      const username = cleanStr(body.username, 20);
      const password = typeof body.password === "string" ? body.password : "";
      if (!validUsername(username)) {
        return json(request, { ok: false, error: "Tên tài khoản 3–20 ký tự, chỉ gồm chữ, số, dấu _ . -" }, 400);
      }
      if (password.length < 6 || password.length > 72) {
        return json(request, { ok: false, error: "Mật khẩu cần từ 6 đến 72 ký tự." }, 400);
      }
      const lower = username.toLowerCase();
      const existing = await this.storage.get("acct:" + lower);
      if (existing) return json(request, { ok: false, error: "Tên tài khoản đã tồn tại, hãy đăng nhập hoặc chọn tên khác." }, 409);
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const hash = await hashPassword(password, salt, PBKDF2_ITERATIONS);
      const acct = {
        username, salt: b64(salt), hash: b64(hash), iterations: PBKDF2_ITERATIONS,
        createdAt: Date.now(), fails: 0, lockedUntil: 0, sessions: [],
        save: cleanSave(body.save),
      };
      pushHistory(acct, "login", "Tạo tài khoản " + username + " và bắt đầu lập nghiệp ở Laibercity");
      await this.storage.put("acct:" + lower, acct);
      return this.authResponse(request, acct, lower, 201);
    }

    if (path === "/auth/login" && request.method === "POST") {
      const username = cleanStr(body.username, 20);
      const password = typeof body.password === "string" ? body.password : "";
      if (!validUsername(username) || !password) {
        return json(request, { ok: false, error: "Nhập tên tài khoản và mật khẩu." }, 400);
      }
      const lower = username.toLowerCase();
      const acct = await this.storage.get("acct:" + lower);
      if (!acct) return json(request, { ok: false, error: "Tài khoản không tồn tại. Hãy tạo tài khoản mới." }, 404);
      if (acct.lockedUntil && acct.lockedUntil > Date.now()) {
        const mins = Math.max(1, Math.ceil((acct.lockedUntil - Date.now()) / 60000));
        return json(request, { ok: false, error: "Sai mật khẩu nhiều lần, thử lại sau " + mins + " phút." }, 429);
      }
      const hash = await hashPassword(password, unb64(acct.salt), acct.iterations || PBKDF2_ITERATIONS);
      if (!timingSafeEqual(hash, unb64(acct.hash))) {
        acct.fails = (acct.fails || 0) + 1;
        if (acct.fails >= 8) { acct.lockedUntil = Date.now() + 10 * 60000; acct.fails = 0; }
        await this.storage.put("acct:" + lower, acct);
        return json(request, { ok: false, error: "Sai mật khẩu." }, 401);
      }
      acct.fails = 0; acct.lockedUntil = 0;
      const hist = (acct.save && acct.save.history) || [];
      const lastLogin = [...hist].reverse().find(e => e.kind === "login");
      if (!lastLogin || Date.now() - lastLogin.t > 10 * 60000) {
        pushHistory(acct, "login", "Đăng nhập tài khoản " + acct.username);
      }
      await this.storage.put("acct:" + lower, acct);
      return this.authResponse(request, acct, lower, 200);
    }

    if (path === "/auth/me" && request.method === "GET") {
      const s = await this.sessionAccount(request);
      if (!s) return json(request, { ok: false, error: "Phiên đăng nhập đã hết hạn." }, 401);
      return json(request, { ok: true, username: s.acct.username, save: s.acct.save || null });
    }

    if (path === "/auth/save" && request.method === "POST") {
      const s = await this.sessionAccount(request);
      if (!s) return json(request, { ok: false, error: "Phiên đăng nhập đã hết hạn." }, 401);
      s.acct.save = cleanSave(body.save);
      await this.storage.put("acct:" + s.usernameLower, s.acct);
      return json(request, { ok: true, savedAt: s.acct.save ? s.acct.save.savedAt : null });
    }

    if (path === "/auth/history" && request.method === "GET") {
      const s = await this.sessionAccount(request);
      if (!s) return json(request, { ok: false, error: "Phiên đăng nhập đã hết hạn." }, 401);
      return json(request, { ok: true, username: s.acct.username,
        history: cleanHistory(s.acct.save && s.acct.save.history),
        story: (s.acct.save && s.acct.save.story) || null });
    }

    if (path === "/auth/history" && request.method === "POST") {
      const s = await this.sessionAccount(request);
      if (!s) return json(request, { ok: false, error: "Phiên đăng nhập đã hết hạn." }, 401);
      const text = cleanStr(body.text, 160);
      if (!text) return json(request, { ok: false, error: "Thiếu nội dung lịch sử." }, 400);
      pushHistory(s.acct, cleanStr(body.kind, 24) || "game", text);
      await this.storage.put("acct:" + s.usernameLower, s.acct);
      return json(request, { ok: true, history: cleanHistory(s.acct.save.history) });
    }

    if (path === "/auth/password" && request.method === "POST") {
      const s = await this.sessionAccount(request);
      if (!s) return json(request, { ok: false, error: "Phiên đăng nhập đã hết hạn." }, 401);
      const oldPw = typeof body.oldPassword === "string" ? body.oldPassword : "";
      const newPw = typeof body.newPassword === "string" ? body.newPassword : "";
      if (newPw.length < 6 || newPw.length > 72) {
        return json(request, { ok: false, error: "Mật khẩu mới cần từ 6 đến 72 ký tự." }, 400);
      }
      const hash = await hashPassword(oldPw, unb64(s.acct.salt), s.acct.iterations || PBKDF2_ITERATIONS);
      if (!timingSafeEqual(hash, unb64(s.acct.hash))) {
        return json(request, { ok: false, error: "Mật khẩu cũ không đúng." }, 401);
      }
      const salt = crypto.getRandomValues(new Uint8Array(16));
      s.acct.salt = b64(salt);
      s.acct.hash = b64(await hashPassword(newPw, salt, PBKDF2_ITERATIONS));
      s.acct.iterations = PBKDF2_ITERATIONS;
      // Sign out every other device, keep this session.
      for (const k of (s.acct.sessions || [])) {
        if (k !== s.sessionKey) await this.storage.delete(k);
      }
      s.acct.sessions = [s.sessionKey];
      await this.storage.put("acct:" + s.usernameLower, s.acct);
      return json(request, { ok: true });
    }

    if (path === "/auth/logout" && request.method === "POST") {
      const s = await this.sessionAccount(request);
      if (s) {
        await this.storage.delete(s.sessionKey);
        s.acct.sessions = (s.acct.sessions || []).filter(k => k !== s.sessionKey);
        await this.storage.put("acct:" + s.usernameLower, s.acct);
      }
      return json(request, { ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
    }

    return json(request, { ok: false, error: "Không tìm thấy đường dẫn." }, 404);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/auth/")) return this.handleAuth(request, url);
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
      att.x = num(m.x, -190, 190, 1.8); att.z = num(m.z, -190, 130, 26.6);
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
      att.x = num(m.x, -195, 195, att.x); att.z = num(m.z, -195, 135, att.z);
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
      return Response.json({ ok: true, service: "laibercity-multiplayer", maxPlayers: MAX_PLAYERS, accounts: true, history: true, story: true, interiors: true });
    }
    const id = env.CITY.idFromName("laibercity-main");
    return env.CITY.get(id).fetch(request);
  },
};
