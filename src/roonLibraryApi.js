"use strict";

const ACTIONS = new Set(["play", "next", "queue", "radio"]);
const SORTS = new Set(["artist", "added", "released", "most_played", "title", "popular", "random"]);
const IMAGE_ID = /^[a-z0-9]{4,40}$/;
const PAGE = 60;
const STREAM_PER_SOURCE = 24;

function filtersFrom(params) {
  const args = {};
  const text = (name) => { const value = String(params.get(name) || "").trim(); if (value) args[name] = value.slice(0, 120); };
  const bool = (name) => { const value = params.get(name); if (value === "true" || value === "false") args[name] = value === "true"; };
  const int = (name, min, max) => { const value = Number(params.get(name)); if (params.has(name) && Number.isInteger(value) && value >= min && value <= max) args[name] = value; };
  text("genre"); text("storage"); text("artist"); text("label"); text("text");
  const decade = Number(params.get("decade"));
  if (params.has("decade") && Number.isInteger(decade) && decade % 10 === 0 && decade >= 1900 && decade <= 2090) { args.year_from = decade; args.year_to = decade + 9; }
  const stars = Number(params.get("min_stars"));
  if (params.has("min_stars") && stars >= 0.5 && stars <= 5 && stars * 2 === Math.round(stars * 2)) args.min_stars = stars;
  bool("hires"); bool("identified"); bool("favorites"); bool("live"); bool("compilation");
  int("not_played_within_days", 1, 36500); int("played_within_days", 1, 36500); int("added_within_days", 1, 36500);
  return args;
}

const TOP_CACHE_MS = 10 * 60 * 1000;
const LEADING_KIND = /^(?:the\s+)?(?:artist|album|band|group)\s+/i;

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const letters = (value) => norm(value).replace(/[^\p{L}\p{N} ]+/gu, "").replace(/\s+/g, " ").trim();

function closeName(name, text) {
  const a = letters(name);
  const b = letters(text);
  return !!a && !!b && editDistance(a, b) <= Math.max(1, Math.floor(b.length / 5));
}

