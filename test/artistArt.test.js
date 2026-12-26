"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createArtistArt, artistKey, leadArtist } = require("../src/artistArt");
const tv = require("../public/tvModel");
const browse = require("../public/tvBrowseModel");
const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const CDN = "https://r2.theaudiodb.com/images";
const row = (name, extra = {}) => ({ strArtist: name, strArtistLogo: `${CDN}/logo.png`, strArtistFanart: `${CDN}/one.jpg`, strArtistFanart2: `${CDN}/two.jpg`, ...extra });

function service(t, { answers = {}, apiKey = "123", dir, status = 200 } = {}) {
  const at = { now: 1e9, status }, asked = [], waits = [], fetched = [];
  dir ||= fs.mkdtempSync(path.join(os.tmpdir(), "artist-art-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const sent = [];
  const art = createArtistArt({ apiKey, dir, now: () => at.now, wait: async (ms) => { waits.push(ms); at.now += ms; },
    sendJson: (res, code, body) => sent.push({ code, body }),
    fetchJson: async (url) => { const name = new URL(url).searchParams.get("s"); asked.push(name); return { response: { ok: at.status === 200, status: at.status }, body: name in answers ? answers[name] : { artists: null } }; },
    fetchImpl: async (url, options) => { fetched.push({ url, options }); return new Response(at.image || JPEG); } });
  return { art, at, asked, waits, fetched, sent, dir };
}

test("without a key artist art is off and no artist name leaves the server", async (t) => {
  const { art, asked } = service(t, { apiKey: "" });
  assert.deepEqual(await art.lookup("Mira Vale"), { enabled: false });
  assert.equal(asked.length, 0);
});

test("an artist's photos and logo are served through Rabbit Hole, never as outside links", async (t) => {
  const { art } = service(t, { answers: { "Mira Vale": { artists: [row("Mira Vale")] } } });
  const found = await art.lookup("Mira Vale");
  assert.equal(found.photos.length, 2);
  for (const url of [found.logo, ...found.photos]) assert.match(url, /^\/api\/artist-art\/image\/[0-9a-f]{24}$/);
});

test("only an artist with exactly the same name counts, whatever the case, accents and punctuation", async (t) => {
  assert.equal(artistKey("Béla & The Würms!"), artistKey("bela and the wurms"));
  const { art } = service(t, { answers: { "Mira": { artists: [row("Mira Vale")] }, "BÉLA": { artists: [row("Bela")] }, "Twin": { artists: [row("Twin"), row("TWIN")] } } });
  assert.equal((await art.lookup("Mira")).photos.length, 0);
  assert.equal((await art.lookup("BÉLA")).photos.length, 2);
  assert.equal((await art.lookup("Twin")).photos.length, 0, "two artists share the name, so neither is used");
});

test("a collaboration gets the first artist's photos but keeps its own name instead of the logo", async (t) => {
  assert.equal(leadArtist("Mira Vale / June Harbor"), "Mira Vale");
  assert.equal(leadArtist("Mira Vale feat. June Harbor"), "Mira Vale");
  assert.equal(leadArtist("AC/DC"), "AC/DC");
  assert.equal(leadArtist("Earth, Wind & Fire"), "Earth, Wind & Fire");
  const { art } = service(t, { answers: { "Mira Vale": { artists: [row("Mira Vale")] } } });
  const found = await art.lookup("Mira Vale / June Harbor");
  assert.equal(found.photos.length, 2);
  assert.equal(found.logo, "");
});

test("each artist is asked for once, also after a restart, and an artist without art is remembered too", async (t) => {
  const answers = { "Mira Vale": { artists: [row("Mira Vale")] } };
  const first = service(t, { answers });
  await Promise.all([first.art.lookup("Mira Vale"), first.art.lookup("mira vale")]);
  await first.art.lookup("Nobody");
  await first.art.lookup("Nobody");
  assert.deepEqual(first.asked, ["Mira Vale", "Nobody"]);
  const second = service(t, { answers, dir: first.dir });
  const again = await second.art.lookup("Mira Vale");
  await second.art.lookup("Nobody");
  assert.equal(second.asked.length, 0);
  assert.ok(await second.art.image(again.photos[0].split("/").pop()));
});

test("a failed request is an error, is not remembered as no art, and is tried again after a minute", async (t) => {
  const { art, at, asked } = service(t, { answers: { "Mira Vale": { artists: [row("Mira Vale")] } }, status: 429 });
  await assert.rejects(art.lookup("Mira Vale"));
  await assert.rejects(art.lookup("Mira Vale"));
  assert.equal(asked.length, 1);
  at.status = 200;
  at.now += 60000;
  assert.equal((await art.lookup("Mira Vale")).photos.length, 2);
});

test("an answer that is not an artist list is an error, not an artist without art", async (t) => {
  const { art } = service(t, { answers: { "Mira Vale": "Too many requests", "June Harbor": {} } });
  await assert.rejects(art.lookup("Mira Vale"));
  await assert.rejects(art.lookup("June Harbor"));
});

test("requests are spaced to stay under the free key's 30 a minute", async (t) => {
  const { art, waits } = service(t);
  await Promise.all([art.lookup("One"), art.lookup("Two"), art.lookup("Three")]);
  assert.deepEqual(waits, [2100, 2100]);
});

test("placeholder names are never looked up", async (t) => {
  const { art, asked } = service(t);
  for (const name of ["", "Various Artists", "Unknown Artist", "???", "x".repeat(200)]) assert.equal((await art.lookup(name)).photos.length, 0);
  assert.equal(asked.length, 0);
});

test("only images found for an artist on TheAudioDB's own hosts are fetched, once, without following redirects", async (t) => {
  const { art, fetched } = service(t, { answers: { "Mira Vale": { artists: [row("Mira Vale", { strArtistLogo: "https://theaudiodb.com.example.test/x.png", strArtistFanart2: "http://127.0.0.1/secret" })] } } });
  const found = await art.lookup("Mira Vale");
  assert.equal(found.logo, "");
  assert.equal(found.photos.length, 1);
  const id = found.photos[0].split("/").pop();
  assert.deepEqual(await art.image(id), JPEG);
  assert.deepEqual(await art.image(id), JPEG);
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0].url, `${CDN}/one.jpg`);
  assert.equal(fetched[0].options.redirect, "error");
  for (const bad of ["0".repeat(24), "../artists.json", "artists.json"]) assert.equal(await art.image(bad), null);
});

