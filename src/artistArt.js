"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const DAY = 24 * 60 * 60_000;
const FOUND_MS = 90 * DAY, NONE_MS = 14 * DAY, FAILED_MS = 60_000, GAP_MS = 2100;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024, MAX_IMAGES = 400, MAX_ARTISTS = 5000;
const IMAGE_ID = /^[0-9a-f]{24}$/;
const NOT_ARTISTS = new Set(["various artists", "various", "unknown artist", "unknown"]);

const artistKey = (name) => String(name ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const leadArtist = (name) => String(name ?? "").split(/\s+\/\s+|\s*;\s*|\s+(?:feat\.?|ft\.?|featuring)\s+/i)[0].trim();

function imageUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && /(^|\.)theaudiodb\.com$/.test(url.hostname) ? url.href : "";
  } catch { return ""; }
}

function readArtist(body, key) {
  if (!body || typeof body !== "object" || !("artists" in body) || (body.artists !== null && !Array.isArray(body.artists))) throw new Error("TheAudioDB sent no artist list");
  const same = (body.artists || []).filter((row) => artistKey(row?.strArtist) === key);
  if (same.length !== 1) return null;
  const [row] = same;
  const photos = ["", "2", "3", "4"].map((n) => imageUrl(row[`strArtistFanart${n}`])).filter(Boolean);
  const logo = imageUrl(row.strArtistLogo);
  return logo || photos.length ? { logo, photos } : null;
}

function imageType(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return "";
}

function createArtistArt({ apiKey, dir, fetchJson, fetchImpl = fetch, sendJson, now = () => Date.now(), wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }) {
  const enabled = /^[\w-]+$/.test(String(apiKey || ""));
  const file = path.join(dir, "artists.json");
  const artists = new Map(), images = new Map(), failed = new Map(), pending = new Map(), downloads = new Map();
  let queue = Promise.resolve(), askedAt = -Infinity;

  const imageId = (url) => crypto.createHash("sha1").update(url).digest("hex").slice(0, 24);
  const index = (art) => [art.logo, ...art.photos].filter(Boolean).forEach((url) => images.set(imageId(url), url));

  if (enabled) {
    try {
      for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(file, "utf8")))) {
        const art = entry.art ? { logo: imageUrl(entry.art.logo), photos: (entry.art.photos || []).map(imageUrl).filter(Boolean) } : null;
        artists.set(key, { at: Number(entry.at) || 0, art });
        if (art) index(art);
      }
    } catch {}
  }

  function writeWhole(target, data) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${target}.tmp`, data);
    fs.renameSync(`${target}.tmp`, target);
  }

  function save(key, art) {
    artists.delete(key);
    artists.set(key, { at: now(), art });
    if (artists.size > MAX_ARTISTS) artists.delete(artists.keys().next().value);
    if (art) index(art);
    writeWhole(file, JSON.stringify(Object.fromEntries(artists)));
  }

  function ask(name, key) {
    const turn = queue.then(async () => {
      const early = askedAt + GAP_MS - now();
      if (early > 0) await wait(early);
      askedAt = now();
      const { response, body } = await fetchJson(`https://www.theaudiodb.com/api/v1/json/${apiKey}/search.php?${new URLSearchParams({ s: name })}`, { headers: { accept: "application/json" } }, 8000);
      if (!response.ok) throw new Error(`TheAudioDB answered HTTP ${response.status}`);
      const art = readArtist(body, key);
      save(key, art);
      return art;
    });
    queue = turn.catch(() => {});
    return turn;
  }

  async function find(name) {
    const key = artistKey(name);
    if (!key || key.length > 120 || NOT_ARTISTS.has(key)) return null;
    const known = artists.get(key);
    if (known && now() - known.at < (known.art ? FOUND_MS : NONE_MS)) return known.art;
    if (now() - (failed.get(key) ?? -Infinity) >= FAILED_MS) {
      if (!pending.has(key)) pending.set(key, ask(name, key).finally(() => pending.delete(key)));
      try {
        const art = await pending.get(key);
        failed.delete(key);
        return art;
      } catch { failed.set(key, now()); }
    }
    if (known) return known.art;
    throw new Error("Artist art is unavailable right now");
  }

  async function lookup(name) {
    if (!enabled) return { enabled: false };
    const full = String(name ?? "").trim(), lead = leadArtist(full);
    let art = await find(full), whole = true;
    if (!art && artistKey(lead) !== artistKey(full)) { art = await find(lead); whole = false; }
    const link = (url) => `/api/artist-art/image/${imageId(url)}`;
    return { enabled: true, logo: art?.logo && whole ? link(art.logo) : "", photos: (art?.photos || []).map(link) };
  }

  function trimImages() {
    const kept = fs.readdirSync(dir).filter((name) => IMAGE_ID.test(name)).map((name) => ({ name, at: fs.statSync(path.join(dir, name)).mtimeMs })).sort((a, b) => b.at - a.at);
    for (const { name } of kept.slice(MAX_IMAGES)) fs.unlinkSync(path.join(dir, name));
  }

  async function download(id) {
    const response = await fetchImpl(images.get(id), { redirect: "error", signal: AbortSignal.timeout(15000) });
    if (!response.ok || Number(response.headers.get("content-length")) > MAX_IMAGE_BYTES) throw new Error("Artist image unavailable");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_IMAGE_BYTES || !imageType(bytes)) throw new Error("Artist image unavailable");
    writeWhole(path.join(dir, id), bytes);
    trimImages();
    return bytes;
  }

  async function image(id) {
    if (!enabled || !IMAGE_ID.test(id) || !images.has(id)) return null;
    try { return fs.readFileSync(path.join(dir, id)); } catch {}
    if (!downloads.has(id)) downloads.set(id, download(id).finally(() => downloads.delete(id)));
    return downloads.get(id).catch(() => null);
  }

  async function handle(res, url) {
    if (url.pathname.startsWith("/api/artist-art/image/")) {
      const bytes = await image(url.pathname.slice("/api/artist-art/image/".length));
      if (!bytes) return sendJson(res, 404, { error: "Artist image unavailable" });
      res.writeHead(200, { "Content-Type": imageType(bytes), "Cache-Control": "private, max-age=604800", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" });
      return res.end(bytes);
    }
    if (url.pathname !== "/api/artist-art") return sendJson(res, 404, { error: "Not found" });
    try { return sendJson(res, 200, await lookup(url.searchParams.get("name"))); } catch (error) { return sendJson(res, 503, { error: error.message }); }
  }

  return { lookup, image, handle };
}

module.exports = { createArtistArt, artistKey, leadArtist, readArtist };
