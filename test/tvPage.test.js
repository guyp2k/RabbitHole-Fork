"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const tv = require("../public/tvModel.js");

const publicDir = path.join(__dirname, "..", "public");
const read = (name) => fs.readFileSync(path.join(publicDir, name), "utf8");

function zone(overrides = {}) {
  return {
    zone_id: "z1", display_name: "Living Room", state: "playing", is_seek_allowed: true,
    queue_items_remaining: 6, queue_time_remaining: 1880,
    outputs: [{ output_id: "o1", volume: { type: "db", min: -80, max: 0, step: 1, value: -18, is_muted: false } }],
    now_playing: {
      seek_position: 134, length: 338, image_key: "art1",
      three_line: { line1: "Harbor Lights at Dusk", line2: "The Paper Lanterns", line3: "Low Tide Signals" },
      two_line: { line1: "Harbor Lights at Dusk", line2: "The Paper Lanterns" }
    },
    queue: { items: [
      { title: "Harbor Lights at Dusk - The Paper Lanterns" },
      { title: "Salt in the Wiring - The Paper Lanterns" }
    ] },
    memoryTrack: { feedback: "like" },
    ...overrides
  };
}

test("a playing Roon zone becomes a card with its title, room, Roon art, stars, volume and waveform", () => {
  const card = tv.roonCard(zone());
  assert.equal(card.title, "Harbor Lights at Dusk");
  assert.equal(card.artist, "The Paper Lanterns");
  assert.equal(card.album, "Low Tide Signals");
  assert.equal(card.room, "Living Room");
  assert.equal(card.art, "/api/roon/image/art1?width=720&height=720");
  assert.equal(card.stars, 4);
  assert.deepEqual(card.volume, { outputId: "o1", value: -18, min: -80, max: 0, step: 1, type: "db", muted: false });
  assert.equal(card.waveform, "/api/roon/waveform?zone_id=z1");
  assert.equal(card.canSeek, true);
});

test("Up Next skips the playing track at the head of Roon's queue and adds the queued count and time left", () => {
  assert.equal(tv.roonCard(zone()).upNext, "Salt in the Wiring - The Paper Lanterns · 6 queued · 31:20 left");
});

test("a Roon radio track is live: no length, no seeking, no waveform, no Up Next, and the radio lookup names it", () => {
  const card = tv.roonCard(zone({ now_playing: {
    length: 0, seek_position: 40, image_key: "station",
    two_line: { line1: "SomaFM: Groove Salad", line2: "Bistro Boy - Falling free" },
    radio_lookup: { title: "Falling free", artist: "Bistro Boy" },
    radio_enrichment: { imageUrl: "https://img.example/falling.jpg" }
  } }));
  assert.equal(card.title, "Falling free");
  assert.equal(card.artist, "Bistro Boy");
  assert.equal(card.live, true);
  assert.equal(card.canSeek, false);
  assert.equal(card.waveform, "");
  assert.equal(card.upNext, "");
  assert.equal(card.art, "https://img.example/falling.jpg");
  assert.equal(tv.view(card).total, "Live");
});

test("catalogue artwork whose length is far from Roon's track is not used ahead of Roon's own art", () => {
  const far = tv.roonCard(zone({ now_playing: { ...zone().now_playing, image_key: "", metadata_enrichment: { imageUrl: "https://img.example/other.jpg", durationMs: 900000 } } }));
  assert.equal(far.art, "");
  const near = tv.roonCard(zone({ now_playing: { ...zone().now_playing, image_key: "", metadata_enrichment: { imageUrl: "https://img.example/same.jpg", durationMs: 340000 } } }));
  assert.equal(near.art, "https://img.example/same.jpg");
});

test("an album equal to the title or artist is not repeated, and an unrated track shows no stars", () => {
  const card = tv.roonCard(zone({ memoryTrack: null, now_playing: { ...zone().now_playing, three_line: { line1: "Same", line2: "Artist", line3: "Same" }, two_line: { line1: "Same", line2: "Artist" } } }));
  assert.equal(card.album, "");
  assert.equal(card.stars, 0);
});

test("a Lyrion player status becomes a card; only a numbered local library track gets a waveform", () => {
  const status = {
    playerId: "aa:bb", playerName: "Den", connected: true, state: "playing", position: 30, duration: 200, canSeek: true,
    nowPlaying: { id: "4512", source: "Local", title: "Paper Moons", artist: "June Harbor", album: "Paper Moons", artwork: "/api/lyrion/artwork?id=1", details: { format: "FLAC", sampleRate: 96000, bitDepth: 24, trackNumber: 3, year: 2021 } },
    queue: [{ index: 0, title: "Paper Moons" }, { index: 1, title: "Tin Roof", artist: "June Harbor" }], queueIndex: 0, queueCount: 5,
    volume: { type: "number", min: 0, max: 100, step: 1, value: 40, is_muted: false }
  };
  const card = tv.lyrionCard(status);
  assert.equal(card.id, "aa:bb");
  assert.equal(card.room, "Den");
  assert.equal(card.waveform, "/api/lyrion/waveform?trackId=4512");
  assert.equal(card.upNext, "Tin Roof - June Harbor · 4 queued");
  assert.equal(tv.view(card).volumeText, "40");
  assert.deepEqual(tv.formatChips(status.nowPlaying.details, status.nowPlaying.source), ["FLAC · 96 kHz / 24-bit", "Local", "Track 3", "2021"]);
  const stream = tv.lyrionCard({ ...status, duration: 0, canSeek: false, nowPlaying: { ...status.nowPlaying, id: "-9422", source: "Radio / stream" } });
  assert.equal(stream.waveform, "");
  assert.equal(stream.live, true);
  assert.equal(tv.view(stream).total, "Live");
});

