"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createRoonLibraryApi } = require("../src/roonLibraryApi");

function harness({ deepRoon = {}, roon = {}, body = {}, fetchImpl, clock } = {}) {
  const calls = [];
  const replies = [];
  const client = {
    enabled: true,
    async call(name, args) {
      calls.push({ name, args });
      if (deepRoon[name]) return deepRoon[name](args);
      throw new Error(`unexpected ${name}`);
    }
  };
  const api = createRoonLibraryApi({ deepRoon: client, roon, readJson: async () => body,
    sendJson: (res, status, payload) => replies.push({ status, payload }), fetchImpl, clock });
  const get = (path) => api.handle({ method: "GET" }, {}, new URL(`http://rh.test${path}`));
  const post = (path) => api.handle({ method: "POST" }, {}, new URL(`http://rh.test${path}`));
  return { api, calls, replies, get, post };
}

const row = { key: "1287727", title: "Silk Degrees", artist: "Boz Scaggs", format: "FLAC 44/16", year: 1976,
  image: "uhuoaaaa", image_url: "http://192.168.60.10:9330/image/uhuoaaaa.jpg" };

test("only the known Focus filters reach Deep Roon, typed, and a decade becomes a year range", async () => {
  const h = harness({ deepRoon: { roon_library: () => ({ total: 1, rows: [row] }) } });
  await h.get("/api/roon-library/albums?storage=Hi-Res&genre=Jazz&decade=1970&min_stars=4.5&hires=true&identified=false&not_played_within_days=90&sort=added&offset=50&evil=1&confirm=true");
  assert.deepEqual(h.calls[0], { name: "roon_library", args: {
    genre: "Jazz", storage: "Hi-Res", year_from: 1970, year_to: 1979, min_stars: 4.5, hires: true, identified: false,
    not_played_within_days: 90, sort: "added", offset: 50, limit: 60 } });
});

test("album covers are served through Rabbit Hole, never as a link to the Roon Core", async () => {
  const h = harness({ deepRoon: { roon_library: () => ({ total: 1, rows: [row] }) } });
  await h.get("/api/roon-library/albums");
  const album = h.replies[0].payload.albums[0];
  assert.equal(album.image, "/api/roon-library/image/uhuoaaaa");
  assert.equal(JSON.stringify(h.replies[0].payload).includes("192.168.60.10"), false);
});

test("the cover proxy only fetches image ids from the Core it learned and refuses anything else", async () => {
  const fetched = [];
  const h = harness({ deepRoon: { roon_library: () => ({ total: 1, rows: [row] }) },
    fetchImpl: async (url) => { fetched.push(String(url)); return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 2])); } });
  const res = { writeHead(status, headers) { this.status = status; this.headers = headers; }, end(body) { this.body = body; } };
  await h.api.handle({ method: "GET" }, res, new URL("http://rh.test/api/roon-library/image/uhuoaaaa"));
  assert.equal(h.replies.at(-1).status, 404);
  await h.get("/api/roon-library/albums");
  await h.api.handle({ method: "GET" }, res, new URL("http://rh.test/api/roon-library/image/uhuoaaaa"));
  assert.equal(res.status, 200);
  assert.deepEqual(fetched, ["http://192.168.60.10:9330/image/uhuoaaaa.jpg"]);
  await h.api.handle({ method: "GET" }, res, new URL("http://rh.test/api/roon-library/image/..%2F..%2Fapi"));
  assert.equal(h.replies.at(-1).status, 404);
  assert.equal(fetched.length, 1);
});

test("play takes the album's title and artists from Roon itself, not from what the browser sent", async () => {
  const played = [];
  const h = harness({
    body: { key: "1287727", zoneId: "zone-1", action: "queue", title: "Something Else", artists: ["Someone"] },
    deepRoon: { roon_album: ({ key }) => ({ album: { ...row, key }, artists: [{ key: "9", name: "Boz Scaggs" }, { key: "10", name: "Various Artists" }] }) },
    roon: { playLibraryAlbum: async ({ exact, ...album }, zoneId, action) => { played.push({ album, zoneId, action, exact: typeof exact }); return { success: true, action: "Queue" }; } }
  });
  await h.post("/api/roon-library/play");
  assert.deepEqual(played, [{ album: { title: "Silk Degrees", artists: ["Boz Scaggs", "Various Artists"] }, zoneId: "zone-1", action: "queue", exact: "function" }]);
  assert.deepEqual(h.calls, [{ name: "roon_album", args: { key: "1287727" } }]);
  assert.equal(h.replies[0].status, 200);
});

