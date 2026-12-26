"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createLyrics, parseSynced, readSong, titleKey } = require("../src/lyrics");
const tv = require("../public/tvModel");
const browse = require("../public/tvBrowseModel");
const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const SONG = { artist: "The Paper Lanterns", title: "Harbor Lights at Dusk", album: "Low Tide Signals", duration: "338" };
const SYNCED = "[00:12.50] Under the pier the lanterns hum\n[00:18.00] Counting boats that never come";
const record = (extra = {}) => ({ trackName: "Harbor Lights at Dusk", artistName: "The Paper Lanterns", albumName: "Low Tide Signals", duration: 338, instrumental: false, plainLyrics: "Under the pier the lanterns hum\nCounting boats that never come", syncedLyrics: SYNCED, ...extra });

function service(t, { get = null, search = [], status = 200, dir } = {}) {
  const at = { now: 1e9, status, get, search }, asked = [], waits = [];
  dir ||= fs.mkdtempSync(path.join(os.tmpdir(), "lyrics-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const lyrics = createLyrics({ dir, now: () => at.now, wait: async (ms) => { waits.push(ms); at.now += ms; }, sendJson: () => {},
    fetchJson: async (url, options) => {
      const address = new URL(url);
      asked.push({ host: address.host, route: address.pathname, params: Object.fromEntries(address.searchParams), headers: options.headers });
      if (at.status !== 200) return { response: { ok: false, status: at.status }, body: null };
      if (address.pathname === "/api/get") return at.get ? { response: { ok: true, status: 200 }, body: at.get } : { response: { ok: false, status: 404 }, body: { code: 404 } };
      return { response: { ok: true, status: 200 }, body: at.search };
    } });
  return { lyrics, at, asked, waits, dir };
}

test("timed lyrics are read in time order, a line with two times shows twice, and tag lines are skipped", () => {
  assert.deepEqual(parseSynced("[ar: Somebody]\n[00:20.00] Second\n[00:05.5][01:00.25] Chorus\n[00:10.00]\n"), [
    { at: 5.5, text: "Chorus" }, { at: 10, text: "" }, { at: 20, text: "Second" }, { at: 60.25, text: "Chorus" }
  ]);
});

test("timed lyrics win over plain ones, plain ones are kept when there is no timing, and an instrumental says so", () => {
  assert.equal(readSong(record()).synced, true);
  assert.deepEqual(readSong(record({ syncedLyrics: "" })), { instrumental: false, synced: false, lines: [{ text: "Under the pier the lanterns hum" }, { text: "Counting boats that never come" }] });
  assert.deepEqual(readSong(record({ instrumental: true, plainLyrics: "", syncedLyrics: "" })), { instrumental: true, synced: false, lines: [] });
  assert.equal(readSong(record({ plainLyrics: "", syncedLyrics: "" })), null);
});

test("a song is looked up by artist, title, album and length on LRCLIB, and nothing else is sent", async (t) => {
  const { lyrics, asked } = service(t, { get: record() });
  const found = await lyrics.lookup(SONG);
  assert.equal(found.found, true);
  assert.deepEqual(found.lines[0], { at: 12.5, text: "Under the pier the lanterns hum" });
  assert.equal(asked.length, 1);
  assert.equal(asked[0].host, "lrclib.net");
  assert.deepEqual(asked[0].params, { artist_name: SONG.artist, track_name: SONG.title, album_name: SONG.album, duration: "338" });
  assert.equal(asked[0].headers["user-agent"], "RabbitHole-TV/1.0");
});

test("a stream or a song without a length is never looked up", async (t) => {
  const { lyrics, asked } = service(t, { get: record() });
  assert.deepEqual(await lyrics.lookup({ ...SONG, duration: "0" }), { found: false });
  assert.deepEqual(await lyrics.lookup({ ...SONG, artist: "" }), { found: false });
  assert.equal(asked.length, 0);
  assert.equal(tv.lyricsQuery({ title: "Live Set", artist: "Mira Vale", live: true, duration: 0 }), null);
  assert.deepEqual(tv.lyricsQuery({ title: "Copper Static", artist: "Mira Vale", album: "", duration: 311.6 }), { artist: "Mira Vale", title: "Copper Static", album: "", duration: "312" });
});

