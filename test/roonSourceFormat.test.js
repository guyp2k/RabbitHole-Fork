"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createRoonSourceFormat, lyrionLibraryRows, libraryTrackId } = require("../src/roonSourceFormat");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const zone = (name, line1 = "Eye in the Sky", extra = {}) => ({
  zone_id: `z-${name}`, display_name: name, state: "playing",
  now_playing: { length: 276, three_line: { line1, line2: "The Alan Parsons Project / Alan Parsons / Andrew Powell / Robert Howes", line3: "Eye in the Sky" }, ...extra }
});
const dmpPath = { zone: "DMP-A10", state: "playing", quality: "lossless", processing_speed: "9248.3x", clipping: false, steps: [
  { step: "Source", quality: "lossless", Format: "Flac", SampleRate: 44100, BitsPerSample: 16, Channels: 2, BitRate: 794, ContentSource: "library" },
  { step: "Raat", quality: "lossless", Device: "Eversolo DMP-A10" },
  { step: "Output", quality: "lossless", OutputType: "Analog" }
] };

function harness({ zones = [zone("HQPd"), zone("DMP-A10")], hqp = new Map([["HQPd", "192.168.60.76"]]), source = { rate: 44100, bits: 16, mime: "application/x-hqplayer-raw" }, path = dmpPath } = {}) {
  const calls = { hqp: [], roon: [] };
  const byId = new Map(zones.map(z => [z.zone_id, z]));
  const resolve = createRoonSourceFormat({
    getZone: id => byId.get(id),
    hqplayerZones: hqp,
    control: { status: async host => { calls.hqp.push(host); return source ? { source } : null; } },
    signalPath: async name => { calls.roon.push(name); if (path instanceof Error) throw path; return { zones: path ? [path] : [] }; }
  });
  return { resolve, calls };
}

test("an HQPlayer zone shows the rate and bit depth HQPlayer is receiving, and the file type and source Roon reports", async () => {
  const { resolve, calls } = harness({ path: { ...dmpPath, zone: "HQPd" } });
  assert.deepEqual(await resolve("z-HQPd"), { format: "FLAC · 44.1 kHz / 16-bit", from: "hqplayer", content: "Library" });
  assert.deepEqual(calls.hqp, ["192.168.60.76"]);
  assert.deepEqual(calls.roon, ["HQPd"]);
  const tidal = { ...dmpPath, zone: "HQPd", steps: [{ ...dmpPath.steps[0], ContentSource: "tidal" }, ...dmpPath.steps.slice(1)] };
  assert.equal((await harness({ path: tidal }).resolve("z-HQPd")).content, "TIDAL");
});

test("an HQPlayer zone still shows HQPlayer's format with no source when Roon's signal path does not answer, rather than a guessed source", async () => {
  for (const path of [new Error("Deep Roon down"), null, { ...dmpPath, zone: "HQPd", steps: [] }]) {
    assert.deepEqual(await harness({ path }).resolve("z-HQPd"), { format: "44.1 kHz / 16-bit", from: "hqplayer" });
  }
});

test("an HQPlayer DSD input is shown in MHz at 1-bit and a file codec is named from its MIME type", async () => {
  assert.equal((await harness({ source: { rate: 2822400, bits: 1, mime: "audio/x-dsf" } }).resolve("z-HQPd")).format, "DSF · 2.8224 MHz / 1-bit");
});

test("a Roon zone shows what Roon's own signal path says: file format, channels and bitrate as chips, the source on its own, grade, device and output", async () => {
  const { resolve, calls } = harness();
  assert.deepEqual(await resolve("z-DMP-A10"), {
    format: "FLAC · 44.1 kHz / 16-bit · 794 kbps", from: "roon",
    chips: ["FLAC · 44.1 kHz / 16-bit", "Stereo", "794 kbps"], content: "Library",
    quality: "lossless", device: "Eversolo DMP-A10", output: "Analog", deviceRate: { rate: 44100, dsd: false }, processing: [], clipping: false
  });
  assert.deepEqual(calls.roon, ["DMP-A10"]);
});

test("steps between the file and the device are listed by name in order, and clipping is carried", async () => {
  const path = { ...dmpPath, quality: "enhanced", clipping: true, steps: [
    { step: "Source", quality: "lossless", Format: "Dsf", SampleRate: 2822400, BitsPerSample: 1, Channels: 6, ContentSource: "Qobuz" },
    { step: "SampleRateConversion", quality: "enhanced", Algorithm: "high quality" },
    { step: "Volume", quality: "enhanced" },
    { step: "Raat", quality: "enhanced", Device: "Marantz AV10" },
    { step: "Output", quality: "enhanced", OutputType: "HDMI" }
  ] };
  const result = await harness({ path }).resolve("z-DMP-A10");
  assert.deepEqual(result.chips, ["DSF · 2.8224 MHz / 1-bit", "6 Channels"]);
  assert.equal(result.content, "Qobuz");
  assert.equal(result.format, "DSF · 2.8224 MHz / 1-bit");
  assert.deepEqual([result.quality, result.device, result.output, result.processing, result.clipping], ["enhanced", "Marantz AV10", "HDMI", ["Sample Rate Conversion", "Volume"], true]);
});

