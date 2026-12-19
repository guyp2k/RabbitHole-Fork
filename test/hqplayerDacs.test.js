"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseDacs } = require("../src/hqplayerProfiles");
const { createHqplayerDacs } = require("../src/hqplayerDacs");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const HOST = "192.0.2.1";

function rig(t, saved) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hqp-dacs-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "data", "dacs.json");
  if (saved) { fs.mkdirSync(path.dirname(file)); fs.writeFileSync(file, JSON.stringify({ [HOST]: saved })); }
  let now = 0;
  const hq = { state: 0, volume: -45, active: "A8 One", names: ["A10 One", "A10 Two", "A8 One"], on: ["192.0.2.8"], naa: true, switching: false, loads: [], set: [], roon: [], roonVolume: null, timeline: [], loudest: -Infinity };
  const step = (ms) => {
    now += ms;
    while (hq.timeline.length && hq.timeline[0][0] <= now) hq.timeline.shift()[1]();
  };
  const control = {
    profiles: async () => ({ active: hq.active, names: hq.names }),
    state: async () => ({ state: hq.state, volume: hq.volume }),
    setVolume: async (host, db) => { hq.set.push(db); hq.volume = db; }
  };
  const dacs = createHqplayerDacs({ hosts: [HOST], dacs: parseDacs("A10=192.0.2.10:9529,A8=192.0.2.8:9529"), control, file, log: () => {}, clock: () => now, sleep: async (ms) => step(ms),
    profiles: { switching: () => hq.switching, load: async (host, name) => { hq.loads.push(name); if (hq.refuses) throw new Error("no"); hq.active = name; hq.volume = -45; return { volume: -45 }; } },
    probe: async (host, port) => (port === 43210 ? hq.naa : hq.on.includes(host)),
    roonOutputs: () => [{ output_id: "o1", volume: hq.roonVolume === null ? undefined : { type: "db", min: -60, max: -3, value: hq.roonVolume } }],
    setRoonVolume: async (id, db) => { hq.roon.push(db); hq.roonVolume = db; } });
  return { hq, dacs, tick: () => dacs.tick(HOST), at: (ms, act) => hq.timeline.push([now + ms, act]), memory: () => JSON.parse(fs.readFileSync(file, "utf8"))[HOST] };
}

test("each DAC's last profile and settled volume are remembered while it plays", async (t) => {
  const { hq, tick, memory } = rig(t);
  Object.assign(hq, { state: 2, volume: -3 });
  await tick();
  hq.volume = -5;
  await tick();
  assert.deepEqual(memory().volumes, {});
  await tick();
  assert.deepEqual(memory(), { dac: "A8", profiles: { A8: "A8 One" }, volumes: { A8: -5 } });
});

test("turning on the other DAC loads the last profile used with it, once it is the only one on for two checks and takes audio", async (t) => {
  const { hq, tick } = rig(t, { dac: "A8", profiles: { A10: "A10 Two", A8: "A8 One" }, volumes: { A8: -3, A10: -35 } });
  hq.on = ["192.0.2.10", "192.0.2.8"];
  await tick(); await tick();
  assert.deepEqual(hq.loads, []);
  hq.on = ["192.0.2.10"];
  await tick();
  assert.deepEqual(hq.loads, []);
  hq.naa = false;
  await tick();
  assert.deepEqual(hq.loads, []);
  hq.naa = true;
  await tick(); await tick();
  assert.deepEqual(hq.loads, ["A10 Two"]);
});

test("nothing is loaded while music plays, with every DAC off, or by guessing between two unused profiles", async (t) => {
  const { hq, tick } = rig(t, { dac: "A8", profiles: { A10: "Deleted" }, volumes: { A8: -3 } });
  hq.on = ["192.0.2.10"]; hq.state = 2;
  await tick(); await tick();
  hq.state = 0; hq.on = [];
  await tick(); await tick();
  hq.on = ["192.0.2.10"];
  await tick(); await tick();
  assert.deepEqual(hq.loads, []);
  hq.names = ["A10 Two", "A8 One"];
  await tick();
  assert.deepEqual(hq.loads, ["A10 Two"]);
});

test("a refused load is not repeated until the DACs that are on change", async (t) => {
  const { hq, tick } = rig(t, { dac: "A8", profiles: { A10: "A10 Two" }, volumes: {} });
  hq.refuses = true; hq.on = ["192.0.2.10"];
  for (let i = 0; i < 5; i += 1) await tick();
  assert.equal(hq.loads.length, 1);
  hq.on = []; await tick();
  hq.on = ["192.0.2.10"]; await tick(); await tick();
  assert.equal(hq.loads.length, 2);
});

