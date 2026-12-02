/* What the page needs from the outside world, in one place.
   The page asks for five things by name: "db" (saved shelves), "user" (who is saving), "assets" (shelf photos),
   "search" (finding a book) and "tts" (a voice). Here they are provided by Supabase and Open Library.
   To move the site to another backend, rewrite this file and leave index.html alone. */
(function () {
  "use strict";
  const C = window.SHELF_CONFIG || {};
  const hasDb = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(C.supabaseUrl || "") && !!C.supabaseKey;
  const SB_SRC = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
  const BUCKET = "photos";

  /* ── Supabase, loaded only when the site is configured for it ── */
  let clientP = null;
  function client() {
    if (!clientP) clientP = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SB_SRC; s.async = true;
      s.onload = () => { try { resolve(window.supabase.createClient(C.supabaseUrl.replace(/\/$/, ""), C.supabaseKey)); } catch (e) { reject(e); } };
      s.onerror = () => reject({ code: "offline" });
      document.head.append(s);
    });
    return clientP;
  }
  const fail = e => ({ code: (e && (e.code || e.status)) || "error", message: (e && e.message) || "" });

  /* ── identity: nobody signs up. The first save makes an anonymous account that lives in this browser. ── */
  const user = {
    async id() { const c = await client(); const { data } = await c.auth.getSession(); return (data.session && data.session.user.id) || null; },
    async ensure() {
      const c = await client(); const { data } = await c.auth.getSession();
      if (data.session) return data.session.user.id;
      const r = await c.auth.signInAnonymously(); if (r.error) throw fail(r.error);
      return r.data.user.id;
    },
    async canEdit() { return false; }
  };

  /* ── shelves: one row per reader. The page listens; we read on load, after a save, and once a minute while the tab is in view. ── */
  const listeners = []; let timer = 0;
  async function refresh() {
    const c = await client();
    const { data, error } = await c.from("shelves").select("id,data").order("updated_at", { ascending: false }).limit(200);
    if (error) throw fail(error);
    const snap = { docs: (data || []).map(r => ({ id: r.id, data: () => r.data || {} })) };
    listeners.forEach(f => { try { f(snap); } catch (e) {} });
  }
  const db = {
    doc(path) {
      const [col, id] = String(path).split("/");
      if (col === "notes") return {
        /* the host's notes live in config.js, so they are changed by editing that file */
        onSnapshot(cb) { const n = C.hostNotes || {}; setTimeout(() => cb({ exists: true, data: () => ({ ...n }) }), 0); return () => {}; },
        set() { return Promise.reject({ code: "permission_denied" }); }
      };
      return db.collection(col).doc(id);
    },
    collection(name) {
      return {
        doc(id) {
          return {
            async set(data) {
              const c = await client();
              const { error } = await c.from(name).upsert({ id, data, updated_at: new Date().toISOString() });
              if (error) throw fail(error);
              refresh().catch(() => {});
            }
          };
        },
        onSnapshot(cb, onErr) {
          listeners.push(cb);
          refresh().catch(e => { if (onErr) onErr(e); });
          if (!timer) {
            timer = setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, 60000);
            document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh().catch(() => {}); });
          }
          return () => {};
        }
      };
    }
  };

  /* ── photos: a public bucket, each reader writing only inside a folder named after their own id.
     The page knows a photo by one short id, "<reader id>_<random>", which maps to "<reader id>/<random>.jpg". ── */
  const pathOf = id => { const i = String(id).lastIndexOf("_"); return id.slice(0, i) + "/" + id.slice(i + 1) + ".jpg"; };
  const assets = {
    async upload(blob) {
      const c = await client(); const uid = await user.ensure();
      const id = uid + "_" + Math.random().toString(36).slice(2, 12);
      const { error } = await c.storage.from(BUCKET).upload(pathOf(id), blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw fail(error);
      return { id };
    },
    async delete(id) { const c = await client(); await c.storage.from(BUCKET).remove([pathOf(id)]); },
    url(id) { return C.supabaseUrl.replace(/\/$/, "") + "/storage/v1/object/public/" + BUCKET + "/" + pathOf(id); }
  };

  /* ── finding a book: Open Library, an open catalogue with no key. ── */
  const AREA_WORDS = [
    ["Fiction", /\b(fiction|novel|short stories|fantasy|mystery)\b/],
    ["Memoir", /\b(biograph|autobiograph|memoir|personal narratives|diaries)/],
    ["Philosophy", /\b(philosoph|ethics|stoic)/],
    ["Business", /\b(business|econom|management|finance|invest|entrepreneur|leadership)/],
    ["Science", /\b(science|physics|biology|mathemat|astronom|evolution|neuroscience)/],
    ["Art & Design", /\b(art|design|architecture|photography|typography)\b/],
    ["Tech & Growth", /\b(technology|computer|software|internet|startup|artificial intelligence|programming)/],
    ["History & Society", /\b(history|politic|sociolog|social|war|civilization|democracy)/],
    ["Mind & Life", /\b(psycholog|self-help|meaning|mindfulness|habit|happiness|conduct of life)/]
  ];
  const areaOf = subjects => { const s = (subjects || []).slice(0, 40).join(" · ").toLowerCase(); const hit = AREA_WORDS.find(([, re]) => re.test(s)); return hit ? hit[0] : ""; };
  const JUNK = /^(summary|workbook|study guide|analysis|a joosr guide)\b|summarized for|\bsummary of\b|\b(workbook|journal|notebook|planner)\b/i;
  const firstSentences = (t, max) => {
    t = String(t || "").replace(/\s+/g, " ").replace(/\[\d+\]|\(\[?source\]?.*$/i, "").trim(); if (t.length <= max) return t;
    const cut = t.slice(0, max), i = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    return i > 60 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, "") + "…";
  };
  async function about(key) {
    try {
      const r = await fetch("https://openlibrary.org" + key + ".json"); if (!r.ok) return "";
      const w = await r.json(), d = w.description; return firstSentences(typeof d === "string" ? d : (d && d.value) || "", 200);
    } catch (e) { return ""; }
  }
  const search = {
    async find(q) {
      const u = new URL("https://openlibrary.org/search.json");
      /* the catalogue refuses a general query under three characters, which a short Chinese title often is */
      u.searchParams.set(q.length < 3 ? "title" : "q", q); u.searchParams.set("limit", "14"); u.searchParams.set("lang", "en");
      u.searchParams.set("fields", "key,title,author_name,first_publish_year,cover_i,subject,edition_count,editions,editions.title,editions.cover_i,editions.language");
      let r; try { r = await fetch(u); } catch (e) { throw { code: "offline" }; }
      if (r.status === 429) throw { code: "rate_limited" }; if (!r.ok) throw { code: "upstream_error" };
      /* well-published works first (three editions or more), each group in the catalogue's own order */
      const all = ((await r.json()).docs || []), docs = [...all.filter(d => (d.edition_count || 0) >= 3), ...all.filter(d => (d.edition_count || 0) < 3)];
      const seen = new Set(), rows = [];
      for (const d of docs) {
        const ed = (d.editions && d.editions.docs && d.editions.docs[0]) || {};
        const title = String(ed.title || d.title || "").replace(/\s*[=:\/]\s*$/, "").trim(), author = (d.author_name || []).slice(0, 2).join(", ");
        if (!title || (JUNK.test(title) && (d.edition_count || 0) <= 2)) continue;
        const k = (title + "|" + author).toLowerCase(); if (seen.has(k)) continue; seen.add(k);
        rows.push({ title, author, year: d.first_publish_year || null, area: areaOf(d.subject), cv: ed.cover_i || d.cover_i || 0, key: d.key });
        if (rows.length === 5) break;
      }
      const abouts = await Promise.all(rows.map(x => x.key ? about(x.key) : ""));
      return rows.map((x, i) => ({ title: x.title, author: x.author, year: x.year, area: x.area, cv: x.cv, about: abouts[i] }));
    }
  };

  /* ── notes: one line a reader leaves on another reader's shelf. The table's own rules decide who may write and remove. ── */
  /* a note with no shelf_id is on the host's shelf, the one built into the page */
  const isRowId = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v));
  const hellos = {
    async list(shelfId) {
      const c = await client();
      const q = c.from("hellos").select("id,author_id,body,created_at");
      const { data, error } = await (isRowId(shelfId) ? q.eq("shelf_id", shelfId) : q.is("shelf_id", null)).order("created_at", { ascending: false }).limit(30);
      if (error) throw fail(error);
      return (data || []).map(r => ({ id: r.id, from: r.author_id, body: String(r.body || ""), at: Date.parse(r.created_at) || 0 }));
    },
    async add(shelfId, body) { const c = await client(); await user.ensure(); const { error } = await c.from("hellos").insert({ shelf_id: isRowId(shelfId) ? shelfId : null, body }); if (error) throw fail(error); },
    async remove(id) { const c = await client(); const { error } = await c.from("hellos").delete().eq("id", id); if (error) throw fail(error); }
  };

  const caps = { db: hasDb ? db : null, user: hasDb ? user : null, assets: hasDb ? assets : null, hellos: hasDb ? hellos : null, search };
  window.claude = {
    standalone: true,
    /* the page falls back to recorded audio and the browser's own voice when "tts" is refused */
    use(name) { return name in caps ? Promise.resolve(caps[name]) : Promise.reject({ code: "unavailable" }); },
    cover(id) { return "https://covers.openlibrary.org/b/id/" + id + "-L.jpg"; }
  };
})();