test("a refused or failed play is a 409 with Roon's reason, and an unknown action never reaches Roon", async () => {
  const h = harness({
    body: { key: "1", zoneId: "zone-1", action: "play" },
    deepRoon: { roon_album: () => ({ album: row, artists: [] }) },
    roon: { playLibraryAlbum: async () => ({ success: false, reason: "2 albums in your Roon library are called \"Silk Degrees\"" }) }
  });
  await h.post("/api/roon-library/play");
  assert.equal(h.replies[0].status, 409);
  assert.match(h.replies[0].payload.error, /2 albums/);
  const bad = harness({ body: { key: "1", zoneId: "zone-1", action: "delete" }, roon: { playLibraryAlbum: async () => assert.fail("must not play") } });
  await bad.post("/api/roon-library/play");
  assert.equal(bad.replies[0].status, 400);
  assert.deepEqual(bad.calls, []);
});

test("the route gives Roon a way to play the exact album key, which Deep Roon plays on the named zone and reports when Roon did not start it", async () => {
  let exact;
  const h = harness({
    body: { key: "928559", zoneId: "zone-1", action: "play" },
    deepRoon: { roon_album: () => ({ album: row, artists: [] }), roon_play: ({ mode }) => ({ started: mode !== "now" || h.started }) },
    roon: { playLibraryAlbum: async (album) => { exact = album.exact; return album.exact("play", "Marantz AV10"); } }
  });
  h.started = true;
  await h.post("/api/roon-library/play");
  assert.deepEqual(h.calls[1], { name: "roon_play", args: { key: "928559", zone: "Marantz AV10", mode: "now" } });
  assert.deepEqual(h.replies[0], { status: 200, payload: { success: true, action: "play", match: { title: "Silk Degrees", subtitle: "Boz Scaggs" } } });
  for (const [action, mode] of [["next", "next"], ["queue", "queue"]]) {
    await exact(action, "Den");
    assert.deepEqual(h.calls.at(-1).args, { key: "928559", zone: "Den", mode });
  }
  h.started = false;
  assert.deepEqual(await exact("play", "Den"), { success: false, reason: "Roon did not start Silk Degrees on Den." });
});

test("when Deep Roon is not set up the tab says so with a 503 instead of an empty library", async () => {
  const api = createRoonLibraryApi({ deepRoon: { enabled: false, call: async () => assert.fail("no call") }, roon: {}, readJson: async () => ({}),
    sendJson: (res, status, payload) => { res.status = status; res.payload = payload; } });
  const res = {};
  await api.handle({ method: "GET" }, res, new URL("http://rh.test/api/roon-library/albums"));
  assert.equal(res.status, 503);
  assert.match(res.payload.error, /DEEP_ROON_URL/);
});

test("a cover the Core sends without a Content-Type is served when its bytes are a JPEG or PNG, and anything else is refused", async () => {
  const bodies = { aaaa: [0xff, 0xd8, 0xff, 0xe0, 1], bbbb: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], cccc: [0x3c, 0x68, 0x74, 0x6d, 0x6c] };
  const h = harness({ deepRoon: { roon_library: () => ({ total: 1, rows: [row] }) },
    fetchImpl: async (url) => new Response(new Uint8Array(bodies[String(url).match(/image\/(\w+)\.jpg/)[1]])) });
  await h.get("/api/roon-library/albums");
  const served = {};
  for (const id of Object.keys(bodies)) {
    const res = { writeHead(status, headers) { served[id] = [status, headers["Content-Type"]]; }, end() {} };
    await h.api.handle({ method: "GET" }, res, new URL(`http://rh.test/api/roon-library/image/${id}`));
  }
  assert.deepEqual(served, { aaaa: [200, "image/jpeg"], bbbb: [200, "image/png"] });
  assert.equal(h.replies.at(-1).status, 404);
});