test("a download that is not a JPEG or PNG is not served or kept", async (t) => {
  const { art, at, sent, dir } = service(t, { answers: { "Mira Vale": { artists: [row("Mira Vale")] } } });
  at.image = "<svg onload=alert(1)>";
  const found = await art.lookup("Mira Vale");
  await art.handle({}, new URL(`http://tv.test${found.photos[0]}`));
  assert.equal(sent[0].code, 404);
  assert.deepEqual(fs.readdirSync(dir), ["artists.json"]);
});

test("the chosen photo, No Photo, Wrong Artist and the switch decide what the TV shows", () => {
  const art = { logo: "/logo", photos: ["/a", "/b"] };
  assert.deepEqual(tv.artistArtView(art), { photo: "/a", logo: "/logo" });
  assert.equal(tv.artistArtView(art, { choice: "1" }).photo, "/b");
  assert.equal(tv.artistArtView(art, { choice: "7" }).photo, "/a");
  assert.deepEqual(tv.artistArtView(art, { choice: "none" }), { photo: "", logo: "/logo" });
  assert.deepEqual(tv.artistArtView(art, { choice: "hidden" }), { photo: "", logo: "" });
  assert.deepEqual(tv.artistArtView(art, { on: false }), { photo: "", logo: "" });
  assert.deepEqual(tv.artistArtView(null), { photo: "", logo: "" });
});

test("a logo is measured without its empty border, and a dark one is marked so it gets a light glow", () => {
  const sheet = (shade) => { const pixels = new Uint8ClampedArray(5 * 4 * 4); for (const [x, y] of [[1, 1], [3, 2]]) pixels.set([shade, shade, shade, 255], (y * 5 + x) * 4); return pixels; };
  assert.deepEqual(tv.logoBounds(sheet(0), 5, 4), { x: 1, y: 1, width: 3, height: 2, dark: true });
  assert.equal(tv.logoBounds(sheet(255), 5, 4).dark, false);
  assert.equal(tv.logoBounds(new Uint8ClampedArray(80), 5, 4), null);
});

test("Settings offers Artist Art only when the server has it, with each photo, No Photo and Wrong Artist", () => {
  assert.equal(browse.settingsMenu(0, 0, { enabled: false }).actions.some((action) => action.id === "artist-art"), false);
  assert.equal(browse.settingsMenu(0, 0, { enabled: true, on: true }).actions.find((action) => action.id === "artist-art").label, "Artist Art: On");
  const menu = browse.artistArtMenu({ on: true, artist: "Mira Vale", photos: 2, logo: true, choice: "1" });
  assert.deepEqual(menu.actions.map((action) => action.label), ["Photo 1", "Photo 2 (Current)", "No Photo", "Wrong Artist: Hide It All", "Rotate Photos: Off", "Turn Off for Every Artist"]);
  assert.equal(menu.focus, 1);
  assert.deepEqual(menu.actions[3].call, { kind: "artist-art", choice: "hidden" });
  assert.deepEqual(browse.artistArtMenu({ on: false }).actions.map((action) => action.call), [{ kind: "artist-art", on: true }]);
  assert.deepEqual(browse.artistArtMenu({ on: true, artist: "Nobody" }).actions.map((action) => action.label), ["Rotate Photos: Off", "Turn Off for Every Artist"]);
});

