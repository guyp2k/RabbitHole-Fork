"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const browse = require("../public/tvBrowseModel.js");

const read = (name) => fs.readFileSync(path.join(__dirname, "..", "public", name), "utf8");

test("Roon and Lyrion each get their own browse sections, with Search first", () => {
  assert.deepEqual(browse.RAILS.roon.map((rail) => rail.id), ["search", "albums", "recent", "top", "picks", "playlists", "tidal", "radio", "queue"]);
  assert.deepEqual(browse.RAILS.lyrion.map((rail) => rail.id), ["search", "home", "sources", "queue"]);
});

test("the album query carries search text, a known sort, the chosen filters and the page offset, and drops anything else", () => {
  const query = new URLSearchParams(browse.albumQuery({ text: "  low  tide ", sort: "artist", filters: ["favorites", "unplayed", "bogus"], offset: 60 }));
  assert.deepEqual(Object.fromEntries(query), { text: "low tide", sort: "artist", favorites: "true", not_played_within_days: "90", offset: "60" });
  assert.equal(browse.albumQuery({ sort: "loudest", offset: 0 }), "");
  assert.equal(new URLSearchParams(browse.albumQuery({ filters: ["added"] })).get("added_within_days"), "30");
});

test("the album query limits albums to the chosen Roon library and leaves it out for All Libraries", () => {
  assert.equal(new URLSearchParams(browse.albumQuery({ library: "  SACD " })).get("storage"), "SACD");
  assert.equal(new URLSearchParams(browse.albumQuery({ library: "" })).has("storage"), false);
  assert.equal(new URLSearchParams(browse.albumQuery({ library: "x".repeat(200) })).get("storage").length, 80);
});

test("the library chip names the chosen library, or All Libraries when none is chosen", () => {
  assert.equal(browse.libraryLabel("Hi-Res"), "Library: Hi-Res");
  assert.equal(browse.libraryLabel(""), "Library: All");
});

test("the library menu lists All Libraries first, then every library Roon reports with its album count, and focuses the current one", () => {
  const focus = { totalAlbums: 3279, libraries: [{ name: "Lossless", albums: 2224 }, { name: "SACD", albums: 121 }, { name: "", albums: 4 }, { name: "DTS", albums: 1 }] };
  const menu = browse.libraryMenu(focus, "SACD");
  assert.equal(menu.title, "Library");
  assert.deepEqual(menu.actions.map((action) => action.label), ["All Libraries · 3,279 Albums", "Lossless · 2,224 Albums", "SACD · 121 Albums (Current)", "DTS · 1 Album"]);
  assert.deepEqual(menu.actions.map((action) => action.call), [{ kind: "library", name: "" }, { kind: "library", name: "Lossless" }, { kind: "library", name: "SACD" }, { kind: "library", name: "DTS" }]);
  assert.equal(menu.focus, 2);
  const all = browse.libraryMenu(focus, "");
  assert.equal(all.actions[0].label, "All Libraries · 3,279 Albums (Current)");
  assert.equal(all.focus, 0);
  const gone = browse.libraryMenu(focus, "Gone");
  assert.equal(gone.focus, 0);
  assert.equal(gone.actions.some((action) => action.label.endsWith("(Current)")), false);
});

test("the TV Albums toolbar has a library chip that opens the library menu and reloads the albums for the chosen library", () => {
  const source = read("tvBrowse.js");
  assert.match(source, /tvLibrary: "", tvTool: "library"/);
  assert.match(source, /getJson\("\/api\/roon-library\/focus"\)/);
  assert.match(source, /call\.kind === "library"\)[\s\S]{0,200}browse\.library = call\.name;[\s\S]{0,80}store\.set\("browse\.library", browse\.library\)[\s\S]{0,40}void load\(\)/);
  assert.match(source, /albumQuery\(\{ sort: browse\.sort, filters: browse\.filters, library: browse\.library, offset \}\)/);
  assert.match(source, /browse\.sort, browse\.filters, browse\.library, browse\.query/);
});

test("the sort chip cycles through every sort and back to the first", () => {
  const seen = [];
  let sort = "added";
  for (let i = 0; i < 6; i++) { seen.push(sort); sort = browse.nextSort(sort); }
  assert.deepEqual(seen, ["added", "artist", "title", "released", "most_played", "random"]);
  assert.equal(sort, "added");
  assert.equal(browse.sortLabel("most_played"), "Sort: Most Played");
});