const norm = (value) => String(value || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();

function createRoonLibraryApi({ deepRoon, roon, readJson, sendJson, fetchImpl = fetch, clock = Date.now }) {
  let imageOrigin = "";
  let topCache = null;

  const learnImage = (url) => {
    try {
      const parsed = new URL(String(url || ""));
      const id = parsed.pathname.match(/^\/image\/([a-z0-9]+)\.jpg$/)?.[1];
      if (parsed.protocol !== "http:" || !id || !IMAGE_ID.test(id)) return "";
      if (!imageOrigin) imageOrigin = parsed.origin;
      return parsed.origin === imageOrigin ? `/api/roon-library/image/${id}` : "";
    } catch { return ""; }
  };
  const album = (row = {}) => ({ key: String(row.key || ""), title: row.title || "", artist: row.artist || "", year: row.year || null,
    format: row.format || "", stars: row.stars ?? null, image: learnImage(row.image_url) });

  async function recent() {
    const history = await deepRoon.call("roon_history", { limit: 500 });
    const plays = (history.plays || []).filter((play) => play.album);
    if (!plays.length) return { sections: [{ title: "", albums: [] }] };
    const oldest = Date.parse(String(plays.at(-1).at || "").replace(" ", "T"));
    const days = Number.isFinite(oldest) ? Math.min(36500, Math.max(1, Math.ceil((clock() - oldest) / 86400000)) + 1) : 36500;
    const byKey = new Map();
    const byName = new Map();
    for (let offset = 0, total = Infinity, page = 0; offset < total && page < 10; page += 1) {
      const args = { played_within_days: days, limit: 100 };
      if (offset) args.offset = offset;
      const result = await deepRoon.call("roon_library", args);
      const rows = result.rows || [];
      for (const row of rows) {
        byKey.set(String(row.key), row);
        byName.set(`${norm(row.title)}\u0000${norm(row.artist)}`, row);
      }
      total = result.total ?? 0;
      if (!rows.length) break;
      offset += rows.length;
    }
    const seen = new Map();
    for (const play of plays) {
      const match = byKey.get(String(play.album_key || "")) || byName.get(`${norm(play.album)}\u0000${norm(play.artist)}`);
      if (!match || seen.has(String(match.key))) continue;
      seen.set(String(match.key), { ...album(match), inLibrary: true, lastPlayed: play.at || "" });
      if (seen.size >= PAGE) break;
    }
    return { sections: [{ title: "", albums: [...seen.values()] }] };
  }

  async function findInLibrary(row) {
    const found = await deepRoon.call("roon_library", { text: String(row.album || "").slice(0, 120), limit: 20 });
    const exact = (found.rows || []).filter((item) => norm(item.title) === norm(row.album) && norm(item.artist) === norm(row.artist));
    return exact[0] || null;
  }

  async function top() {
    if (topCache && clock() - topCache.at < TOP_CACHE_MS) return topCache.payload;
    const result = await deepRoon.call("roon_top", { what: "albums", limit: 30 });
    const rows = result.rows || [];
    const albums = [];
    for (const row of rows) {
      const match = row.album ? await findInLibrary(row) : null;
      albums.push({ ...album(match || { title: row.album, artist: row.artist }),
        inLibrary: Boolean(match), plays: row.plays ?? null, lastPlayed: row.last_played || "" });
    }
    const payload = { since: result.from || "", sections: [{ title: "", albums }] };
    topCache = { at: clock(), payload };
    return payload;
  }

  async function picks() {
    const result = await deepRoon.call("roon_daily_picks", { limit: 12 });
    const sections = (result.boxes || []).filter((box) => box.rows?.length).map((box) => ({
      title: box.reason === "new_release" ? "New Releases" : `Because You Played ${box.because_you_played?.title || "Recently"}`,
      albums: box.rows.map((row) => ({ ...album(row), inLibrary: row.in_library === true }))
    }));
    return { day: result.day || "", sections };
  }
  const VIEWS = { recent, top, picks };

  async function find(words) {
    const query = words.replace(LEADING_KIND, "").trim() || words;
    let searched = query;
    let library = await deepRoon.call("roon_library", { text: query, sort: "artist", limit: PAGE });
    if (!(library.total > 0) && !(library.rows || []).length) {
      const artists = await deepRoon.call("roon_search", { query, kind: "artist", limit: 5 });
      const artist = (artists.rows || []).find((row) => row.albums_in_library > 0 && closeName(row.name, query));
      if (artist) {
        searched = String(artist.name);
        library = await deepRoon.call("roon_library", { artist: searched, sort: "artist", limit: PAGE });
      }
    }
    const streamed = await search(searched).catch(() => null);
    return { query, searched, total: library.total ?? 0, albums: (library.rows || []).map(album), sections: streamed ? streamed.sections : null };
  }

  async function search(text) {
    const result = await deepRoon.call("roon_search", { query: text, kind: "album", limit: 100 });
    const words = letters(text).split(" ").filter(Boolean);
    const has = (value, word) => ` ${letters(value)} `.includes(` ${word} `);
    const bySource = new Map();
    for (const row of result.rows || []) {
      const source = String(row.source || "").trim();
      if (!source || source === "library" || row.in_library || !/^\d+$/.test(String(row.key || ""))) continue;
      if (!words.length || !words.every((word) => has(`${row.artist || ""} ${row.title || ""}`, word))) continue;
      const byArtist = words.every((word) => has(row.artist, word));
      const list = bySource.get(source) || { byArtist: [], other: [] };
      (byArtist ? list.byArtist : list.other).push({ ...album(row), stream: true });
      bySource.set(source, list);
    }
    return { sections: [...bySource].map(([source, list]) => ({ title: `From ${source}`, albums: [...list.byArtist, ...list.other].slice(0, STREAM_PER_SOURCE) })) };
  }

  async function image(res, id) {
    if (!imageOrigin || !IMAGE_ID.test(id)) return sendJson(res, 404, { error: "Cover unavailable" });
    const response = await fetchImpl(`${imageOrigin}/image/${id}.jpg`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return sendJson(res, 404, { error: "Cover unavailable" });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 10 * 1024 * 1024) return sendJson(res, 404, { error: "Cover too large" });
    const type = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "image/jpeg"
      : bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png" : "";
    if (!type) return sendJson(res, 404, { error: "Cover unavailable" });
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" });
    return res.end(bytes);
  }

  async function handle(req, res, url) {
    const route = url.pathname.slice("/api/roon-library/".length);
    try {
      if (req.method === "GET" && route.startsWith("image/")) return await image(res, decodeURIComponent(route.slice(6)));
      if (!deepRoon.enabled) return sendJson(res, 503, { error: "The Roon Library tab needs Deep Roon MCP: set DEEP_ROON_URL." });
      if (req.method === "GET" && route === "albums") {
        const params = url.searchParams;
        const args = filtersFrom(params);
        const sort = String(params.get("sort") || "");
        if (SORTS.has(sort)) args.sort = sort;
        if (params.get("ascending") === "true") args.ascending = true;
        const offset = Number(params.get("offset"));
        if (Number.isInteger(offset) && offset > 0) args.offset = offset;
        args.limit = PAGE;
        const result = await deepRoon.call("roon_library", args);
        return sendJson(res, 200, { total: result.total ?? 0, offset: result.offset ?? args.offset ?? 0, limit: PAGE, albums: (result.rows || []).map(album) });
      }
      if (req.method === "GET" && route === "search") {
        const text = String(url.searchParams.get("text") || "").trim();
        if (!text) return sendJson(res, 400, { error: "Send the words to search for." });
        return sendJson(res, 200, await find(text.slice(0, 120)));
      }
      if (req.method === "GET" && route.startsWith("view/")) {
        const name = route.slice(5);
        if (!Object.hasOwn(VIEWS, name)) return sendJson(res, 404, { error: "Unknown Roon Library view." });
        return sendJson(res, 200, await VIEWS[name]());
      }
      if (req.method === "GET" && route === "focus") {
        const result = await deepRoon.call("roon_focus", filtersFrom(url.searchParams));
        return sendJson(res, 200, { totalAlbums: result.total_albums ?? 0, genres: result.genres || [], decades: result.decades || [], stars: result.stars || [],
          libraries: (result.storage || []).filter((item) => item?.name).map((item) => ({ name: String(item.name), albums: item.albums ?? 0 })) });
      }
      if (req.method === "GET" && /^album\/\d+$/.test(route)) {
        const result = await deepRoon.call("roon_album", { key: route.slice(6) });
        return sendJson(res, 200, { album: album(result.album), artists: (result.artists || []).map((a) => a.name).filter(Boolean),
          length: result.length || "", discs: result.discs || 1, identified: result.identified !== false,
          tracks: (result.tracks || []).map((t) => ({ title: t.title || "", length: t.length || "", disc: t.disc || null })) });
      }
      if (req.method === "POST" && route === "play") {
        const body = await readJson(req);
        const action = String(body.action || "");
        const key = String(body.key || "");
        if (!ACTIONS.has(action) || !/^\d+$/.test(key) || !body.zoneId) return sendJson(res, 400, { error: "Send an album key, a Roon zone and one of play, next, queue or radio." });
        const found = await deepRoon.call("roon_album", { key });
        const title = found.album?.title || "";
        const artists = [...new Set([found.album?.artist, ...(found.artists || []).map((a) => a.name)].filter(Boolean))];
        const exact = async (wanted, zone) => {
          const played = await deepRoon.call("roon_play", { key, zone, mode: { play: "now", next: "next", queue: "queue" }[wanted] });
          if (wanted === "play" && played.started === false) return { success: false, reason: `Roon did not start ${title} on ${zone}.` };
          return { success: true, action: wanted, match: { title, subtitle: found.album?.artist || "" } };
        };
        const source = String(found.album?.source || "");
        if (source && source !== "library" && !found.album?.in_library) {
          if (action === "radio") return sendJson(res, 409, { error: `Start Radio works on library albums; ${title} is on ${source}.` });
          let zone = "";
          try { zone = roon.getZone(String(body.zoneId))?.display_name || ""; } catch { zone = ""; }
          if (!zone) return sendJson(res, 400, { error: "Pick a Roon zone first." });
          const streamed = await exact(action, zone);
          return streamed.success ? sendJson(res, 200, streamed) : sendJson(res, 409, { error: streamed.reason });
        }
        const result = await roon.playLibraryAlbum({ title, artists, exact }, String(body.zoneId), action);
        return result.success ? sendJson(res, 200, result) : sendJson(res, 409, { error: result.reason || "Roon did not play the album." });
      }
      return sendJson(res, 404, { error: "Unknown Roon Library endpoint." });
    } catch (error) {
      return sendJson(res, error.statusCode || 502, { error: error.message });
    }
  }

  return { handle };
}

module.exports = { createRoonLibraryApi, filtersFrom };