test("the Focus answer carries every Roon storage location by name with its album count, for the Library drop-down", async () => {
  const storage = [{ name: "Lossless", albums: 2224 }, { name: "Hi-Res", albums: 179 }, { name: "TIDAL Library", albums: 82 }];
  const h = harness({ deepRoon: { roon_focus: () => ({ total_albums: 3279, genres: [], decades: [], stars: [], storage }) } });
  await h.get("/api/roon-library/focus");
  assert.deepEqual(h.replies[0].payload.libraries, storage);
});

const img = (id) => `http://192.168.60.10:9330/image/${id}.jpg`;

test("Recently Played lists each library album once, newest first, and leaves out albums that are only streamed", async () => {
  const h = harness({ clock: () => Date.parse("2026-11-23T12:00:00"), deepRoon: {
    roon_history: () => ({ total: 5, plays: [
      { at: "2026-11-22 15:07", title: "Nitro Dub", artist: "Stargarden", album: "Ambient Excursions", album_key: "857135", image_url: img("sjygaaaa") },
      { at: "2026-11-22 15:00", title: "Chenrezig", artist: "Stargarden", album: "Ambient Excursions", album_key: "857135", image_url: img("sjygaaaa") },
      { at: "2026-11-22 14:00", title: "Silent Folk - Crussen Remix", artist: "Groupa", album: "Silent Folk - Crussen Remix", album_key: "9695654", image_url: img("leqmaaaa") },
      { at: "2026-11-22 13:00", title: "A Stream", artist: "Someone", album: "No Key At All" },
      { at: "2026-11-21 22:02", title: "Blackest Eyes", artist: "Porcupine Tree", album: "In Absentia", album_key: "5550001", image_url: img("tidalaaa") }
    ] }),
    roon_library: () => ({ total: 2, rows: [
      { key: "857135", title: "Ambient Excursions", artist: "Stargarden", format: "FLAC 44/16", image_url: img("sjygaaaa") },
      { key: "106799", title: "In Absentia", artist: "Porcupine Tree", format: "FLAC 44/24", year: 2002, image_url: img("jeibaaaa") }
    ] })
  } });
  await h.get("/api/roon-library/view/recent");
  assert.deepEqual(h.calls, [
    { name: "roon_history", args: { limit: 500 } },
    { name: "roon_library", args: { played_within_days: 3, limit: 100 } }
  ]);
  const { sections } = h.replies[0].payload;
  assert.equal(sections.length, 1);
  assert.deepEqual(sections[0].albums.map((a) => [a.key, a.title, a.artist, a.format, a.lastPlayed, a.image]), [
    ["857135", "Ambient Excursions", "Stargarden", "FLAC 44/16", "2026-11-22 15:07", "/api/roon-library/image/sjygaaaa"],
    ["106799", "In Absentia", "Porcupine Tree", "FLAC 44/24", "2026-11-21 22:02", "/api/roon-library/image/jeibaaaa"]
  ]);
});

test("Recently Played pages through every library album played in the window before deciding what is a stream", async () => {
  const pages = [];
  const rows = Array.from({ length: 150 }, (_, i) => ({ key: String(1000 + i), title: `Album ${i}`, artist: "A" }));
  const h = harness({ clock: () => Date.parse("2026-11-23T12:00:00"), deepRoon: {
    roon_history: () => ({ plays: [{ at: "2026-11-23 10:00", album: "Album 140", artist: "A", album_key: "1140" }] }),
    roon_library: (args) => { pages.push(args.offset || 0); return { total: 150, rows: rows.slice(args.offset || 0, (args.offset || 0) + 100) }; }
  } });
  await h.get("/api/roon-library/view/recent");
  assert.deepEqual(pages, [0, 100]);
  assert.deepEqual(h.replies[0].payload.sections[0].albums.map((a) => a.key), ["1140"]);
});