test("a library album offers Play Now, Play Next, Add to Queue and Start Radio; an album outside the library offers nothing", () => {
  const [section] = browse.roonAlbumSections({ albums: [{ key: "1293871", title: "Low Tide Signals", artist: "The Paper Lanterns", year: 2024, image: "/api/roon-library/image/abcd" }] });
  const tile = section.tiles[0];
  assert.equal(tile.subtitle, "The Paper Lanterns · 2024");
  assert.equal(tile.art, "/api/roon-library/image/abcd");
  assert.deepEqual(tile.actions.map((action) => action.label), ["Play Now", "Play Next", "Add to Queue", "Start Radio"]);
  assert.deepEqual(browse.request(tile.actions[3].call, { zoneId: "z1" }), { path: "/api/roon-library/play", body: { key: "1293871", zoneId: "z1", action: "radio" } });
  const views = browse.roonAlbumSections({ sections: [{ title: "New Releases", albums: [{ key: "", title: "Elsewhere", artist: "Someone", inLibrary: false }] }, { title: "Empty", albums: [] }] });
  assert.equal(views.length, 1);
  assert.equal(views[0].title, "New Releases");
  assert.deepEqual(views[0].tiles[0].actions, []);
  assert.equal(views[0].tiles[0].note, "Not In Your Library");
});

test("an album from a streaming service offers Play Now, Play Next and Add to Queue but not Start Radio", () => {
  const [section] = browse.roonAlbumSections({ sections: [{ title: "From TIDAL", albums: [{ key: "2400001", title: "Harbour Lights", artist: "The Paper Lanterns", year: 2021, stream: true }] }] });
  assert.equal(section.title, "From TIDAL");
  assert.equal(section.tiles[0].note, "");
  assert.deepEqual(section.tiles[0].actions.map((action) => action.label), ["Play Now", "Play Next", "Add to Queue"]);
  assert.deepEqual(browse.request(section.tiles[0].actions[0].call, { zoneId: "z1" }), { path: "/api/roon-library/play", body: { key: "2400001", zoneId: "z1", action: "play" } });
});

test("a playlist plays by loading its tracks and queueing at most 50 of them in the chosen mode", () => {
  const [tile] = browse.playlistTiles({ playlists: [{ id: "61:0", title: "Late Night Drive", subtitle: "24 Tracks", imageKey: "k1" }] });
  assert.equal(tile.art, "/api/roon/image/k1?width=360&height=360");
  assert.deepEqual(tile.actions.map((action) => [action.label, action.call.mode]), [["Play Now", "replace"], ["Play Next", "next"], ["Add to Queue", "append"]]);
  const tracks = Array.from({ length: 70 }, (_, i) => ({ title: `T${i}` }));
  const request = browse.playlistQueue(tracks, "next", "z1");
  assert.equal(request.path, "/api/roon/queue-tracks");
  assert.equal(request.body.tracks.length, 50);
  assert.equal(request.body.targetCount, 50);
  assert.equal(request.body.mode, "next");
  assert.equal(request.body.zoneId, "z1");
});

test("a radio station plays with the browse session and a radio folder opens instead", () => {
  const tiles = browse.radioTiles({ session: "s1", hierarchy: "internet_radio", items: [
    { id: "62:0", title: "Harbor FM", subtitle: "Coastal", kind: "station", playable: true },
    { id: "62:1", title: "Genres", kind: "folder", browseable: true }
  ] });
  assert.deepEqual(tiles[0].actions.map((action) => action.id), ["play"]);
  assert.deepEqual(browse.request(tiles[0].actions[0].call, { zoneId: "z1" }), { path: "/api/roon/radio/play", body: { zoneId: "z1", itemKey: "62:0", hierarchy: "internet_radio", session: "s1", title: "Harbor FM", subtitle: "Coastal" } });
  assert.deepEqual(tiles[1].actions.map((action) => action.id), ["open"]);
  assert.equal(tiles[1].actions[0].call.kind, "roon-radio-open");
});