test("a radio song is looked up by the length its lookup found, never by the time the station has been playing", () => {
  const zone = (enrichment) => ({ zone_id: "z1", display_name: "Den", state: "playing", now_playing: { seek_position: 631, two_line: { line1: "Example FM", line2: "Mira Vale - Copper Static" }, radio_lookup: { artist: "Mira Vale", title: "Copper Static", durationMs: null }, radio_enrichment: enrichment } });
  const card = tv.roonCard(zone({ verified: true, album: "Night Signals", durationMs: 147000 }));
  assert.equal(card.duration, 0, "the seek bar still says Live");
  assert.deepEqual(tv.lyricsQuery(card), { artist: "Mira Vale", title: "Copper Static", album: "Night Signals", duration: "147" });
  assert.equal(tv.lyricsQuery(tv.roonCard(zone({ verified: false, durationMs: 147000 }))), null, "an unverified match lends no length");
  assert.equal(tv.lyricsQuery(tv.roonCard(zone(undefined))), null);
});

test("radio lyrics drop their timing, because a station never says how far into the song it is", () => {
  const plain = tv.untimed({ found: true, synced: true, instrumental: false, lines: [{ at: 1, text: "one" }, { at: 5, text: "" }] });
  assert.deepEqual(plain, { found: true, synced: false, instrumental: false, lines: [{ text: "one" }, { text: "" }] });
  assert.equal(tv.lyricLine(plain, 5), -1);
  assert.deepEqual(tv.untimed({ found: false }), { found: false });
});

test("when the exact album is unknown, a search takes only the same song within two seconds, under the first artist", async (t) => {
  const remaster = { ...SONG, title: "Harbor Lights at Dusk (2024 Remaster)", artist: "The Paper Lanterns feat. June Harbor" };
  assert.equal(titleKey("Harbor Lights at Dusk - 2024 Remastered Version"), titleKey("Harbor Lights at Dusk"));
  const near = service(t, { search: [record({ duration: 512, syncedLyrics: "[00:01.00] Extended" }), record({ duration: 339.5 })] });
  const found = await near.lyrics.lookup(remaster);
  assert.equal(found.lines[0].text, "Under the pier the lanterns hum");
  assert.equal(near.asked[1].route, "/api/search");
  assert.equal(near.asked[1].params.artist_name, "The Paper Lanterns");
  const far = service(t, { search: [record({ duration: 345 }), record({ duration: 338, trackName: "Harbor Lights" })] });
  assert.deepEqual(await far.lyrics.lookup(remaster), { found: false }, "a different length or title is another recording, so no lyrics");
});

test("each song is asked for once, also after a restart, and a song without lyrics is remembered too", async (t) => {
  const first = service(t, { get: record() });
  await first.lyrics.lookup(SONG);
  await first.lyrics.lookup(SONG);
  assert.equal(first.asked.length, 1);
  const again = service(t, { dir: first.dir });
  assert.equal((await again.lyrics.lookup(SONG)).found, true);
  assert.equal(again.asked.length, 0);
  const none = service(t);
  await none.lyrics.lookup(SONG);
  await none.lyrics.lookup(SONG);
  assert.equal(none.asked.length, 2, "one exact try and one search, then remembered");
});

test("a failed request is an error, is not remembered as no lyrics, and is tried again after a minute", async (t) => {
  const { lyrics, at, asked } = service(t, { status: 503 });
  await assert.rejects(lyrics.lookup(SONG), /unavailable/);
  await assert.rejects(lyrics.lookup(SONG), /unavailable/);
  assert.equal(asked.length, 1);
  at.status = 200; at.get = record(); at.now += 60_000;
  assert.equal((await lyrics.lookup(SONG)).found, true);
});

test("requests to LRCLIB are spaced apart", async (t) => {
  const { lyrics, waits } = service(t);
  await lyrics.lookup(SONG);
  assert.deepEqual(waits, [400]);
});

test("the current line is the last one whose time has come, and none before the singing starts", () => {
  const song = { synced: true, lines: [{ at: 12.5, text: "a" }, { at: 18, text: "b" }, { at: 30, text: "c" }] };
  assert.equal(tv.lyricLine(song, 5), -1);
  assert.equal(tv.lyricLine(song, 12.3), 0, "a line lights a quarter second early");
  assert.equal(tv.lyricLine(song, 29), 1);
  assert.equal(tv.lyricLine(song, 400), 2);
  assert.equal(tv.lyricLine({ synced: false, lines: [{ text: "a" }] }, 50), -1);
});