test("a player with no id is no card, and no card reads as Nothing Playing", () => {
  assert.equal(tv.lyrionCard({}), null);
  assert.equal(tv.roonCard(null), null);
  const view = tv.view(null);
  assert.equal(view.title, "Nothing Playing");
  assert.equal(view.seekable, false);
});

test("while playing the position advances with the clock between updates and stops at the track's end", () => {
  const card = tv.roonCard(zone());
  assert.equal(tv.view(card, 10_000, 5_000).seekValue, 139);
  assert.equal(tv.view(card, 10_000, 5_000).elapsed, "2:19");
  assert.equal(tv.view(card, 1_000_000, 0).seekValue, 338);
  assert.equal(tv.view({ ...card, state: "paused" }, 10_000, 5_000).seekValue, 134);
});

test("a held seek position applies only to the track it was made on and only until it expires", () => {
  const card = tv.roonCard(zone());
  const hold = { key: card.trackKey, until: 5_000 };
  assert.equal(tv.seekHeld(hold, card, 4_000), true);
  assert.equal(tv.seekHeld(hold, card, 5_000), false);
  const other = tv.lyrionCard({ playerId: "p1", nowPlaying: { id: "1", title: "Other" } });
  assert.equal(tv.seekHeld(hold, other, 4_000), false);
  assert.equal(tv.seekHeld(hold, null, 4_000), false);
});

test("the remembered zone wins, then a playing zone, then any zone with a track", () => {
  const zones = [{ zone_id: "a", state: "stopped" }, { zone_id: "b", state: "paused", now_playing: {} }, { zone_id: "c", state: "playing", now_playing: {} }];
  assert.equal(tv.pickZone(zones, "a").zone_id, "a");
  assert.equal(tv.pickZone(zones, "gone").zone_id, "c");
  assert.equal(tv.pickZone(zones.slice(0, 2), "").zone_id, "b");
  assert.equal(tv.pickZone([], "a"), null);
});

test("the TV's remembered Lyrion player wins over the server's saved player, then a playing one", () => {
  const players = [{ id: "p1" }, { id: "p2", playing: true }, { id: "p3" }];
  assert.equal(tv.pickPlayer(players, "p3", "p1").id, "p3");
  assert.equal(tv.pickPlayer(players, "", "p1").id, "p1");
  assert.equal(tv.pickPlayer(players, "", "").id, "p2");
});

test("remote media keys map to transport actions by key name and by Android key code", () => {
  assert.equal(tv.keyAction({ key: "MediaPlayPause" }), "playpause");
  assert.equal(tv.keyAction({ key: "MediaTrackNext" }), "next");
  assert.equal(tv.keyAction({ key: "Unidentified", keyCode: 85 }), "playpause");
  assert.equal(tv.keyAction({ keyCode: 88 }), "previous");
  assert.equal(tv.keyAction({ keyCode: 90 }), "forward");
  assert.equal(tv.keyAction({ key: "ArrowLeft", keyCode: 37 }), null);
  assert.equal(tv.keyDirection({ key: "ArrowDown" }), "down");
  assert.equal(tv.keyDirection({ keyCode: 37 }), "left");
  assert.equal(tv.keyDirection({ key: "Enter" }), null);
});

test("D-pad focus moves to the nearest control in the pressed direction and stays put at an edge", () => {
  const box = (left, top, width = 100, height = 100) => ({ rect: { left, top, width, height } });
  const play = box(200, 900), prev = box(50, 900), next = box(350, 900), seek = box(600, 920, 800, 60), roon = box(300, 40, 120, 60), room = box(600, 40, 160, 60);
  const all = [play, prev, next, seek, roon, room];
  const from = (item) => ({ ...item.rect, self: item });
  assert.equal(tv.nextFocus(from(play), all, "left"), prev);
  assert.equal(tv.nextFocus(from(play), all, "right"), next);
  assert.equal(tv.nextFocus(from(next), all, "right"), seek);
  assert.equal(tv.nextFocus(from(play), all, "up"), roon);
  assert.equal(tv.nextFocus(from(seek), all, "up"), room);
  assert.equal(tv.nextFocus(from(prev), all, "left"), null);
  assert.equal(tv.nextFocus(from(roon), all, "up"), null);
  const nearOffset = box(300, 700), farInLine = box(200, 0);
  assert.equal(tv.nextFocus(from(play), [play, nearOffset, farInLine], "up"), nearOffset);
});

test("a smaller button in the same row is never the one above or below", () => {
  const box = (left, top, width, height) => ({ rect: { left, top, width, height } });
  const play = box(200, 900, 116, 116), stop = box(340, 911, 92, 92), header = box(300, 40, 120, 60);
  const from = { ...play.rect, self: play };
  assert.equal(tv.nextFocus(from, [play, stop, header], "up"), header);
  assert.equal(tv.nextFocus(from, [play, stop], "down"), null);
});

test("left and right prefer the same row, reach a nearby row when the row ends, and never jump across the screen", () => {
  const box = (left, top, width = 100, height = 60) => ({ rect: { left, top, width, height } });
  const rail = box(70, 640, 280, 60), tileHigh = box(400, 260, 210, 270), tileLow = box(400, 560, 210, 270);
  const header = box(300, 40, 120, 60), transport = box(70, 940, 100, 100);
  const from = (item) => ({ ...item.rect, self: item });
  assert.equal(tv.nextFocus(from(rail), [rail, tileHigh, tileLow], "right", { reach: 432 }), tileLow);
  assert.equal(tv.nextFocus(from(rail), [rail, tileHigh], "right", { reach: 432 }), tileHigh);
  assert.equal(tv.nextFocus(from(header), [header, transport], "left", { reach: 432 }), null);
  const sameRowFar = box(1500, 640);
  assert.equal(tv.nextFocus(from(rail), [rail, tileHigh, sameRowFar], "right", { reach: 432 }), sameRowFar);
});