test("a Roon zone with no signal path (paused, or Roon not answering) shows nothing rather than a guess", async () => {
  assert.deepEqual(await harness({ path: { zone: "DMP-A10", state: "paused", quality: "inactive" } }).resolve("z-DMP-A10"), { format: null, from: null });
  assert.deepEqual(await harness({ path: null }).resolve("z-DMP-A10"), { format: null, from: null });
  assert.deepEqual(await harness({ path: new Error("Deep Roon down") }).resolve("z-DMP-A10"), { format: null, from: null });
});

test("a Roon zone's format never comes from Lyrion or TIDAL", () => {
  const module = read("src/roonSourceFormat.js");
  const resolver = module.slice(module.indexOf("function createRoonSourceFormat"), module.indexOf("function lyrionLibraryRows"));
  assert.doesNotMatch(resolver, /lyrion|tidal/i);
});

test("a zone that is not playing a track, or is unknown, shows nothing", async () => {
  const idle = { ...zone("WiiM"), now_playing: null };
  const { resolve, calls } = harness({ zones: [idle] });
  assert.deepEqual(await resolve("z-WiiM"), { format: null, from: null });
  assert.deepEqual(await resolve("constructor"), { format: null, from: null });
  assert.equal(calls.roon.length + calls.hqp.length, 0);
});

test("an HQPlayer zone whose HQPlayer has no input falls back to Roon's signal path", async () => {
  const hqpd = zone("HQPd");
  const { resolve, calls } = harness({ zones: [hqpd], source: null, path: { ...dmpPath, zone: "HQPd" } });
  assert.equal((await resolve("z-HQPd")).from, "roon");
  assert.deepEqual(calls.roon, ["HQPd"]);
});

test("the server serves the resolver by zone id with the HQPlayer zone map and Deep Roon's signal path", () => {
  const server = read("src/server.js");
  assert.match(server, /pathname === "\/api\/roon\/source-format"\) \{\s*return sendJson\(res, 200, await roonSourceFormat\(url\.searchParams\.get\("zone_id"\)\)\);/);
  assert.match(server, /createRoonSourceFormat\(\{ getZone: \(id\) => roon\.zones\.get\(id\), hqplayerZones: roonHqplayerZones, control: roonHqplayerControl,\s*signalPath: \(zone\) => deepRoon\.call\("roon_signal_path", \{ zone \}\) \}\)/);
});