test("Most Played keeps Roon's play counts and finds each album in the library by its exact title and artist", async () => {
  const h = harness({ deepRoon: {
    roon_top: () => ({ from: "2024-12-27 09:21", rows: [
      { plays: 83, album: "In Absentia", artist: "Porcupine Tree", last_played: "2026-11-21 22:02" },
      { plays: 70, album: "Gone Album", artist: "Nobody", last_played: "2026-07-16 16:33" }
    ] }),
    roon_library: (args) => ({ rows: args.text === "In Absentia"
      ? [{ key: "999", title: "In Absentia (Deluxe)", artist: "Porcupine Tree" }, { key: "106799", title: "in absentia", artist: "Porcupine Tree", image_url: img("jeibaaaa") }]
      : [] })
  } });
  await h.get("/api/roon-library/view/top");
  assert.deepEqual(h.calls[0], { name: "roon_top", args: { what: "albums", limit: 30 } });
  assert.deepEqual(h.calls[1], { name: "roon_library", args: { text: "In Absentia", limit: 20 } });
  const [first, second] = h.replies[0].payload.sections[0].albums;
  assert.deepEqual([first.key, first.plays, first.inLibrary, first.image], ["106799", 83, true, "/api/roon-library/image/jeibaaaa"]);
  assert.deepEqual([second.key, second.title, second.plays, second.inLibrary], ["", "Gone Album", 70, false]);
  assert.equal(h.replies[0].payload.since, "2024-12-27 09:21");
});

test("Most Played is remembered for ten minutes so the library is not searched on every visit", async () => {
  let now = 0;
  const h = harness({ deepRoon: { roon_top: () => ({ rows: [{ plays: 3, album: "X", artist: "Y" }] }), roon_library: () => ({ rows: [] }) }, clock: () => now });
  await h.get("/api/roon-library/view/top");
  now = 9 * 60 * 1000;
  await h.get("/api/roon-library/view/top");
  assert.equal(h.calls.filter((c) => c.name === "roon_top").length, 1);
  now = 11 * 60 * 1000;
  await h.get("/api/roon-library/view/top");
  assert.equal(h.calls.filter((c) => c.name === "roon_top").length, 2);
});

test("Daily Picks come back as Roon's boxes, titled by why Roon picked them, with only library albums playable", async () => {
  const h = harness({ deepRoon: { roon_daily_picks: () => ({ day: "2026-11-22", boxes: [
    { reason: "new_release", rows: [{ key: "13215910", title: "Blue Planet III", artist: "Hans Zimmer", year: 2026, format: "FLAC 48kHz 24bit", image_url: img("xqyoaaaa") }],
      because_you_played: { key: "13215910", title: "Blue Planet III" } },
    { reason: "all_time", rows: [{ key: "72495", title: "Playing the Angel", artist: "Depeche Mode", in_library: true, image_url: img("ouroaaaa") }],
      because_you_played: { key: "1269039", title: "Hourglass", artist: "Dave Gahan" } },
    { reason: "recent", rows: [] }
  ] }) } });
  await h.get("/api/roon-library/view/picks");
  assert.deepEqual(h.calls, [{ name: "roon_daily_picks", args: { limit: 12 } }]);
  const { day, sections } = h.replies[0].payload;
  assert.equal(day, "2026-11-22");
  assert.deepEqual(sections.map((s) => s.title), ["New Releases", "Because You Played Hourglass"]);
  assert.deepEqual(sections.map((s) => s.albums.map((a) => [a.key, a.inLibrary])), [[["13215910", false]], [["72495", true]]]);
});

test("an unknown library view is refused without calling Deep Roon", async () => {
  const h = harness();
  await h.get("/api/roon-library/view/roon_control");
  assert.equal(h.replies[0].status, 404);
  assert.equal(h.calls.length, 0);
});

const streamRow = (key, title, source, extra = {}) => ({ key, title, artist: "The Paper Lanterns", source, year: 2021,
  image: "zzkeaaaa", image_url: "http://roon-core.test:9330/image/zzkeaaaa.jpg", ...extra });