test("Back is Escape, Backspace, the browser back key and Android's back key code", () => {
  for (const event of [{ key: "Escape" }, { key: "GoBack" }, { key: "BrowserBack" }, { key: "Backspace" }, { keyCode: 4 }, { keyCode: 27 }]) assert.equal(tv.isBack(event), true, JSON.stringify(event));
  assert.equal(tv.isBack({ key: "Enter", keyCode: 13 }), false);
});

test("/tv serves the TV page, which loads only its own scripts and never the main app", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "src", "server.js"), "utf8");
  assert.match(server, /pathname === "\/tv"\s*\?\s*"\/tv\.html"/);
  const html = read("tv.html");
  const scripts = [...html.matchAll(/<script src="\/([^"?]+)/g)].map((match) => match[1]);
  assert.deepEqual(scripts, ["hqplayerSummary.js", "waveformSeek.js", "hqplayerProfileModel.js", "formatBadge.js", "tvModel.js", "tvBrowseModel.js", "tv.js", "tvBrowse.js"]);
  for (const file of [...scripts, "tv.css", "waveformSeek.css"]) assert.ok(fs.existsSync(path.join(publicDir, file)), file);
});

test("the TV page sends the Lyrion player with every call and never changes the server's saved Lyrion player", () => {
  const script = read("tv.js");
  assert.doesNotMatch(script, /\/api\/lyrion\/player["`]/);
  for (const route of ["control", "seek", "volume"]) assert.match(script, new RegExp(`/api/lyrion/${route}", \\{ playerId: card\\.id`));
  assert.match(script, /\/api\/lyrion\/status\?playerId=/);
});

test("the waveform seek bar is shared with the TV page rather than copied", () => {
  assert.match(read("waveformSeek.js"), /window\.waveformSeek = \{ attach \};/);
  assert.match(read("tv.js"), /window\.waveformSeek\.attach\(\$\("tvSeek"\)\)/);
});

test("the Android TV app's Back key calls the page's own Back, which the page exposes", () => {
  const kotlin = fs.readFileSync(path.join(__dirname, "..", "android-tv", "app", "src", "main", "java", "io", "github", "guyp2k", "rabbitholetv", "RemoteKeys.kt"), "utf8");
  assert.match(kotlin, /window\.tvApp\.back\(\)/);
  assert.match(read("tv.js"), /window\.tvApp = \{[^}]*\bback: goBack\b/);
  for (const name of ["MediaPlayPause", "MediaTrackNext", "MediaTrackPrevious", "MediaStop", "MediaFastForward", "MediaRewind"]) {
    assert.match(kotlin, new RegExp(`"${name}"`));
    assert.notEqual(tv.keyAction({ key: name }), null, name);
  }
});

test("the TV header shows the Rabbit Hole logo from the themed asset path and opens the theme menu", () => {
  const html = read("tv.html");
  assert.match(html, /<button[^>]*class="tvBrand"[^>]*data-tv-focus[^>]*data-tv-theme-menu[^>]*>\s*<img[^>]*class="tvMark"[^>]*src="\/assets\/rabbit-hole-mark\.png"/);
  assert.match(fs.readFileSync(path.join(__dirname, "..", "public", "tvBrowse.js"), "utf8"), /dataset\.tvThemeMenu !== undefined/);
});

test("the weather chip shows only a real reading: day or night icon, rounded temperature, label and today's range", () => {
  const reading = { enabled: true, available: true, temperature: 71.6, unit: "F", condition: "partly-cloudy", label: "Partly Cloudy", isDay: false, high: 77, low: 58 };
  assert.deepEqual(tv.weatherChip(reading), { icon: "moon-cloud", temperature: "72°", label: "Partly Cloudy", range: "77° / 58°" });
  assert.equal(tv.weatherChip({ ...reading, isDay: true, condition: "clear" }).icon, "sun");
  assert.equal(tv.weatherChip({ ...reading, high: null }).range, "");
  assert.equal(tv.weatherChip({ ...reading, condition: "hail-of-frogs" }), null);
  assert.equal(tv.weatherChip({ ...reading, temperature: null }), null);
  assert.equal(tv.weatherChip({ enabled: true, available: false, error: "HTTP 503" }), null);
  assert.equal(tv.weatherChip({ enabled: false, available: false }), null);
});

test("every weather icon the chip can ask for has parts on the page, and /api/weather is served", () => {
  const page = read("tv.js");
  for (const condition of ["clear", "partly-cloudy", "cloudy", "fog", "drizzle", "rain", "snow", "thunder"]) {
    for (const isDay of [true, false]) {
      const { icon } = tv.weatherChip({ enabled: true, available: true, temperature: 1, condition, label: "x", isDay });
      assert.match(page, new RegExp(`(^|[\\s{])"?${icon}"?: \\[`), icon);
    }
  }
  assert.match(fs.readFileSync(path.join(__dirname, "..", "src", "server.js"), "utf8"), /url\.pathname === "\/api\/weather" && req\.method === "GET"/);
});

test("the header shows one room button instead of a row of room pills", () => {
  const html = read("tv.html");
  assert.match(html, /<button[^>]*id="tvRoom"[^>]*data-tv-focus/);
  assert.doesNotMatch(html, /id="tvRooms"/);
  assert.match(read("tv.js"), /element\.id === "tvRoom"\) return window\.tvBrowse\?\.openRooms\(element\)/);
});

test("the header Search button opens Browse on Search with the cursor on the first D-pad key, from either view", () => {
  assert.match(read("tv.html"), /<button[^>]*data-tv-focus[^>]*data-tv-search-open[^>]*aria-label="Search"/);
  assert.match(read("tv.js"), /if \(element\.dataset\.tvSearchOpen !== undefined\) \{ setView\("browse"\); return window\.tvBrowse\?\.openSearch\(\); \}/);
  const controller = read("tvBrowse.js");
  assert.match(controller, /function openSearch\(\) \{\s*browse\.section\[system\(\)\] = "search";[\s\S]*?void load\(\)\.then\(\(\) => app\.focus\(firstKey\(\) \|\| \$\("tvSearch"\)\)\);\n  \}/);
  assert.match(controller, /function firstKey\(\) \{\s*return \$\("tvBrowseTools"\)\.querySelector\("\[data-tv-key\]"\);/);
});

test("the search box never opens Google TV's keyboard prompt: it is a display, not a text field, and OK on it moves to the D-pad keyboard", () => {
  const html = read("tv.html");
  assert.match(html, /<div id="tvSearchForm" class="tvSearchForm" hidden><output id="tvSearch" data-tv-focus tabindex="0" aria-label="Search"><\/output><\/div>/);
  for (const field of html.match(/<(?:input|textarea|select)\b[^>]*>/g) || []) assert.match(field, /type="range"[^>]*tabindex="-1"/, `${field} can take focus and wake the TV keyboard`);
  assert.match(read("tv.css"), /\.tvSearchForm output:empty::before \{ content: "Search";/);
  const controller = read("tvBrowse.js");
  assert.match(controller, /if \(element\.dataset\.tvRail === "search"\) void loaded\.then\(\(\) => app\.focus\(firstKey\(\) \|\| \$\("tvSearch"\)\)\);/);
  assert.match(controller, /if \(element\.id === "tvSearch"\) \{ app\.focus\(firstKey\(\) \|\| element\); return true; \}/);
  assert.doesNotMatch(controller, /\.focus\(\);/);
  assert.doesNotMatch(read("tv.js"), /event\.target\?\.id === "tvSearch" && \(event\.key === "Enter"/);
});

test("ambient mode starts only on Now Playing after three idle minutes, never over a menu or while typing", () => {
  const base = { lastInput: 0, now: tv.AMBIENT_AFTER_MS, view: "now", menuOpen: false, editing: false };
  assert.equal(tv.AMBIENT_AFTER_MS, 180000);
  assert.equal(tv.ambientDue(base), true);
  assert.equal(tv.ambientDue({ ...base, now: tv.AMBIENT_AFTER_MS - 1 }), false);
  assert.equal(tv.ambientDue({ ...base, view: "browse" }), false);
  assert.equal(tv.ambientDue({ ...base, menuOpen: true }), false);
  assert.equal(tv.ambientDue({ ...base, editing: true }), false);
});

test("after two and a half minutes with no remote press, Browse or an open menu goes back to Now Playing, and Off never does", () => {
  const base = { lastInput: 0, now: tv.RETURN_AFTER_MS, view: "browse", menuOpen: false };
  assert.equal(tv.RETURN_AFTER_MS, 150000);
  assert.equal(tv.returnDue(base), true);
  assert.equal(tv.returnDue({ ...base, now: tv.RETURN_AFTER_MS - 1 }), false);
  assert.equal(tv.returnDue({ ...base, view: "now" }), false);
  assert.equal(tv.returnDue({ ...base, view: "now", menuOpen: true }), true);
  assert.equal(tv.returnDue(base, 0), false);
  assert.equal(tv.returnDue({ ...base, now: 60000 }, 60000), true);
});

test("the TV page checks the return timer before the idle screen, leaves Browse cleanly, and counts a voice command as a remote press", () => {
  const page = read("tv.js");
  assert.match(page, /if \(model\.returnDue\(\{ lastInput, now: Date\.now\(\), view: state\.view, menuOpen: !\$\("tvMenu"\)\.hidden \}, returnAfter\(\)\)\) \{\s*window\.tvBrowse\?\.leave\(\);\s*if \(state\.view === "now"\) focus\(defaultFocus\(\)\);\s*else setView\("now"\);\s*\}\s*ambient\(model\.ambientDue\(/);
  assert.match(page, /const saved = Number\(store\.get\("returnAfter", String\(model\.RETURN_AFTER_MS\)\)\);/);
  assert.match(page, /events\.addEventListener\("voice", \(event\) => \{ wake\(\); try \{/);
  const controller = read("tvBrowse.js");
  assert.match(controller, /function leave\(\) \{[\s\S]*?\$\("tvMenu"\)\.hidden = true;[\s\S]*?clearTimeout\(typing\);\s*browse\.stack = \[\];\s*browse\.query = "";\s*\$\("tvSearch"\)\.value = "";\s*browse\.loadedFor = "";/);
  assert.match(controller, /if \(call\.kind === "return"\) \{\s*closeMenu\(\);\s*app\.setReturnAfter\(call\.ms\);/);
  assert.match(controller, /openMenu\(model\.settingsMenu\(app\.idleAfter\(\), app\.returnAfter\(\), app\.artistArt\(\), app\.lyrics\(\)\), element\)/);
});

test("the track-change animation runs only when one track follows another, not on first load or an empty zone", () => {
  assert.equal(tv.trackSwap("a", "b"), true);
  assert.equal(tv.trackSwap("a", "a"), false);
  assert.equal(tv.trackSwap("", "b"), false);
  assert.equal(tv.trackSwap("a", ""), false);
});

test("in ambient mode a media key still acts, other keys and Back only wake the screen, and the weather copy carries no ids", () => {
  const page = read("tv.js");
  assert.match(page, /const woke = wake\(\);\s*const action = model\.keyAction\(event\);\s*if \(action\) \{[^}]*control\(action\); \}\s*if \(woke\) \{ event\.preventDefault\(\); return; \}/);
  assert.match(page, /function goBack\(\) \{\s*if \(wake\(\)\) return true;/);
  assert.match(page, /\[copy, \.\.\.copy\.querySelectorAll\("\[id\]"\)\]\.forEach\(\(part\) => part\.removeAttribute\("id"\)\)/);
  assert.equal((read("tv.html").match(/class="tvBackdropLayer"/g) || []).length, 2);
});

test("the track-change animation class is cleared after it plays so ambient mode can fade those lines", () => {
  assert.match(read("tv.js"), /swapAnimation\.timer = setTimeout\(\(\) => main\.classList\.remove\("tvSwap"\), 1600\);/);
});

test("the logo record spins at 33 1/3 rpm only while the track plays, and stays still under reduced motion", () => {
  const css = read("tv.css");
  assert.match(css, /\.tvMark \{[^}]*animation: wxSpin 1\.8s linear infinite paused;/);
  assert.match(css, /body\[data-playing="true"\] \.tvMark \{ animation-play-state: running; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\)[^\n]*\.tvWx i, \.tvMark,[^\n]*\{ animation: none; \}/);
  assert.match(read("tv.js"), /document\.body\.dataset\.playing = String\(view\.playing\);/);
});

test("a track with no waveform shows a plain bar and the server's reason, and a waveform clears the reason", () => {
  assert.equal(tv.waveNote({ peaks: null, reason: "Roon has not made a waveform for this track yet." }), "Roon has not made a waveform for this track yet.");
  assert.equal(tv.waveNote({ peaks: [0.2, 0.5], reason: "stale" }), "");
  assert.equal(tv.waveNote({ peaks: [] }), "");
  assert.equal(tv.waveNote(null), "");
  const css = read("tv.css");
  assert.match(css, /\.tvSeek \.waveformSeek:not\(\.hasPeaks\) \.waveformCanvas \{ display: none; \}/);
  assert.match(css, /\.tvSeek \.waveformSeek:not\(\.hasPeaks\) > input\[type="range"\] \{ opacity: 1;/);
  const page = read("tv.js");
  assert.match(page, /if \(waveKey !== waveFor\) return;[\s\S]*?wave\.setPeaks\(result\?\.peaks \|\| null\);\n        lyrics\.peaks = [^\n]*;\n        \$\("tvWaveNote"\)\.textContent = model\.waveNote\(result\);/);
  assert.match(read("tv.html"), /<span id="tvElapsed"><\/span><span id="tvWaveNote" class="tvWaveNote"><\/span><span id="tvTotal"><\/span>/);
});

test("a visible gear button next to Search opens Settings, and the logo still opens the theme menu directly", () => {
  const html = read("tv.html");
  assert.match(html, /data-tv-search-open aria-label="Search">[\s\S]*?<\/button>\s*<button type="button" class="tvIconButton" data-tv-focus data-tv-settings-menu aria-label="Settings">/);
  assert.match(html, /class="tvBrand" data-tv-focus data-tv-theme-menu/);
  assert.match(read("tvBrowse.js"), /if \(element\.dataset\.tvSettingsMenu !== undefined\) \{ openMenu\(model\.settingsMenu\(app\.idleAfter\(\), app\.returnAfter\(\), app\.artistArt\(\), app\.lyrics\(\)\), element\); return true; \}/);
});

test("the Settings button draws a toothed gear outline, not a ring of rays that reads as a star", () => {
  const button = read("tv.html").match(/data-tv-settings-menu aria-label="Settings">([\s\S]*?)<\/button>/)[1];
  const outline = button.match(/<svg class="tvGear"[^>]*><path d="(M[^"]+Z)"/)[1];
  assert.equal(outline.split(/[ML]/).filter(Boolean).length, 32);
  assert.doesNotMatch(button, /stroke-linecap="round"/);
  assert.match(button, /<circle cx="12" cy="12" r="3.4"/);
});

test("the weather condition is dropped whole rather than cut off when the header runs out of room", () => {
  const page = read("tv.js");
  assert.match(page, /function fitWeather\(\) \{\s*const box = \$\("tvWeather"\), label = \$\("tvWeatherLabel"\), room = \$\("tvRoomName"\);\s*box\.classList\.remove\("tvWeatherTight"\);\s*if \(!box\.hidden && \[label, room\]\.some\(\(text\) => text\.scrollWidth > text\.clientWidth\)\) box\.classList\.add\("tvWeatherTight"\);/);
  assert.match(page, /Choose another`\);\s*fitWeather\(\);/);
  assert.match(page, /\$\("tvWeatherRange"\)\.textContent = [^\n]*\n\s*fitWeather\(\);/);
  assert.match(read("tv.css"), /\.tvWeatherTight \.tvWeatherLabel \{ display: none; \}/);
});

test("the Up Next line opens the queue panel, Up from the controls reaches it, and choosing a track plays from there and reports failures on screen", () => {
  const html = read("tv.html");
  assert.match(html, /<button type="button" id="tvUpNext" class="tvUpNext" data-tv-focus hidden><\/button>/);
  assert.match(html, /<footer class="tvBottom" data-tv-up="tvUpNext tvProfile tvPages">/);
  const page = read("tv.js");
  assert.match(page, /if \(element\.id === "tvUpNext"\) return window\.tvBrowse\?\.openQueue\(element\);/);
  assert.match(page, /const shortcut = direction === "up" && \(from\.closest\("\[data-tv-up\]"\)\?\.dataset\.tvUp \|\| ""\)\.split\(" "\)\.map\(\$\)\.find\(focusable\);\s*if \(shortcut\) return focus\(shortcut\);/);
  const controller = read("tvBrowse.js");
  assert.match(controller, /if \(!tiles\.length\) return app\.say\("The queue is empty\."\);\s*openMenu\(model\.queueMenu\(tiles, source\.total\), returnTo\);/);
  assert.match(controller, /\$\("tvMenu"\)\.classList\.toggle\("tvMenuSide", !!tile\.side\);/);
  assert.match(controller, /if \(tile\.side\) \{\s*closeMenu\(\);\s*try \{[\s\S]*?\} catch \(error\) \{\s*app\.say\(error\.message \|\| "That did not work\."\);/);
  assert.match(read("tv.css"), /\.tvMenu\.tvMenuSide \{ place-items: stretch end;/);
});

test("switching between Now Playing and Browse leaves the cursor where the user put it, and only picks a default when that spot is gone", () => {
  assert.match(read("tv.js"), /function setView\(next\) \{[\s\S]*?render\(\);\s*if \(!state\.focused \|\| !focusable\(state\.focused\)\) focus\(defaultFocus\(\)\);\s*\}/);
});

test("the idle screen waits the time chosen in Settings, never starts when set to Off, and the choice is kept per TV", () => {
  const base = { lastInput: 0, view: "now", menuOpen: false, editing: false };
  assert.equal(tv.ambientDue({ ...base, now: 60000 }, 60000), true);
  assert.equal(tv.ambientDue({ ...base, now: 59999 }, 60000), false);
  assert.equal(tv.ambientDue({ ...base, now: 10 * 3600000 }, 0), false);
  const page = read("tv.js");
  assert.match(page, /function idleAfter\(\) \{\s*const saved = Number\(store\.get\("idleAfter", String\(model\.AMBIENT_AFTER_MS\)\)\);\s*return Number\.isFinite\(saved\) && saved >= 0 \? saved : model\.AMBIENT_AFTER_MS;/);
  assert.match(page, /editing: document\.activeElement\?\.tagName === "INPUT" \}, idleAfter\(\)\)\);/);
  assert.match(page, /setIdleAfter: \(ms\) => \{ store\.set\("idleAfter", String\(ms\)\); lastInput = Date\.now\(\); \}/);
});

test("a zone or player with fixed volume shows a locked level icon instead of the volume buttons, and an unknown volume is never called fixed", () => {
  const roonZone = (outputs) => ({ zone_id: "z", display_name: "Den", state: "playing", outputs, now_playing: { length: 200, seek_position: 1, three_line: { line1: "A", line2: "B", line3: "C" } } });
  const fixed = tv.roonCard(roonZone([{ output_id: "o1", display_name: "Marantz" }]));
  assert.equal(fixed.volumeFixed, true);
  assert.equal(tv.view(fixed).volumeText, "");
  assert.match(read("tv.html"), /<span id="tvVolumeFixed" class="tvVolumeFixed" role="img" aria-label="Fixed Volume" title="Fixed Volume" hidden>/);
  assert.match(read("tv.js"), /\$\("tvVolumeText"\)\.hidden = !!view\.volumeFixed;\s*\$\("tvVolumeFixed"\)\.hidden = !view\.volumeFixed;/);
  assert.equal(tv.view(fixed).volumeFixed, true);
  const variable = tv.roonCard(roonZone([{ output_id: "o2", volume: { type: "db", min: -60, max: 0, value: -35, step: 1 } }]));
  assert.equal(variable.volumeFixed, false);
  assert.equal(tv.view(variable).volumeText, "-35 dB");
  assert.equal(tv.roonCard(roonZone([])).volumeFixed, false);
  const lyrion = (extra) => tv.lyrionCard({ playerId: "p1", playerName: "Den", connected: true, state: "playing", nowPlaying: { id: "1", title: "A" }, ...extra });
  assert.equal(lyrion({ volume: null, volumeFixed: true }).volumeFixed, true);
  assert.equal(lyrion({ volume: null }).volumeFixed, false);
  assert.match(read("tv.js"), /document\.querySelectorAll\("\[data-tv-volume\]"\)\.forEach\(\(button\) => \{ button\.hidden = !!view\.volumeFixed; \}\);/);
  assert.match(read("tv.js"), /\$\("tvVolume"\)\.hidden = !card\?\.volume && !view\.volumeFixed;/);
});

test("the page tells the Android app whether music is playing so the TV screen stays on only while it plays", () => {
  assert.match(read("tv.js"), /document\.body\.dataset\.playing = String\(view\.playing\);\s*window\.RabbitHoleTv\?\.setPlaying\?\.\(!!view\.playing\);/);
  assert.match(read("../android-tv/app/src/main/java/io/github/guyp2k/rabbitholetv/MainActivity.kt"), /addJavascriptInterface\(KeepAwake \{ playing -> runOnUiThread \{ keepScreenOn\(playing\) \} \}, "RabbitHoleTv"\)/);
});

test("after a theme change reloads the page, the cursor goes back to the button that opened the theme menu instead of Pause", () => {
  assert.equal(tv.focusSelector("tvUpNext", []), "#tvUpNext");
  assert.equal(tv.focusSelector("", ["type", "class", "data-tv-focus", "data-tv-settings-menu", "aria-label"]), "[data-tv-settings-menu]");
  assert.equal(tv.focusSelector("", ["class", "data-tv-focus", "data-tv-theme-menu"]), "[data-tv-theme-menu]");
  assert.equal(tv.focusSelector("", ["class", "data-tv-focus"]), "");
  assert.equal(tv.focusSelector("bad id\"]", ["data-tv-theme-menu"]), "[data-tv-theme-menu]");
  const page = read("tv.js");
  assert.match(page, /const RESUME_FOCUS = "rabbitHole\.tv\.resumeFocus";\s*let resumeFocus = "";\s*try \{ resumeFocus = sessionStorage\.getItem\(RESUME_FOCUS\) \|\| ""; sessionStorage\.removeItem\(RESUME_FOCUS\); \} catch \{\}/);
  assert.ok(page.indexOf("let resumeFocus") < page.indexOf("function render()"), "declared before render can run");
  assert.match(page, /if \(resumeFocus && \$\("tvMenu"\)\.hidden\) \{\s*const resumed = document\.querySelector\(resumeFocus\);\s*if \(focusable\(resumed\)\) \{ resumeFocus = ""; state\.userMoved = true; return focus\(resumed\); \}/);
  assert.match(read("tvBrowse.js"), /document\.cookie = cookie;\s*return app\.reloadKeepingFocus\(browse\.menuReturn\);/);
  assert.match(page, /tick\(\);\s*render\(\);\s*if \(!state\.focused \|\| !focusable\(state\.focused\)\) focus\(defaultFocus\(\)\);/);
  assert.equal((page.match(/^\s*focus\(defaultFocus\(\)\);$/gm) || []).length, 0, "no unconditional jump to the default control");
});

test("the browse grid never scrolls up under the status line, and the rail fits a 540 px tall TV without scrolling", () => {
  const css = read("tv.css");
  assert.match(css, /\.tvGrid \{[^}]*padding: 1\.2vw; margin: 0 -1\.2vw -1\.2vw;/);
  assert.match(css, /\.tvRailItem \{[^}]*padding: 1\.2vh 0\.9em;/);
});

test("the remote cannot land on the seek bar, so the D-pad never seeks; fast forward and rewind still skip 10 seconds", () => {
  const html = read("tv.html"), script = read("tv.js");
  const seek = html.match(/<input id="tvSeek"[^>]*>/)[0];
  assert.doesNotMatch(seek, /data-tv-focus/);
  assert.match(seek, /tabindex="-1"/);
  assert.doesNotMatch(script, /state\.focused\?\.id === "tvSeek"/);
  assert.match(script, /if \(action === "forward" \|\| action === "rewind"\) return seekBy\(action === "forward" \? 10 : -10\);/);
});

test("the TV fetches the waveform again for every new track in the same zone, and retries while Roon has none yet", () => {
  const page = read("tv.js");
  assert.match(page, /const nextKey = nextWave \? `\$\{key\}\|\$\{nextWave\}` : "";\n    if \(nextKey !== waveKey\) \{\n      waveKey = nextKey;/);
  assert.match(page, /if \(nextWave\) loadWave\(nextWave, nextKey, WAVE_TRIES\);/);
  assert.match(page, /if \(!result\?\.peaks && triesLeft > 1\) return void setTimeout\(\(\) => \{ if \(waveKey === waveFor\) loadWave\(url, waveFor, triesLeft - 1\); \}, WAVE_RETRY_MS\);/);
  assert.match(read("waveformSeek.js"), /key, \(\) => roonKey, roon, ROON_TRIES\);/);
  assert.match(read("waveformSeek.js"), /if \(!data\?\.peaks && triesLeft > 1\) return void setTimeout\(\(\) => \{ if \(current\(\) === key\) void load\(url, key, current, target, triesLeft - 1\); \}, RETRY_MS\);/);
});

test("Lyrion's format chips name the codec, show the bitrate Lyrion reports and where the track comes from", () => {
  assert.deepEqual(tv.formatChips({ format: "flc", sampleRate: 44100, bitDepth: 16, bitrate: "785kbps VBR" }, "Local"), ["FLAC · 44.1 kHz / 16-bit", "785 kbps VBR", "Local"]);
  assert.deepEqual(tv.formatChips({ format: "MP3 Radio", bitrate: "256kbps CBR" }, "Radio / stream"), ["MP3 Radio", "256 kbps CBR", "Radio / stream"]);
  assert.deepEqual(tv.formatChips({ format: "dsf", sampleRate: 2822400, bitDepth: 1 }, ""), ["DSF · 2.8224 MHz / 1-bit"]);
  assert.deepEqual(tv.formatChips(null, "Local"), []);
});

test("Roon's signal path grade reads like Roon: Lossless and Enhanced are good, High and Low are lossy, and the steps follow", () => {
  assert.deepEqual(tv.roonQuality({ quality: "lossless", processing: [], clipping: false }), { level: "ok", label: "Lossless", notes: ["Bit-Perfect to the Device", "No DSP", "No Volume Change"] });
  assert.deepEqual(tv.roonQuality({ quality: "enhanced", processing: ["Sample Rate Conversion", "Volume"], clipping: true }), { level: "ok", label: "Enhanced", notes: ["Sample Rate Conversion", "Volume", "Clipping"] });
  assert.deepEqual(tv.roonQuality({ quality: "high", processing: [] }), { level: "warn", label: "High Quality", notes: [] });
  assert.deepEqual(tv.roonQuality({ quality: "low", processing: [] }), { level: "bad", label: "Low Quality", notes: [] });
  assert.equal(tv.roonQuality({ quality: "inactive" }), null);
  assert.equal(tv.roonQuality(null), null);
});

test("the TV page shows Roon's signal path chips, chain and grade, asks again when the zone starts playing, and Lyrion's own chips", () => {
  const page = read("tv.js");
  assert.match(page, /if \(state\.system === "roon"\) list\.push\(\.\.\.\(state\.source\?\.chips \|\| \(state\.source\?\.format \? \[state\.source\.format\] : \[\]\)\)\);/);
  assert.match(page, /if \(state\.system === "lyrion"\) list\.push\(\.\.\.model\.formatChips\(state\.lyrionStatus\?\.nowPlaying\?\.details, state\.lyrionStatus\?\.nowPlaying\?\.source\)\);/);
  assert.match(page, /else if \(state\.system === "roon"\) parts\.push\(state\.source\?\.device, rate \|\| state\.source\?\.output\);/);
  assert.match(page, /const grade = !\(h && h\.rate\) && state\.system === "roon" \? model\.roonQuality\(state\.source\) : null;/);
  assert.match(page, /const sourceKey = card && state\.system === "roon" && card\.title \? `\$\{card\.id\}\|\$\{card\.trackKey\}\|\$\{card\.state === "playing"\}` : "";/);
  assert.match(read("tv.css"), /\.tvSignal \.tvGrade::before \{/);
});

test("on a Roon zone the signal chain starts with where Roon says the track comes from, and leaves it out when Roon did not say", () => {
  const source = read("tv.js");
  assert.match(source, /const parts = \[state\.system === "roon" \? state\.source\?\.content : "", state\.system === "roon" \? "Roon" : "Lyrion", card\.room\];/);
  assert.match(source, /shown = parts\.filter\(Boolean\)/);
  assert.match(source, /shown\.forEach\(\(part, index\) =>/);
  assert.match(read("tv.html"), /\/tv\.js\?v=33"/);
});

test("Up and Down from a result move through the result rows first, scrolled out of view or not, and only leave the results from the top or bottom row", () => {
  const source = read("tv.js");
  assert.match(source, /const grid = \(direction === "up" \|\| direction === "down"\) && from\.closest\("#tvGrid"\);/);
  assert.match(source, /const best = \(grid && pick\(\[\.\.\.grid\.querySelectorAll\("\[data-tv-focus\]"\)\]\.filter\(focusable\)\)\) \|\| pick\(candidates\(\)\);/);
  assert.match(read("tv.html"), /\/tv\.js\?v=33"/);
  const tile = (x, y) => ({ rect: { left: x, top: y, width: 200, height: 200 } });
  const from = { left: 400, top: 640, width: 200, height: 200 };
  const above = tile(400, 330), key = tile(400, 420);
  assert.equal(tv.nextFocus(from, [above, key], "up"), key);
  assert.equal(tv.nextFocus(from, [above], "up"), above);
});

test("the last chip of the chain lights like a DAC LED on every player: PCM up to 48 kHz yellow, higher PCM white, DSD64 and DSD128 cyan, DSD256 and up red, and stays dark when the rate is not known", () => {
  const led = (rate, dsd) => tv.rateLed({ rate, dsd });
  assert.equal(led(44100, false), "yellow");
  assert.equal(led(48000, false), "yellow");
  assert.equal(led(88200, false), "white");
  assert.equal(led(768000, false), "white");
  assert.equal(led(2822400, true), "cyan");
  assert.equal(led(6144000, true), "cyan");
  assert.equal(led(11289600, true), "red");
  assert.equal(led(22579200, true), "red");
  assert.equal(led(3000000, true), "");
  assert.equal(tv.rateLed(), "");
  assert.equal(tv.deviceLed("roon", { rate: 22579200, mode: "SDM" }, null, null), "red");
  assert.equal(tv.deviceLed("lyrion", { rate: 352800, mode: "PCM" }, null, { sampleRate: "44100" }), "white");
  assert.equal(tv.deviceLed("roon", null, { deviceRate: { rate: 96000, dsd: false } }, null), "white");
  assert.equal(tv.deviceLed("roon", null, { chips: ["FLAC"] }, null), "");
  assert.equal(tv.deviceLed("lyrion", null, null, { sampleRate: "44100", format: "flc" }), "yellow");
  assert.equal(tv.deviceLed("lyrion", null, null, { sampleRate: "5644800", format: "dsf" }), "cyan");
  assert.equal(tv.deviceLed("lyrion", null, null, {}), "");
  const source = read("tv.js");
  assert.match(source, /led = rate && shown\[shown\.length - 1\] === rate \? model\.deviceLed\(state\.system, h, state\.source, lyrion\) : ""/);
  assert.match(source, /if \(led && index === shown\.length - 1\) bold\.dataset\.led = led;/);
  const css = read("tv.css");
  for (const [name, color] of [["yellow", "#ffd84a"], ["white", "#ffffff"], ["cyan", "#3fe0ff"], ["red", "#ff4a4a"]]) assert.ok(css.includes(`.tvChain b[data-led="${name}"] { --led: ${color}; }`), name);
  assert.match(read("tv.html"), /\/tvModel\.js\?v=18"[\s\S]*\/tv\.js\?v=33"/);
});

test("the last chip of the chain names the rate reaching the device, not the output type: DSD64 and up by multiple, PCM in kHz, on HQPlayer, Roon and Lyrion, and Roon falls back to the output name only when the rate is not known", () => {
  assert.equal(tv.rateLabel({ rate: 44100, dsd: false }), "44.1 kHz");
  assert.equal(tv.rateLabel({ rate: 352800, dsd: false }), "352.8 kHz");
  assert.equal(tv.rateLabel({ rate: 2822400, dsd: true }), "DSD64");
  assert.equal(tv.rateLabel({ rate: 24576000, dsd: true }), "DSD512");
  assert.equal(tv.rateLabel({}), "");
  assert.deepEqual(tv.deviceRate("roon", { rate: 22579200, mode: "SDM" }, null, null), { rate: 22579200, dsd: true });
  assert.deepEqual(tv.deviceRate("roon", null, { deviceRate: { rate: 44100, dsd: false }, output: "Analog" }, null), { rate: 44100, dsd: false });
  assert.equal(tv.deviceRate("roon", null, { output: "Analog" }, null), null);
  assert.deepEqual(tv.deviceRate("lyrion", null, null, { sampleRate: "96000", format: "flc" }), { rate: 96000, dsd: false });
  assert.equal(tv.deviceRate("lyrion", null, null, {}), null);
  const source = read("tv.js");
  assert.match(source, /const rate = model\.rateLabel\(model\.deviceRate\(state\.system, h, state\.source, lyrion\) \|\| \{\}\);/);
  assert.match(source, /if \(h && h\.rate\) parts\.push\("HQPlayer", rate\);\s*else if \(choosable\) parts\.push\("HQPlayer"\);\s*else if \(state\.system === "roon"\) parts\.push\(state\.source\?\.device, rate \|\| state\.source\?\.output\);\s*else parts\.push\(rate\);/);
  assert.match(read("tv.html"), /\/tvModel\.js\?v=18"[\s\S]*\/tv\.js\?v=33"/);
});
