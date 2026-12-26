"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { artistKey, leadArtist } = require("./artistArt");

const DAY = 24 * 60 * 60_000;
const FOUND_MS = 60 * DAY, NONE_MS = 7 * DAY, FAILED_MS = 60_000, GAP_MS = 400, MAX_SONGS = 1500;
const MATCH_SECONDS = 2, MAX_TEXT = 200, MAX_SECONDS = 7200, MAX_LINES = 600;
const SITE = "https://lrclib.net/api";
const HEADERS = { accept: "application/json", "user-agent": "RabbitHole-TV/1.0" };

const titleKey = (title) => artistKey(String(title ?? "")
  .replace(/\s*[([][^)\]]*[)\]]/g, " ")
  .replace(/\s+-\s+.*\b(remaster(ed)?|version|mix|edit|live|mono|stereo|deluxe)\b.*$/i, ""));

function parseSynced(text) {
  const lines = [];
  for (const row of String(text || "").split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)\]/g)];
    if (!stamps.length) continue;
    const words = row.slice(stamps[stamps.length - 1].index + stamps[stamps.length - 1][0].length).trim();
    for (const stamp of stamps) lines.push({ at: Math.round((Number(stamp[1]) * 60 + Number(stamp[2])) * 100) / 100, text: words });
  }
  return lines.sort((a, b) => a.at - b.at).slice(0, MAX_LINES);
}

function readSong(record) {
  if (!record || typeof record !== "object") return null;
  if (record.instrumental === true) return { instrumental: true, synced: false, lines: [] };
  const synced = parseSynced(record.syncedLyrics);
  if (synced.some((line) => line.text)) return { instrumental: false, synced: true, lines: synced };
  const plain = String(record.plainLyrics || "").split(/\r?\n/).map((text) => text.trim()).slice(0, MAX_LINES);
  while (plain.length && !plain[plain.length - 1]) plain.pop();
  return plain.some(Boolean) ? { instrumental: false, synced: false, lines: plain.map((text) => ({ text })) } : null;
}

function pickMatch(rows, { artist, title, duration }) {
  if (!Array.isArray(rows)) throw new Error("LRCLIB sent no song list");
  const close = rows.filter((row) => row && Math.abs(Number(row.duration) - duration) <= MATCH_SECONDS
    && titleKey(row.trackName) === titleKey(title)
    && [artistKey(artist), artistKey(leadArtist(artist))].includes(artistKey(leadArtist(row.artistName))));
  return close.find((row) => row.syncedLyrics) || close.find((row) => row.plainLyrics || row.instrumental) || null;
}

function songFrom(query = {}) {
  const text = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
  const song = { artist: text(query.artist), title: text(query.title), album: text(query.album), duration: Math.round(Number(query.duration)) };
  if (!song.artist || !song.title || [song.artist, song.title, song.album].some((value) => value.length > MAX_TEXT)) return null;
  if (!(song.duration > 0 && song.duration <= MAX_SECONDS)) return null;
  return song;
}

function createLyrics({ dir, fetchJson, sendJson, now = () => Date.now(), wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }) {
  const file = path.join(dir, "lyrics.json");
  const songs = new Map(), failed = new Map(), pending = new Map();
  let queue = Promise.resolve(), askedAt = -Infinity;

  try {
    for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(file, "utf8")))) songs.set(key, { at: Number(entry.at) || 0, song: entry.song && readSong(entry.song.raw) ? entry.song : null });
  } catch {}

  function save(key, song) {
    songs.delete(key);
    songs.set(key, { at: now(), song });
    if (songs.size > MAX_SONGS) songs.delete(songs.keys().next().value);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(Object.fromEntries(songs)));
    fs.renameSync(`${file}.tmp`, file);
  }

  async function call(route, params) {
    const early = askedAt + GAP_MS - now();
    if (early > 0) await wait(early);
    askedAt = now();
    const { response, body } = await fetchJson(`${SITE}/${route}?${new URLSearchParams(params)}`, { headers: HEADERS }, 8000);
    if (response.status === 404 && route === "get") return null;
    if (!response.ok) throw new Error(`LRCLIB answered HTTP ${response.status}`);
    return body;
  }

  function ask(song, key) {
    const turn = queue.then(async () => {
      let record = await call("get", { artist_name: song.artist, track_name: song.title, album_name: song.album, duration: String(song.duration) });
      if (!readSong(record)) record = pickMatch(await call("search", { artist_name: leadArtist(song.artist), track_name: song.title }), song);
      const found = readSong(record) ? { raw: { instrumental: record.instrumental === true, syncedLyrics: record.syncedLyrics || "", plainLyrics: record.plainLyrics || "" } } : null;
      save(key, found);
      return found;
    });
    queue = turn.catch(() => {});
    return turn;
  }

  async function lookup(query) {
    const song = songFrom(query);
    if (!song) return { found: false };
    const key = [artistKey(song.artist), titleKey(song.title), artistKey(song.album), song.duration].join("|");
    const known = songs.get(key);
    let saved;
    if (known && now() - known.at < (known.song ? FOUND_MS : NONE_MS)) saved = known.song;
    else if (now() - (failed.get(key) ?? -Infinity) >= FAILED_MS) {
      if (!pending.has(key)) pending.set(key, ask(song, key).finally(() => pending.delete(key)));
      try { saved = await pending.get(key); failed.delete(key); } catch { failed.set(key, now()); }
    }
    if (saved === undefined) {
      if (!known) throw new Error("Lyrics are unavailable right now");
      saved = known.song;
    }
    const read = saved && readSong(saved.raw);
    return read ? { found: true, ...read } : { found: false };
  }

  async function handle(res, url) {
    try { return sendJson(res, 200, await lookup(Object.fromEntries(url.searchParams))); } catch (error) { return sendJson(res, 503, { error: error.message }); }
  }

  return { lookup, handle };
}

module.exports = { createLyrics, parseSynced, readSong, pickMatch, titleKey, songFrom };
