"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createRoonWaveform, NOT_YET } = require("../src/roonWaveform");

const zone = { zone_id: "z1", display_name: "Den", state: "playing", now_playing: { length: 107, three_line: { line1: "Paper Moons, Pt. 3 [Live]", line2: "The Lanterns", line3: "Night Ferries: Live" } } };
const roonWave = Array.from({ length: 240 }, (_, i) => ((i % 10) + 1) / 10);
const file = { id: "501", title: "Paper Moons Part 3", artist: "The Lanterns", album: "Night Ferries", duration: 107.2, samplerate: "48000" };

function setup({ roon = { zone: "Den", title: "Paper Moons, Pt. 3 [Live]", waveform: roonWave }, enabled = true, rows = [], filePeaks = [0.5, 1] } = {}) {
  const calls = { roon: [], rows: 0, file: [] };
  const deepRoon = { enabled, call: async (name, args) => { calls.roon.push([name, args]); if (roon instanceof Error) throw roon; return roon; } };
  const waveform = createRoonWaveform({
    deepRoon,
    libraryRows: async () => { calls.rows += 1; return rows; },
    filePeaks: async (id) => { calls.file.push(id); return { peaks: filePeaks }; }
  });
  return { waveform, calls };
}

test("a Roon track gets Roon's own waveform for its zone, with no file lookup", async () => {
  const { waveform, calls } = setup();
  assert.deepEqual(await waveform(zone), { peaks: roonWave });
  assert.deepEqual(calls.roon, [["roon_waveform", { zone: "Den", points: 240 }]]);
  assert.equal(calls.rows, 0);
});

test("Roon's waveform for another zone or another track is never drawn", async () => {
  for (const roon of [{ zone: "Den 2", title: "Paper Moons, Pt. 3 [Live]", waveform: roonWave }, { zone: "Den", title: "Next Song", waveform: roonWave }]) {
    const { waveform } = setup({ roon });
    assert.deepEqual(await waveform(zone), { peaks: null, reason: NOT_YET });
  }
});

test("when Roon has no waveform yet, a library file found for the track is used instead", async () => {
  const titleRow = { ...file, title: "Paper Moons, Pt. 3" };
  const { waveform, calls } = setup({ roon: { zone: "Den", title: "Paper Moons, Pt. 3 [Live]", waveform: null }, rows: [titleRow] });
  assert.deepEqual(await waveform(zone), { peaks: [0.5, 1] });
  assert.deepEqual(calls.file, ["501"]);
});

test("Deep Roon being off or failing falls back to the file, and with neither the note names Roon, not Lyrion", async () => {
  for (const options of [{ enabled: false }, { roon: new Error("down") }]) {
    const { waveform, calls } = setup(options);
    const result = await waveform(zone);
    assert.deepEqual(result, { peaks: null, reason: "Roon has not made a waveform for this track yet." });
    assert.equal(calls.rows, 1);
    assert.doesNotMatch(result.reason, /Lyrion|LMS|library/i);
  }
});

test("an all-zero or malformed Roon waveform counts as none", async () => {
  for (const bad of [[0, 0, 0], ["x", 0.5], []]) {
    const { waveform } = setup({ roon: { zone: "Den", title: "Paper Moons, Pt. 3 [Live]", waveform: bad } });
    assert.deepEqual(await waveform(zone), { peaks: null, reason: NOT_YET });
  }
});

test("a zone with nothing playing asks Roon for nothing", async () => {
  const { waveform, calls } = setup();
  assert.deepEqual(await waveform({ zone_id: "z1", display_name: "Den", now_playing: null }), { peaks: null, reason: "Nothing is playing in this zone." });
  assert.equal(calls.roon.length, 0);
});

test("roon_waveform is on Deep Roon's read-only allowlist", () => {
  assert.equal(require("../src/deepRoonClient").READ_TOOLS.has("roon_waveform"), true);
});
