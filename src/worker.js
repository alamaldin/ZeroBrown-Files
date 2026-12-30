const tg = async (env, method, body) =>
  (await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
  })).json();

const hmac = async (key, data) => {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data)));
};

// التحقق من أن الطلب صادر فعلاً من Mini App
async function auth(initData, env) {
  const p = new URLSearchParams(initData);
  const hash = p.get("hash"); p.delete("hash");
  const check = [...p].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), env.BOT_TOKEN);
  const hex = [...await hmac(secret, check)].map(b => b.toString(16).padStart(2, "0")).join("");
  if (hex !== hash || Date.now() / 1000 - p.get("auth_date") > 86400) return null;
  return JSON.parse(p.get("user")).id;
}

async function onUpdate(u, env) {
  const c = u.my_chat_member;
  if (c && c.chat.type !== "private") {
    const s = c.new_chat_member.status;
    const ok = s === "administrator" || (s === "member" && c.chat.type !== "channel");
    return ok
      ? env.DB.prepare("INSERT OR REPLACE INTO dests VALUES(?,?,?)").bind(c.chat.id, c.from.id, c.chat.title).run()
      : env.DB.prepare("DELETE FROM dests WHERE chat_id=?").bind(c.chat.id).run();
  }
  const m = u.message;
  if (!m || m.chat.type !== "private") return;
  const reply = (text, extra) => tg(env, "sendMessage", { chat_id: m.chat.id, text, ...extra });
  const f = m.document || m.video || m.audio || m.voice || m.animation || m.video_note || m.photo?.at(-1);
  if (f) {
    const name = f.file_name || m.caption?.slice(0, 80) || `ملف ${m.message_id}`;
    await env.DB.prepare("INSERT OR IGNORE INTO files(user_id,msg_id,name,size) VALUES(?,?,?,?)")
      .bind(m.from.id, m.message_id, name, f.file_size || 0).run();
    return reply(`حُفظ: ${name}`);
  }
  return reply("أرسل لي أي ملف لحفظه، ثم افتح مدير الملفات.", {
    reply_markup: { inline_keyboard: [[{ text: "فتح مدير الملفات", web_app: { url: env.WEBAPP_URL } }]] }
  });
}

async function api(b, uid, env) {
  const db = env.DB;
  const ids = (b.ids || []).map(Number).slice(0, 90);
  const marks = ids.map(() => "?").join(",");
  if (b.action === "list") return {
    files: (await db.prepare("SELECT id,name,size,folder FROM files WHERE user_id=? ORDER BY id DESC").bind(uid).all()).results,
    dests: (await db.prepare("SELECT chat_id,title FROM dests WHERE owner=?").bind(uid).all()).results
  };
  if (!ids.length) return { error: "لم تحدد ملفات" };
  const where = `user_id=? AND id IN (${marks})`;
  if (b.action === "move") await db.prepare(`UPDATE files SET folder=? WHERE ${where}`).bind(String(b.folder || "").slice(0, 40), uid, ...ids).run();
  if (b.action === "delete") await db.prepare(`DELETE FROM files WHERE ${where}`).bind(uid, ...ids).run();
  if (b.action === "forward") {
    const to = Number(b.to) || uid;
    if (to !== uid) {
      const d = await db.prepare("SELECT 1 FROM dests WHERE chat_id=? AND owner=?").bind(to, uid).first();
      const me = await tg(env, "getChatMember", { chat_id: to, user_id: uid });
      if (!d || !["creator", "administrator"].includes(me.result?.status)) return { error: "لست مشرفاً في هذه الوجهة" };
    }
    const rows = (await db.prepare(`SELECT msg_id FROM files WHERE ${where} ORDER BY msg_id`).bind(uid, ...ids).all()).results;
    const r = await tg(env, "copyMessages", { chat_id: to, from_chat_id: uid, message_ids: rows.map(x => x.msg_id) });
    return r.ok ? { sent: r.result.length } : { error: r.description };
  }
  return { ok: true };
}

export default {
  async fetch(req, env) {
    const cors = {
      "access-control-allow-origin": new URL(env.WEBAPP_URL).origin,
      "access-control-allow-headers": "content-type,x-init-data"
    };
    const path = new URL(req.url).pathname;
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return new Response("ok");
    if (path === "/webhook") {
      if (req.headers.get("x-telegram-bot-api-secret-token") !== env.WEBHOOK_SECRET) return new Response("no", { status: 403 });
      await onUpdate(await req.json(), env);
      return new Response("ok");
    }
    const uid = await auth(req.headers.get("x-init-data") || "", env);
    if (!uid) return Response.json({ error: "افتح التطبيق من داخل البوت" }, { status: 401, headers: cors });
    return Response.json(await api(await req.json(), uid, env), { headers: cors });
  }
};