test("search returns only streaming albums that are not in the library, grouped by service with at most 24 each, covers through Rabbit Hole", async () => {
  const rows = [
    streamRow("11", "Low Tide Signals", "library", { in_library: true }),
    streamRow("12", "Low Tide Signals (Deluxe)", "TIDAL", { in_library: true }),
    streamRow("13", "Harbour Lights", "TIDAL"),
    streamRow("", "No Key", "TIDAL"),
    streamRow("14", "Paper Boats", "Qobuz"),
    ...Array.from({ length: 30 }, (_, i) => streamRow(String(100 + i), `Single ${i}`, "TIDAL"))
  ];
  const h = harness({ deepRoon: { roon_library: () => ({ total: 1, rows: [row] }), roon_search: () => ({ rows }) } });
  await h.get("/api/roon-library/search?text=%20lanterns%20");
  assert.deepEqual(h.calls, [
    { name: "roon_library", args: { text: "lanterns", sort: "artist", limit: 60 } },
    { name: "roon_search", args: { query: "lanterns", kind: "album", limit: 100 } }
  ]);
  const { query, searched, total, albums, sections } = h.replies[0].payload;
  assert.deepEqual([query, searched, total, albums.map((a) => a.title)], ["lanterns", "lanterns", 1, ["Silk Degrees"]]);
  assert.deepEqual(sections.map((s) => [s.title, s.albums.length]), [["From TIDAL", 24], ["From Qobuz", 1]]);
  assert.deepEqual(sections[0].albums[0], { key: "13", title: "Harbour Lights", artist: "The Paper Lanterns", year: 2021, format: "", stars: null,
    image: "/api/roon-library/image/zzkeaaaa", stream: true });
  assert.equal(JSON.stringify(sections).includes("roon-core.test"), false);
});

test("a misheard artist name with no library match is corrected to the close artist Roon knows in the library, and both rows use that name", async () => {
  const h = harness({ deepRoon: {
    roon_library: (args) => (args.artist === "The Paper Lanterns" ? { total: 1, rows: [row] } : { total: 0, rows: [] }),
    roon_search: (args) => (args.kind === "artist"
      ? { rows: [{ kind: "artist", key: "7", name: "The Paper Lantern Choir", albums_in_library: 3 }, { kind: "artist", key: "8", name: "The Paper Lanterns", albums_in_library: 4 }] }
      : { rows: [streamRow("13", "Harbour Lights", "TIDAL")] })
  } });
  await h.get("/api/roon-library/search?text=artist%20the%20paper%20lantrens");
  assert.deepEqual(h.calls, [
    { name: "roon_library", args: { text: "the paper lantrens", sort: "artist", limit: 60 } },
    { name: "roon_search", args: { query: "the paper lantrens", kind: "artist", limit: 5 } },
    { name: "roon_library", args: { artist: "The Paper Lanterns", sort: "artist", limit: 60 } },
    { name: "roon_search", args: { query: "The Paper Lanterns", kind: "album", limit: 100 } }
  ]);
  const { query, searched, albums, sections } = h.replies[0].payload;
  assert.deepEqual([query, searched, albums.length, sections[0].albums[0].title], ["the paper lantrens", "The Paper Lanterns", 1, "Harbour Lights"]);
});

test("a search word with no library match keeps the words as typed when Roon's closest artist is not close or not in the library", async () => {
  for (const artists of [[{ name: "Harbour Master", albums_in_library: 9 }], [{ name: "Harbor Lights", albums_in_library: 0 }]]) {
    const h = harness({ deepRoon: { roon_library: () => ({ total: 0, rows: [] }), roon_search: (args) => (args.kind === "artist" ? { rows: artists } : { rows: [] }) } });
    await h.get("/api/roon-library/search?text=harbour%20lights");
    assert.equal(h.calls.filter((c) => c.name === "roon_library").length, 1);
    assert.equal(h.replies[0].payload.searched, "harbour lights");
  }
});

test("when the streaming search fails the library albums still come back and sections is null, not an empty list", async () => {
  const h = harness({ deepRoon: { roon_library: () => ({ total: 1, rows: [row] }), roon_search: () => { throw new Error("TIDAL down"); } } });
  await h.get("/api/roon-library/search?text=silk");
  assert.equal(h.replies[0].status, 200);
  assert.equal(h.replies[0].payload.sections, null);
  assert.equal(h.replies[0].payload.albums.length, 1);
});