test("the visualizer follows the song's own waveform around the playing spot, and is flat outside the song", () => {
  const peaks = [0, 0.5, 1, 0.5];
  assert.equal(tv.peakAt(peaks, 50, 100), 0.75);
  assert.equal(tv.peakAt(peaks, -5, 100), 0);
  assert.equal(tv.peakAt(null, 50, 100), 0);
  assert.deepEqual(tv.vizLevels(peaks, 50, 100, 3, 50), [0.12, 1, 1]);
  assert.equal(tv.vizLevels([], 50, 100, 3), null);
});

test("on a song mastered loud all the way through, the bars still rise and fall with the swings around the playing spot", () => {
  const loud = Array.from({ length: 240 }, (_, i) => (i % 2 ? 0.8 : 0.95));
  const levels = tv.vizLevels(loud, 100, 240, 40, 24);
  assert.ok(Math.max(...levels) === 1 && Math.min(...levels) < 0.3, `bars span ${Math.min(...levels)} to ${Math.max(...levels)}`);
  assert.deepEqual([...new Set(tv.vizLevels(new Array(240).fill(0), 100, 240, 10))], [0.12], "silence stays low and flat");
  const tiny = tv.vizLevels(Array.from({ length: 240 }, (_, i) => (i % 2 ? 0.9 : 0.91)), 100, 240, 40, 24);
  assert.ok(Math.max(...tiny) < 0.25, "a near-flat stretch is not blown up into full-height bars");
});

test("the glow takes the album art's strongest colour, and grey art gives none", () => {
  assert.equal(tv.artGlow([200, 100, 50, 255, 200, 100, 50, 255]), "255 127 64");
  assert.equal(tv.artGlow([120, 120, 120, 255, 30, 30, 30, 255]), "");
});

test("Settings offers Lyrics and Visualizer, both off until chosen, and the Lyrics menu says what LRCLIB is sent", () => {
  const labels = browse.settingsMenu(0, 0, {}, { on: false, visualizer: "off" }).actions.map((action) => action.label);
  assert.ok(labels.includes("Lyrics: Off") && labels.includes("Visualizer: Off"));
  assert.ok(browse.settingsMenu(0, 0, {}, { on: true, visualizer: "both" }).actions.some((action) => action.label === "Visualizer: Glow + Bars"));
  const menu = browse.lyricsMenu(true);
  assert.deepEqual(menu.actions.map((action) => action.label), ["On (Current)", "Off"]);
  assert.match(menu.note, /LRCLIB.*artist, title, album and length/);
  assert.deepEqual(browse.visualizerMenu("glow").actions.map((action) => action.label), ["Off", "Bars", "Glow (Current)", "Glow + Bars"]);
  assert.match(read("public", "tv.js"), /store\.get\("lyrics\.on", "0"\)/);
  assert.match(read("public", "tv.js"), /store\.get\("visualizer", "off"\)/);
});

test("the TV asks for lyrics for Roon and Lyrion alike, and lyrics replace only the song details, keeping the chain and Up Next", () => {
  const script = read("public", "tv.js");
  assert.equal(script.match(/lyricsChanged\(\);\n/g).length >= 3, true);
  assert.match(read("public", "tvBrowse.js"), /app\.setLyrics\(call\.on\)/);
  assert.match(read("public", "tvBrowse.js"), /app\.setVisualizer\(call\.choice\)/);
  const rule = read("public", "tv.css").match(/body\.tvLyricsOn \.tvInfo > :is\(([^)]*)\)/)[1];
  assert.doesNotMatch(rule, /tvChain|tvUpNext|tvMessage/);
  for (const id of ["tvLyrics", "tvLyricsLines", "tvLyricsHead", "tvLyricsNote", "tvViz"]) assert.match(read("public", "tv.html"), new RegExp(`id="${id}"`));
  assert.match(read("src", "server.js"), /url\.pathname === "\/api\/lyrics" && req\.method === "GET"/);
});