test("Roon's queue lists each item with Play From Here, splitting the artist off the title", () => {
  const tiles = browse.roonQueueTiles({ queue: { items: [{ id: 3306, title: "Harbor Lights - The Paper Lanterns", imageKey: "q1" }, { id: 3307, title: "Tin Roof", subtitle: "June Harbor" }] } });
  assert.deepEqual(tiles.map((tile) => [tile.title, tile.subtitle, tile.note]), [["Harbor Lights", "The Paper Lanterns", "Now Playing"], ["Tin Roof", "June Harbor", ""]]);
  assert.deepEqual(browse.request(tiles[1].actions[0].call, { zoneId: "z1" }), { path: "/api/roon/queue-control", body: { zoneId: "z1", action: "play-from-here", queueItemId: 3307 } });
  assert.deepEqual(browse.roonQueueTiles(null), []);
});

test("Lyrion items keep their action tokens, split title and artist, and drop search-input entries and items with nothing to do", () => {
  const sections = browse.lyrionSections({ items: [
    { title: "Paper Moons\nJune Harbor", artwork: "/api/lyrion/artwork?id=1", actions: { play: "p1", add: "a1", next: "n1", browse: "b1" } },
    { title: "Search TIDAL", input: true, actions: { browse: "b2" } },
    { title: "Header only", actions: {} }
  ] });
  assert.equal(sections.length, 1);
  const [tile] = sections[0].tiles;
  assert.equal(sections[0].tiles.length, 1);
  assert.equal(tile.title, "Paper Moons");
  assert.equal(tile.subtitle, "June Harbor");
  assert.deepEqual(tile.actions.map((action) => action.label), ["Play Now", "Play Next", "Add to Queue", "Open"]);
  assert.deepEqual(browse.request(tile.actions[2].call, { playerId: "p" }), { path: "/api/lyrion/queue", body: { playerId: "p", action: "add", token: "a1" } });
});

test("Lyrion Home becomes New Music and Favorites shelves, and search results are grouped by source", () => {
  const home = browse.lyrionSections({ newMusic: { items: [{ title: "A\nB", actions: { play: "p" } }] }, favorites: { items: [{ title: "Harbor FM", actions: { play: "f" } }] }, explore: { sources: [] } });
  assert.deepEqual(home.map((section) => [section.title, section.tiles.length]), [["New Music", 1], ["Favorites", 1]]);
  const search = browse.lyrionSections({ results: [{ source: "Local", items: [{ title: "X", actions: { play: "x" } }] }, { source: "TIDAL", items: [] }] });
  assert.deepEqual(search.map((section) => section.title), ["Local"]);
});

test("a Lyrion source opens by its browse token when it has one and by its id otherwise", () => {
  const tiles = browse.lyrionSourceTiles({ sources: [{ id: "local", title: "Local Library" }, { id: "tidal", title: "TIDAL", actions: { browse: "t1" } }] });
  assert.deepEqual(tiles.map((tile) => tile.actions[0].call), [
    { kind: "lyrion-open", source: "local", title: "Local Library" },
    { kind: "lyrion-open", token: "t1", title: "TIDAL" }
  ]);
});

test("Lyrion's queue marks the playing entry and jumps to an entry by its index", () => {
  const tiles = browse.lyrionQueueTiles({ queueIndex: 1, queue: [{ index: 0, title: "One" }, { index: 1, title: "Two", artist: "June Harbor" }] });
  assert.deepEqual(tiles.map((tile) => tile.note), ["", "Now Playing"]);
  assert.deepEqual(browse.request(tiles[0].actions[0].call, { playerId: "p" }), { path: "/api/lyrion/control", body: { playerId: "p", action: "jump", index: 0 } });
});

test("an open action is never sent as a playback request", () => {
  assert.equal(browse.request({ kind: "lyrion-open", token: "b" }, { playerId: "p" }), null);
  assert.equal(browse.request({ kind: "roon-radio-open", itemKey: "1" }, { zoneId: "z" }), null);
});