test("Roon putting the A8's near-full volume back on the A10 is undone within one check, in HQPlayer and in Roon", async (t) => {
  const { hq, dacs, at, memory, tick } = rig(t, { dac: "A8", profiles: {}, volumes: { A8: -3, A10: -35 } });
  Object.assign(hq, { active: "A10 One", on: ["192.0.2.10"] });
  await tick();
  at(1000, () => { hq.state = 2; hq.volume = -45; });
  let loudFor = 0;
  at(9000, () => { hq.volume = -3; hq.roonVolume = -3; });
  at(9250, () => { loudFor = hq.volume; });
  await dacs.started(HOST);
  assert.equal(loudFor, -35);
  assert.equal(hq.volume, -35);
  assert.deepEqual(hq.roon, [-35]);
  assert.deepEqual([memory().dac, memory().volumes.A10, memory().volumes.A8], ["A10", -35, -3]);
});

test("a DAC with no remembered volume starts at -45 dB whatever Roon puts back", async (t) => {
  const { hq, dacs, at, tick } = rig(t, { dac: "A8", profiles: {}, volumes: { A8: -3 } });
  Object.assign(hq, { active: "A10 One", on: ["192.0.2.10"], state: 2 });
  hq.volume = -3;
  hq.state = 0; await tick(); hq.state = 2;
  at(19000, () => { hq.volume = -3; });
  await dacs.started(HOST);
  assert.equal(hq.volume, -45);
  assert.deepEqual(hq.set, [-45, -45]);
});

test("the first play ever seen is held at -45 dB too, because the volume may belong to another DAC", async (t) => {
  const { hq, dacs, at } = rig(t);
  Object.assign(hq, { active: "A10 One", on: ["192.0.2.10"], state: 2 });
  at(1000, () => { hq.volume = -3; });
  await dacs.started(HOST);
  assert.equal(hq.volume, -45);
});

test("the volume is raised to a DAC's own level only when it is the only DAC on", async (t) => {
  const saved = { dac: "A10", profiles: {}, volumes: { A8: -3, A10: -35 } };
  const alone = rig(t, structuredClone(saved));
  await alone.tick();
  Object.assign(alone.hq, { state: 2, volume: -35 });
  await alone.dacs.started(HOST);
  assert.equal(alone.hq.volume, -3);
  const both = rig(t, structuredClone(saved));
  both.hq.on = ["192.0.2.10", "192.0.2.8"];
  await both.tick();
  Object.assign(both.hq, { state: 2, volume: -35 });
  await both.dacs.started(HOST);
  assert.equal(both.hq.volume, -35);
  assert.deepEqual(both.hq.set, []);
});

test("small steps by the listener are kept, and a stop before it settles leaves the check for the next play", async (t) => {
  const { hq, dacs, at, memory, tick } = rig(t, { dac: "A8", profiles: {}, volumes: { A8: -3, A10: -35 } });
  Object.assign(hq, { active: "A10 One", on: ["192.0.2.10"] });
  await tick();
  Object.assign(hq, { state: 2, volume: -35 });
  at(5000, () => { hq.state = 0; });
  await dacs.started(HOST);
  assert.equal(memory().dac, "A8");
  hq.state = 2;
  at(2000, () => { hq.volume = -33; }); at(4000, () => { hq.volume = -31; }); at(19000, () => { hq.volume = -3; });
  await dacs.started(HOST);
  assert.equal(hq.volume, -31);
  assert.deepEqual([memory().dac, memory().volumes.A10], ["A10", -31]);
});

test("switching from a loud DAC while it plays turns Roon down before the new DAC is loaded, and never up", async (t) => {
  const { hq, dacs } = rig(t, { dac: "A8", profiles: {}, volumes: { A8: -3, A10: -35 } });
  hq.roonVolume = -3;
  await dacs.beforeSwitch(HOST, "A8 One");
  assert.deepEqual(hq.roon, []);
  await dacs.beforeSwitch(HOST, "A10 One");
  assert.deepEqual(hq.roon, [-35]);
  hq.roonVolume = -40;
  await dacs.beforeSwitch(HOST, "A10 One");
  assert.deepEqual(hq.roon, [-35]);
});

test("following the DAC is off unless asked for, and a switch runs the volume step before it stops the music", () => {
  assert.match(read("src/config.js"), /followDac: \/\^\(1\|true\|yes\)\$\/i\.test\(process\.env\.HQPLAYER_FOLLOW_DAC \|\| ""\)/);
  assert.match(read(".env.example"), /\nHQPLAYER_FOLLOW_DAC=\n/);
  assert.match(read("src/server.js"), /config\.hqplayerProfiles\.followDac && hqplayerDacList\.length > 1 \? createHqplayerDacs/);
  assert.match(read("src/hqplayerProfiles.js"), /await beforeSwitch\(host, name\);\s*await control\.stop\(host\);/);
});