const app = read("public/app.js");
const fn = name => {
  const start = app.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} exists`);
  return app.slice(start, app.indexOf("\n}\n", start) + 2);
};

test("Roon's Now Playing details show a Format row after Genre, with where the value came from", () => {
  const context = {
    escapeHtml: v => String(v), formatTrackDuration: () => "4:36", releaseYearForTrack: () => 1982, releaseDateForTrack: () => "", metadataLabelForTrack: () => "Arista",
    beatportGenreFieldsForTrack: () => ({}), normalizeMatchText: v => v, metadataGenreForTrack: () => "Rock", metadataTagBadgesForTrack: () => [], formatBadge: require("../public/formatBadge")
  };
  const start = app.indexOf("const NOW_FORMAT_NOTES");
  vm.runInNewContext(app.slice(start, app.indexOf("\n", start)) + "\n" + fn("nowSourceQualityHtml") + "\nthis.html = nowSourceQualityHtml;", context);
  const html = context.html(null, {}, { text: "FLAC · 44.1 kHz / 16-bit · 794 kbps", from: "roon" });
  const labels = [...html.matchAll(/sourceLabel">([^<]+)/g)].map(m => m[1]);
  assert.deepEqual(labels, ["Track Length", "Released", "Label", "Genre", "Format"]);
  assert.match(html, /sourceValue"><span class="formatBadge" data-format="FLAC".*<\/span> <span class="formatRate">44\.1 kHz \/ 16-bit<\/span> · 794 kbps <span class="sourceNote">Roon Signal Path<\/span>/);
  assert.doesNotMatch(context.html(null, {}, { text: "", from: "" }), /Format/);
});

test("the Format is fetched once per zone, track and play state, and a late answer for an old track is dropped", () => {
  const body = fn("updateNowFormat");
  assert.match(body, /\[zone\.zone_id, trackKey, zone\.state === "playing"\]\.join\("\|"\)/);
  assert.match(body, /if \(key === state\.nowFormat\.key\) return;/);
  assert.match(body, /\/api\/roon\/source-format\?zone_id=\$\{encodeURIComponent\(zone\.zone_id\)\}/);
  assert.match(body, /if \(state\.nowFormat\.key !== key \|\| !result\?\.format\) return;/);
  assert.match(app, /updateNowFormat\(zone, state\.nowTrack \|\| nowPlayingTrack\(zone\)\);\n  updateNowSourceQuality\(/);
});

function fakeLyrion({ titles = [], albums = [], albumTracks = {} } = {}) {
  const calls = [];
  return { calls, client: { rpc: async (player, command) => {
    calls.push(command.slice(0, 4));
    if (command[0] === "albums") return { albums_loop: albums };
    if (String(command[3]).startsWith("album_id:")) return { titles_loop: albumTracks[command[3].slice(9)] || [] };
    return { titles_loop: titles };
  } } };
}
const wholeAlbum = { title: "Paper Moons", artist: "The Lanterns", album: "Night Ferries", lengthSeconds: 4731 };
const wholeAlbumFile = { id: "501", title: "Paper Moons", artist: "The Lanterns", album: "Night Ferries", duration: 4731.013, samplerate: "44100", samplesize: "16", type: "flc" };

test("a Roon track the Lyrion title search leaves out is still found through its album, so it gets a waveform", async () => {
  const lms = fakeLyrion({
    titles: [{ id: "9", title: "Paper Moons", artist: "June Harbor", album: "Other", duration: 200, samplerate: "44100" }],
    albums: [{ id: 70, album: "Night Ferries", artist: "Someone Else" }, { id: 71, album: "Night Ferries", artist: "The Lanterns" }, { id: 72, album: "Night Ferries Live", artist: "The Lanterns" }],
    albumTracks: { 70: [], 71: [wholeAlbumFile], 72: [] }
  });
  const rows = await lyrionLibraryRows(lms.client)(wholeAlbum);
  assert.equal(libraryTrackId(wholeAlbum, rows), "501");
  assert.deepEqual(lms.calls, [
    ["titles", 0, 50, "search:Paper Moons"],
    ["albums", 0, 20, "search:Night Ferries"],
    ["titles", 0, 200, "album_id:71"]
  ]);
});

test("the album lookup is skipped when the title search already finds the file, and brackets are dropped from the search", async () => {
  const lms = fakeLyrion({ titles: [wholeAlbumFile] });
  const rows = await lyrionLibraryRows(lms.client)({ ...wholeAlbum, title: "Paper Moons [Remastered]" });
  assert.equal(libraryTrackId(wholeAlbum, rows), "501");
  assert.deepEqual(lms.calls, [["titles", 0, 50, "search:Paper Moons"]]);
});

test("a Roon track whose file credits a different track artist is still found through its album, when the album artist matches", async () => {
  const track = { title: "Tha", artist: "Aphex Twin", album: "Selected Ambient Works 85-92", lengthSeconds: 547 };
  const file = { id: "209084", title: "Tha", artist: "Richard David James", album: "Selected Ambient Works 85-92", duration: 547.106, samplerate: "44100", samplesize: "16", type: "flc" };
  const lms = fakeLyrion({
    titles: [{ id: "9", title: "Thank You", artist: "Someone", album: "Other", duration: 200, samplerate: "44100" }],
    albums: [{ id: 14339, album: "Selected Ambient Works 85-92", artist: "Aphex Twin" }],
    albumTracks: { 14339: [file] }
  });
  const rows = await lyrionLibraryRows(lms.client)(track);
  assert.equal(libraryTrackId(track, rows), "209084");
  assert.equal(libraryTrackId(track, [file]), "", "a title-search row with another artist is not trusted on its own");
});

test("the Roon waveform route never names Lyrion", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "src", "server.js"), "utf8");
  const route = server.slice(server.indexOf('pathname === "/api/roon/waveform"'), server.indexOf('pathname === "/api/roon/source-format"'));
  const module = fs.readFileSync(path.join(__dirname, "..", "src", "roonWaveform.js"), "utf8");
  assert.doesNotMatch(route, /Lyrion|LMS/);
  assert.doesNotMatch(module.match(/const NOTHING_PLAYING = .*\n.*\n/)[0], /Lyrion|LMS|library/i);
});

test("a Roon path tells the TV the rate reaching the device only when Roon converts nothing on the way: the file's own rate, DSD marked, and nothing once a rate or DSD/PCM conversion step is in the path", async () => {
  const src = dmpPath.steps[0], tail = dmpPath.steps.slice(1);
  const rateOf = async (steps) => (await harness({ path: { ...dmpPath, steps } }).resolve("z-DMP-A10")).deviceRate;
  assert.deepEqual(await rateOf([{ ...src, SampleRate: 96000, BitsPerSample: 24 }, ...tail]), { rate: 96000, dsd: false });
  assert.deepEqual(await rateOf([{ ...src, Format: "Dsf", SampleRate: 5644800, BitsPerSample: 1 }, ...tail]), { rate: 5644800, dsd: true });
  assert.deepEqual(await rateOf([src, { step: "Volume", quality: "enhanced" }, ...tail]), { rate: 44100, dsd: false });
  for (const step of ["SampleRateConversion", "DsdToPcm", "PcmToDsd"]) assert.equal(await rateOf([src, { step, quality: "enhanced" }, ...tail]), undefined, step);
});