test("the Browse screen sends the TV's Lyrion player with every Lyrion call and never changes the saved player", () => {
  const script = read("tvBrowse.js");
  assert.doesNotMatch(script, /\/api\/lyrion\/player["`]/);
  assert.match(script, /\/api\/lyrion\/search", \{ playerId: target\.playerId/);
  assert.match(script, /\/api\/lyrion\/browse", \{ playerId: target\.playerId/);
  assert.match(script, /\/api\/lyrion\/home\?playerId=/);
  assert.match(script, /\/api\/lyrion\/sources\?playerId=/);
});

test("the theme menu lists every server theme in order, marks and focuses the one in use, and falls back to the server default", () => {
  const list = { themes: [{ id: "original", label: "Original" }, { id: "roon-light", label: "Roon Light" }, { id: "miyara", label: "Miyara" }], default: "original" };
  const chosen = browse.themeMenu(list, "other=1; rh_theme=roon-light; x=y");
  assert.equal(chosen.title, "Theme");
  assert.deepEqual(chosen.actions.map((action) => action.label), ["Original", "Roon Light (Current)", "Miyara"]);
  assert.deepEqual(chosen.actions[2].call, { kind: "theme", id: "miyara" });
  assert.equal(chosen.focus, 1);
  const unknown = browse.themeMenu(list, "rh_theme=gone");
  assert.equal(unknown.focus, 0);
  assert.equal(unknown.actions[0].label, "Original (Current)");
  assert.equal(browse.themeMenu({ themes: [], default: "original" }, "").actions.length, 0);
});

test("choosing a theme saves the same rh_theme cookie the main page uses and is never sent as a playback request", () => {
  assert.equal(browse.themeCookie("miyara"), "rh_theme=miyara; path=/; max-age=31536000; samesite=lax");
  assert.equal(browse.themeCookie("../x"), null);
  assert.equal(browse.request({ kind: "theme", id: "miyara" }, { zoneId: "z1" }), null);
  assert.match(read("themePicker.js"), /rh_theme=\$\{select\.value\}; path=\/; max-age=31536000; samesite=lax/);
});

test("the room menu lists every zone or player, marks the playing ones and the current one, and focuses the current one", () => {
  const rooms = [{ id: "z1", name: "Living Room", playing: true }, { id: "z2", name: "Studio", playing: false }, { id: "", name: "Ghost" }, { id: "z3", name: "" }];
  const menu = browse.roomMenu(rooms, "z2", "roon");
  assert.equal(menu.title, "Zone");
  assert.deepEqual(menu.actions.map((action) => action.label), ["Living Room · Playing", "Studio (Current)", "Unnamed"]);
  assert.deepEqual(menu.actions[0].call, { kind: "room", id: "z1" });
  assert.equal(menu.focus, 1);
  assert.equal(browse.roomMenu(rooms, "gone", "lyrion").title, "Player");
  assert.equal(browse.roomMenu(rooms, "gone", "lyrion").focus, 0);
  assert.equal(browse.request({ kind: "room", id: "z1" }, { zoneId: "z1" }), null);
});

test("the queue panel lists every track with its length, marks the playing one and starts on the next, with the total time", () => {
  const tiles = browse.roonQueueTiles({ queue: { items: [
    { id: 900, title: "Harbor Lights - The Paper Lanterns", subtitle: "The Paper Lanterns", imageKey: "q1", length: 338 },
    { id: 901, title: "Tin Roof - June Harbor", subtitle: "June Harbor", length: 213 },
    { id: 902, title: "Long Ferry - June Harbor", subtitle: "June Harbor", length: 3601 }
  ] } });
  const menu = browse.queueMenu(tiles, 3);
  assert.equal(menu.title, "Queue");
  assert.equal(menu.subtitle, "3 tracks · 1:09:12");
  assert.equal(menu.side, true);
  assert.equal(menu.focus, 1);
  assert.deepEqual(menu.actions.map((action) => [action.label, action.detail, action.length, action.now]), [
    ["Harbor Lights", "The Paper Lanterns", "5:38", true],
    ["Tin Roof", "June Harbor", "3:33", false],
    ["Long Ferry", "June Harbor", "1:00:01", false]
  ]);
  assert.deepEqual(browse.request(menu.actions[1].call, { zoneId: "z1" }), { path: "/api/roon/queue-control", body: { zoneId: "z1", action: "play-from-here", queueItemId: 901 } });
});

test("a queue longer than what was loaded says how much is shown instead of a total that would be wrong", () => {
  const tiles = browse.lyrionQueueTiles({ queueIndex: 4, queue: [{ index: 4, title: "Two", duration: 200 }, { index: 5, title: "Three", duration: 100 }] });
  const menu = browse.queueMenu(tiles, 250);
  assert.equal(menu.subtitle, "Showing 2 of 250 tracks");
  assert.equal(menu.focus, 1);
  assert.deepEqual(browse.request(menu.actions[1].call, { playerId: "p" }), { path: "/api/lyrion/control", body: { playerId: "p", action: "jump", index: 5 } });
  assert.equal(browse.queueMenu([{ title: "Only", note: "Now Playing", length: 0, actions: [{ call: {} }] }], 1).focus, 0);
});

test("Roon Browse has a TIDAL section with your mixes and playlists, each playable now, next or at the end of the queue", () => {
  assert.ok(browse.RAILS.roon.some((rail) => rail.id === "tidal" && rail.label === "TIDAL"));
  const result = browse.tidalSections(
    { connected: true, mixes: [{ id: "m1", title: "My Mix 1", subtitle: "June Harbor and more", imageUrl: "https://example.test/m1.jpg" }, { id: "", title: "broken" }] },
    { connected: true, playlists: [{ id: "p1", title: "Late Night", itemCount: "34" }, { id: "p2", title: "Single", itemCount: 1 }] }
  );
  assert.deepEqual(result.sections.map((section) => [section.title, section.tiles.map((tile) => [tile.title, tile.subtitle, tile.art])]), [
    ["Your Mixes", [["My Mix 1", "June Harbor and more", "https://example.test/m1.jpg"]]],
    ["Your Playlists", [["Late Night", "34 tracks", ""], ["Single", "1 track", ""]]]
  ]);
  assert.equal(result.message, "");
  const late = result.sections[1].tiles[0];
  assert.deepEqual(late.actions.map((action) => action.label), ["Play Now", "Play Next", "Add to Queue"]);
  assert.deepEqual(browse.playlistTracks(late.actions[0].call), { path: "/api/tidal/playlist-tracks", body: { playlistId: "p1", limit: 50 } });
  assert.deepEqual(browse.playlistTracks(result.sections[0].tiles[0].actions[2].call), { path: "/api/tidal/mix-tracks", body: { mixId: "m1", limit: 50 } });
  assert.equal(late.actions[1].call.mode, "next");
});

test("TIDAL says why a part is missing instead of showing an empty section, and says when it is not connected", () => {
  const partial = browse.tidalSections({ connected: true, mixes: [], error: "TIDAL profile mixes temporarily unavailable; retry in 45s." }, { connected: true, playlists: [{ id: "p1", title: "Late Night" }] });
  assert.deepEqual(partial.sections.map((section) => section.title), ["Your Playlists"]);
  assert.equal(partial.message, "Mixes: TIDAL profile mixes temporarily unavailable; retry in 45s.");
  assert.equal(partial.total, 1);
  assert.deepEqual(browse.tidalSections({ connected: false }, { connected: false }), { sections: [], message: "TIDAL is not connected. Connect it on the Rabbit Hole web page." });
  assert.deepEqual(browse.playlistTracks({ kind: "roon-playlist", itemKey: "k", title: "T" }), { path: "/api/roon/playlist-tracks", body: { itemKey: "k", title: "T" } });
  assert.equal(browse.playlistTracks({ kind: "roon-album" }), null);
});

test("Settings offers Theme, the idle screen delay and the Back to Now Playing delay, and each delay menu marks the current choice", () => {
  const settings = browse.settingsMenu(180000, 150000);
  assert.equal(settings.title, "Settings");
  assert.deepEqual(settings.actions.map((action) => [action.label, action.call.kind]), [["Theme", "settings-theme"], ["Idle Screen: 3 Minutes", "settings-idle"], ["Back to Now Playing: 2.5 Minutes", "settings-return"], ["Lyrics: Off", "settings-lyrics"], ["Visualizer: Off", "settings-visualizer"]]);
  assert.equal(browse.settingsMenu(0, 0).actions[2].label, "Back to Now Playing: Off");
  const back = browse.returnMenu(150000);
  assert.equal(back.title, "Back to Now Playing");
  assert.deepEqual(back.actions.map((action) => action.label), ["Off", "1 Minute", "2.5 Minutes (Current)", "5 Minutes", "10 Minutes"]);
  assert.equal(back.focus, 2);
  assert.deepEqual(back.actions[0].call, { kind: "return", ms: 0 });
  assert.equal(browse.settingsMenu(0).actions[1].label, "Idle Screen: Off");
  const idle = browse.idleMenu(60000);
  assert.deepEqual(idle.actions.map((action) => action.label), ["Off", "1 Minute (Current)", "3 Minutes", "5 Minutes", "10 Minutes", "15 Minutes"]);
  assert.equal(idle.focus, 1);
  assert.deepEqual(idle.actions[0].call, { kind: "idle", ms: 0 });
  assert.equal(browse.idleMenu(42).focus, 0);
});

test("a Roon playlist without its own image uses the cover of its first track that has one, and none when no track has one", () => {
  assert.equal(browse.playlistCover({ tracks: [{ title: "a", imageKey: "" }, { title: "b", imageKey: "k2" }, { title: "c", imageKey: "k3" }] }), "/api/roon/image/k2?width=360&height=360");
  assert.equal(browse.playlistCover({ tracks: [{ title: "a" }] }), "");
  assert.equal(browse.playlistCover({}), "");
});

test("Roon playlist lookups for covers and for playing run one at a time, and playing or leaving the list cancels covers still waiting", () => {
  const page = fs.readFileSync(path.join(__dirname, "..", "public", "tvBrowse.js"), "utf8");
  assert.match(page, /function roonPlaylistLookup\(body\) \{\s*const run = roonPlaylistLine\.then\(\(\) => app\.postJson\("\/api\/roon\/playlist-tracks", body\)\);\s*roonPlaylistLine = run\.catch\(\(\) => \{\}\);\s*return run;/);
  assert.match(page, /coverRun \+= 1;\s*const loaded = call\.kind === "roon-playlist" \? await roonPlaylistLookup\(source\.body\) : await app\.postJson\(source\.path, source\.body\);/);
  assert.match(page, /const asked = \+\+browse\.request;\s*if \(!append\) coverRun \+= 1;/);
  assert.match(page, /if \(run !== coverRun\) return;\s*try \{ roonCovers\.set\(tile\.title, model\.playlistCover\(await roonPlaylistLookup\(/);
  assert.equal((page.match(/"\/api\/roon\/playlist-tracks"/g) || []).length, 1, "every Roon playlist lookup goes through the one queue");
});

test("the on-screen keyboard has every letter, every digit, then Space, Delete and Clear", () => {
  assert.deepEqual(browse.KEYBOARD, [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", "space", "delete", "clear"]);
  assert.deepEqual(["A", "7", "space", "delete", "clear"].map(browse.keyLabel), ["A", "7", "Space", "Delete", "Clear"]);
});

test("keys type lower case, Space adds one space between words, Delete removes the last character and Clear empties the box", () => {
  assert.equal(browse.typeKey("", "P"), "p");
  assert.equal(browse.typeKey("pink", "space"), "pink ");
  assert.equal(browse.typeKey("pink ", "space"), "pink ");
  assert.equal(browse.typeKey("", "space"), "");
  assert.equal(browse.typeKey("pink f", "delete"), "pink ");
  assert.equal(browse.typeKey("", "delete"), "");
  assert.equal(browse.typeKey("pink floyd", "clear"), "");
  assert.equal(browse.typeKey("u", "2"), "u2");
  assert.equal(browse.typeKey("x".repeat(120), "A"), "x".repeat(120));
  assert.equal(browse.typeKey("abc", "bogus"), "abc");
});

test("the Search screen shows the keyboard, each key types into the search box and the search runs once typing pauses", () => {
  const source = read("tvBrowse.js");
  assert.match(source, /tools\.classList\.toggle\("tvKeyboard", keyboard\);/);
  assert.match(source, /model\.KEYBOARD\.map\(\(key\) => el\("button", \{ type: "button", className: key\.length > 1 \? "tvKey tvKeyWide" : "tvKey", textContent: model\.keyLabel\(key\), dataset: \{ tvFocus: "", tvKey: key, tvTool: `key-\$\{key\}` \} \}\)\)/);
  assert.match(source, /element\.dataset\.tvKey !== undefined\) \{\s*\$\("tvSearch"\)\.value = model\.typeKey\(\$\("tvSearch"\)\.value, element\.dataset\.tvKey\);\s*searchSoon\(\);\s*return true;/);
  assert.match(source, /function searchSoon\(\) \{\s*clearTimeout\(typing\);\s*typing = setTimeout\(\(\) => \{\s*const query = \$\("tvSearch"\)\.value\.trim\(\);\s*if \(query === browse\.query\) return;\s*browse\.query = query;\s*void load\(\);\s*\}, TYPE_PAUSE_MS\);/);
  assert.match(read("tv.css"), /\.tvBrowseTools\.tvKeyboard \{[^}]*grid-template-columns: repeat\(13, /);
});

test("voice play picks the album whose title matches the words, then one whose title contains them, then the artist, else nothing", () => {
  const albums = [
    { key: "1", title: "The Dark Side of the Moon", artist: "Pink Floyd" },
    { key: "2", title: "Wish You Were Here (Live)", artist: "Pink Floyd" },
    { key: "3", title: "Wish You Were Here", artist: "Pink Floyd" },
    { key: "4", title: "Animals", artist: "Pink Floyd" }
  ];
  assert.equal(browse.bestAlbum(albums, "wish you were here").key, "3");
  assert.equal(browse.bestAlbum(albums.filter((a) => a.key !== "3"), "Wish You Were Here").key, "2");
  assert.equal(browse.bestAlbum(albums, "pink floyd").key, "1");
  assert.equal(browse.bestAlbum([{ key: "9", title: "Low", artist: "David Bowie" }], "something else"), null);
  assert.equal(browse.bestAlbum([], "low"), null);
});

test("a Roon search makes one call that brings library albums first, then each streaming service's albums", () => {
  const source = read("tvBrowse.js");
  assert.match(source, /const found = await app\.getJson\(`\/api\/roon-library\/search\?text=\$\{encodeURIComponent\(browse\.query\)\}`\);\s*const sections = model\.roonAlbumSections\(\{ sections: \[\{ title: "In Your Library", albums: found\.albums \|\| \[\] \}, \.\.\.\(found\.sections \|\| \[\]\)\] \}\);/);
  assert.match(source, /return \{ sections, total: count, message: model\.searchMessage\(found, count\) \};/);
});

test("the search line says which name it searched when Roon corrected it, and when the streaming search did not answer", () => {
  assert.equal(browse.searchMessage({ query: "led zepplin", searched: "Led Zeppelin", sections: [] }, 5), 'Showing results for "Led Zeppelin".');
  assert.equal(browse.searchMessage({ query: "low", searched: "low", sections: [] }, 5), "");
  assert.equal(browse.searchMessage({ query: "low", searched: "low", sections: null }, 2), "The TIDAL search did not answer, so only your library is searched.");
  assert.equal(browse.searchMessage({ query: "led zepplin", searched: "Led Zeppelin", sections: null }, 2), 'Showing results for "Led Zeppelin". The TIDAL search did not answer, so only your library is searched.');
  assert.equal(browse.searchMessage({ query: "qqq", searched: "qqq", sections: [] }, 0), 'No album in your library or on TIDAL matches "qqq".');
});

test("voice play uses the same corrected search, the library first, then TIDAL, plays the best album on this TV's zone and shows the search, falling back to a search when it cannot play", () => {
  const source = read("tvBrowse.js");
  assert.match(source, /async function playFor\(text\) \{[\s\S]{0,200}if \(!searchFor\(text\)\) return false;\s*if \(system\(\) !== "roon" \|\| !target\.zoneId\) return status\("Voice play works with a Roon zone\. Showing the search instead\."\);/);
  assert.match(source, /const found = await app\.getJson\(`\/api\/roon-library\/search\?text=\$\{encodeURIComponent\(text\)\}`\);\s*let album = model\.bestAlbum\(found\.albums, found\.searched\);\s*let from = "";\s*for \(const part of album \? \[\] : found\.sections \|\| \[\]\) \{\s*album = model\.bestAlbum\(part\.albums, found\.searched\);\s*if \(album\) \{ from = part\.title\.replace\(\/\^From \/, ""\); break; \}\s*\}\s*if \(!album\) return status\(`Nothing in your library or on TIDAL matches "\$\{found\.searched\}"\.`\);\s*await app\.postJson\("\/api\/roon-library\/play", \{ key: album\.key, zoneId: target\.zoneId, action: "play" \}\);/);
  assert.match(source, /window\.tvBrowse = \{ openSearch, searchFor, playFor,/);
  assert.match(read("tv.js"), /function voicePlay\(text\) \{\s*if \(state\.view !== "browse"\) setView\("browse"\);\s*return window\.tvBrowse\?\.playFor\(text\) \|\| false;/);
});

test("a section heading is a light rounded pill that scrolls with its tiles, never pinned over them", () => {
  const css = read("tv.css");
  const pill = css.match(/\.tvGridHeading, \.tvSectionLabel \{([^}]*)\}/)[1];
  assert.match(pill, /border-radius: 999px;/);
  assert.match(pill, /color: #fff; background: rgba\(216, 177, 255, 0\.22\);/);
  for (const [, rule] of css.matchAll(/\.tvGridHeading[^{]*\{([^}]*)\}/g)) assert.equal(/sticky|rgba\(8, 7, 15|rgba\(22, 18, 34/.test(rule), false);
  assert.equal(/scroll-padding-top/.test(css.match(/\.tvGrid \{([^}]*)\}/)[1]), false);
  assert.match(read("tv.html"), /\/tv\.css\?v=20"/);
});

test("once a section's heading has scrolled out of the results, a fixed label beside the search box names that section, and a new list hides it", () => {
  assert.match(read("tv.html"), /<div id="tvSearchForm"[^\n]*\n\s*<span id="tvSectionLabel" class="tvSectionLabel" aria-hidden="true" hidden><\/span>/);
  assert.match(read("tv.css"), /\.tvSectionLabel \{ margin-left: auto; white-space: nowrap; \}/);
  const source = read("tvBrowse.js");
  assert.match(source, /function showSectionLabel\(\) \{\s*const grid = \$\("tvGrid"\);\s*const top = grid\.getBoundingClientRect\(\)\.top;\s*let current = null;\s*for \(const part of grid\.querySelectorAll\("\.tvGridSection"\)\) if \(part\.firstElementChild\.getBoundingClientRect\(\)\.bottom <= top \+ 1\) current = part;\s*const label = \$\("tvSectionLabel"\);\s*label\.hidden = !current;\s*label\.textContent = current \? current\.firstElementChild\.textContent : "";/);
  assert.match(source, /\$\("tvGrid"\)\.addEventListener\("scroll", showSectionLabel, \{ passive: true \}\);/);
  assert.match(source, /if \(!append\) \{ grid\.replaceChildren\(\); browse\.tiles = \[\]; grid\.scrollTop = 0; showSectionLabel\(\); \}/);
});

test("each titled section is its own grid box with its heading first, so the label can tell which section the results are in", () => {
  const source = read("tvBrowse.js");
  assert.match(source, /let box = append && grid\.lastElementChild\?\.classList\.contains\("tvGridSection"\) \? grid\.lastElementChild : grid;/);
  assert.match(source, /if \(!append\) box = part\.title \? grid\.appendChild\(el\("section", \{ className: "tvGridSection" \}, \[el\("h3", \{ className: "tvGridHeading", textContent: part\.title \}\)\]\)\) : grid;/);
  assert.match(source, /box\.append\(el\("button", \{ type: "button", className: "tvTile"/);
  assert.equal(/grid\.append\(el\("h3"/.test(source), false);
  const css = read("tv.css");
  assert.equal(css.match(/\.tvGridSection \{([^}]*)\}/)[1].trim(), css.match(/\.tvGrid \{[^}]*?(grid-template-columns: [^;]+;)/)[1] === "grid-template-columns: repeat(6, minmax(0, 1fr));"
    ? "grid-column: 1 / -1; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 3vh 1.6vw; align-content: start;" : "columns differ from .tvGrid");
  assert.match(read("tv.html"), /\/tvBrowse\.js\?v=24"/);
});

test("moving onto a section's first row scrolls that section's heading back into view, so coming back up never leaves a heading hidden", () => {
  const source = read("tvBrowse.js");
  assert.match(source, /function showHeadingFor\(element\) \{\s*const heading = element\.closest\("\.tvGridSection"\)\?\.firstElementChild;\s*const first = heading\?\.nextElementSibling;\s*if \(!first \|\| element\.getBoundingClientRect\(\)\.top - first\.getBoundingClientRect\(\)\.top > 1\) return;\s*const above = heading\.getBoundingClientRect\(\)\.top - \$\("tvGrid"\)\.getBoundingClientRect\(\)\.top;\s*if \(above < 0\) \$\("tvGrid"\)\.scrollTop \+= above;/);
  assert.match(source, /function focused\(element\) \{\s*if \(element\?\.dataset\.tvTile !== undefined\) showHeadingFor\(element\);/);
  assert.match(read("tv.html"), /\/tvBrowse\.js\?v=24"/);
});