test("the TV asks for art for Roon and Lyrion alike, and shows the photo only on Now Playing", () => {
  const script = read("public", "tv.js");
  assert.equal((script.match(/^ +trackChanged\(\);\n +artistChanged\(\);/gm) || []).length, 2);
  assert.match(script, /showPhoto\(state\.view === "now" \? wanted\.photo : ""\)/);
  assert.match(script, /if \(!artistArt\.enabled \|\| artist === artistArt\.artist\) return;/);
});

test("the key is read from THEAUDIODB_API_KEY, empty by default and documented", () => {
  assert.match(read("src", "config.js"), /apiKey: process\.env\.THEAUDIODB_API_KEY \|\| ""/);
  assert.match(read(".env.example"), /^THEAUDIODB_API_KEY=$/m);
  assert.match(read("README.md"), /THEAUDIODB_API_KEY/);
});

test("the artist photo shows its full width, so nobody at the edge of a band photo is cut off", () => {
  const rule = read("public", "tv.css").match(/^\.tvArtistPhoto \{[^}]*\}/m)[0];
  assert.match(rule, /background-size: 100% auto;/);
  assert.match(rule, /background-position: right top;/);
  assert.match(rule, /background-repeat: no-repeat;/);
});

test("rotating starts at the chosen photo, goes through every photo and comes around again", () => {
  const art = { logo: "/logo", photos: ["/a", "/b", "/c"] };
  assert.deepEqual([0, 1, 2, 3].map((turn) => tv.artistArtView(art, { choice: "1", turn }).photo), ["/b", "/c", "/a", "/b"]);
  assert.equal(tv.artistArtView(art, { choice: "none", turn: 1 }).photo, "");
  assert.deepEqual(tv.artistArtView(art, { choice: "hidden", turn: 1 }), { photo: "", logo: "" });
});

test("a photo that does not load is skipped, and when none load there is no photo", () => {
  const art = { logo: "", photos: ["/a", "/b", "/c"] };
  assert.deepEqual([0, 1, 2].map((turn) => tv.artistArtView(art, { turn, failed: new Set(["/b"]) }).photo), ["/a", "/c", "/a"]);
  assert.equal(tv.artistArtView(art, { turn: 1, failed: new Set(art.photos) }).photo, "");
});

test("each return to an artist starts on the photo after the last one shown, unless a photo was picked or rotation is off", () => {
  const visit = { every: 120000, choice: "", last: 0, photos: 4 };
  assert.deepEqual([undefined, 0, 1, 2, 3].map((last) => tv.photoStart({ ...visit, last })), [0, 1, 2, 3, 0]);
  assert.equal(tv.photoStart({ ...visit, last: 3, photos: 2 }), 0, "a shorter list than last time still lands on a photo");
  for (const change of [{ every: 0 }, { choice: "2" }, { choice: "none" }, { photos: 1 }, { photos: 0 }]) assert.equal(tv.photoStart({ ...visit, ...change }), 0, JSON.stringify(change));
});

test("a photo turns only when rotation is on, its time is up, there is another one, and Now Playing is in view without a menu", () => {
  const due = { every: 60000, turnedAt: 1000, now: 61000, photos: 2, choice: "", view: "now", menuOpen: false };
  assert.equal(tv.photoTurnDue(due), true);
  for (const change of [{ every: 0 }, { now: 60999 }, { photos: 1 }, { choice: "none" }, { choice: "hidden" }, { view: "browse" }, { menuOpen: true }]) assert.equal(tv.photoTurnDue({ ...due, ...change }), false, JSON.stringify(change));
});

test("Rotate Photos turns every 2 minutes until another time is chosen, names its time, and the menu marks the photo on screen", () => {
  const menu = browse.artistArtMenu({ on: true, artist: "Mira Vale", photos: 3, logo: true, choice: "", shown: 2, rotate: 30000 });
  assert.deepEqual(menu.actions.map((action) => action.label), ["Photo 1", "Photo 2", "Photo 3 (Current)", "No Photo", "Wrong Artist: Hide It All", "Rotate Photos: 30 Seconds", "Turn Off for Every Artist"]);
  assert.equal(menu.focus, 2);
  assert.deepEqual(menu.actions[5].call, { kind: "settings-artist-rotate" });
  const times = browse.rotateMenu(60000);
  assert.deepEqual(times.actions.map((action) => action.label), ["Off", "30 Seconds", "1 Minute (Current)", "2 Minutes", "5 Minutes"]);
  assert.deepEqual(times.actions[1].call, { kind: "artist-rotate", ms: 30000 });
  assert.equal(tv.ROTATE_AFTER_MS, 120000);
  assert.ok(browse.rotateMenu(tv.ROTATE_AFTER_MS).actions.some((action) => action.label === "2 Minutes (Current)"));
  assert.match(read("public", "tv.js"), /store\.get\("artistArt\.rotate", String\(model\.ROTATE_AFTER_MS\)\)/);
});