test("the streaming row keeps only albums whose artist or title has every searched word as a whole word, the artist's own albums first", async () => {
  const rows = [
    streamRow("31", "Rookery Nights", "TIDAL", { artist: "Various Artists" }),
    streamRow("32", "Pro Rooks", "TIDAL", { artist: "The Pawns" }),
    streamRow("33", "Lullabies of Rook", "TIDAL", { artist: "Twinkle Band" }),
    streamRow("34", "Opening", "TIDAL", { artist: "Rook" }),
    streamRow("35", "Rooks and Kings", "TIDAL", { artist: "Rook-Kings" }),
    streamRow("36", "Opening\u00b2", "TIDAL", { artist: "Rook" })
  ];
  const h = harness({ deepRoon: { roon_library: () => ({ total: 1, rows: [row] }), roon_search: () => ({ rows }) } });
  await h.get("/api/roon-library/search?text=rook");
  assert.deepEqual(h.replies[0].payload.sections, [{ title: "From TIDAL", albums: ["34", "36", "33"].map((key) => rows.find((r) => r.key === key)).map((r) => ({
    key: r.key, title: r.title, artist: r.artist, year: 2021, format: "", stars: null, image: "/api/roon-library/image/zzkeaaaa", stream: true })) }]);
  const two = harness({ deepRoon: { roon_library: () => ({ total: 0, rows: [] }), roon_search: (args) => (args.kind === "artist" ? { rows: [] } : { rows: [
    streamRow("41", "A Tribute to Low Tide", "TIDAL", { artist: "Harbour Choir" }), streamRow("42", "Low Light", "TIDAL", { artist: "Tide Pool" }) ] }) } });
  await two.get("/api/roon-library/search?text=low%20tide");
  assert.deepEqual(two.replies[0].payload.sections[0].albums.map((a) => a.key), ["41", "42"]);
});

test("search with no words is refused without calling Deep Roon", async () => {
  const h = harness();
  await h.get("/api/roon-library/search?text=%20%20");
  assert.equal(h.replies[0].status, 400);
  assert.equal(h.calls.length, 0);
});

test("a streaming album plays by its exact key on the zone's name without walking the library, and Start Radio on it is refused", async () => {
  const stream = { ...row, key: "2400001", source: "TIDAL" };
  const h = harness({
    body: { key: "2400001", zoneId: "zone-1", action: "next" },
    deepRoon: { roon_album: () => ({ album: stream, artists: [] }), roon_play: () => ({ started: true }) },
    roon: { getZone: (id) => ({ zone_id: id, display_name: "Den" }), playLibraryAlbum: async () => assert.fail("a stream is not in the library") }
  });
  await h.post("/api/roon-library/play");
  assert.deepEqual(h.calls[1], { name: "roon_play", args: { key: "2400001", zone: "Den", mode: "next" } });
  assert.deepEqual(h.replies[0], { status: 200, payload: { success: true, action: "next", match: { title: "Silk Degrees", subtitle: "Boz Scaggs" } } });
  const radio = harness({
    body: { key: "2400001", zoneId: "zone-1", action: "radio" },
    deepRoon: { roon_album: () => ({ album: stream, artists: [] }), roon_play: () => assert.fail("radio must not play") },
    roon: { getZone: () => ({ display_name: "Den" }), playLibraryAlbum: async () => assert.fail("radio must not walk the library") }
  });
  await radio.post("/api/roon-library/play");
  assert.equal(radio.replies[0].status, 409);
  assert.match(radio.replies[0].payload.error, /^Start Radio works on library albums; Silk Degrees is on TIDAL\.$/);
  const lost = harness({
    body: { key: "2400001", zoneId: "gone", action: "play" },
    deepRoon: { roon_album: () => ({ album: stream, artists: [] }), roon_play: () => assert.fail("no zone, no play") },
    roon: { getZone: () => { throw new Error("Unknown zone"); } }
  });
  await lost.post("/api/roon-library/play");
  assert.deepEqual(lost.replies[0], { status: 400, payload: { error: "Pick a Roon zone first." } });
});
