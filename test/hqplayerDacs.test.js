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

function rig(t, used) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hqp-dacs-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "data", "dacs.json");
  if (used) { fs.mkdirSync(path.dirname(file)); fs.writeFileSync(file, JSON.stringify({ [HOST]: { profiles: used } })); }
  const hq = { state: 0, active: "A8 One", names: ["A10 One", "A10 Two", "A8 One"], on: ["192.0.2.8"], naa: true, loads: [] };
  const dacs = createHqplayerDacs({ hosts: [HOST], dacs: parseDacs("A10=192.0.2.10:9529,A8=192.0.2.8:9529"), file, log: () => {},
    control: { profiles: async () => ({ active: hq.active, names: hq.names }), state: async () => ({ state: hq.state }) },
    profiles: { switching: () => false, load: async (host, name) => { hq.loads.push(name); if (hq.refuses) throw new Error("no"); hq.active = name; } },
    probe: async (host, port) => (port === 43210 ? hq.naa : hq.on.includes(host)) });
  return { hq, tick: () => dacs.tick(HOST), memory: () => JSON.parse(fs.readFileSync(file, "utf8")) };
}

test("the last profile used with each DAC that is on is remembered, and nothing else", async (t) => {
  const { hq, tick, memory } = rig(t);
  await tick();
  Object.assign(hq, { active: "A10 One", on: ["192.0.2.10"] });
  await tick();
  hq.active = "A10 Two"; hq.on = [];
  await tick();
  assert.deepEqual(memory(), { [HOST]: { profiles: { A8: "A8 One", A10: "A10 One" } } });
});

test("turning on the other DAC loads the last profile used with it, once it is the only one on for two checks and takes audio", async (t) => {
  const { hq, tick } = rig(t, { A10: "A10 Two", A8: "A8 One" });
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
  const { hq, tick } = rig(t, { A10: "Deleted" });
  hq.on = ["192.0.2.10"]; hq.state = 2; hq.names = ["A10 Two", "A8 One"];
  await tick(); await tick();
  assert.deepEqual(hq.loads, []);
  hq.state = 0; hq.on = [];
  await tick(); await tick();
  assert.deepEqual(hq.loads, []);
  hq.on = ["192.0.2.10"]; hq.names = ["A10 One", "A10 Two", "A8 One"];
  await tick(); await tick();
  assert.deepEqual(hq.loads, []);
  hq.names = ["A10 Two", "A8 One"];
  await tick();
  assert.deepEqual(hq.loads, ["A10 Two"]);
});

test("a refused load is not repeated until the DACs that are on change", async (t) => {
  const { hq, tick } = rig(t, { A10: "A10 Two" });
  hq.refuses = true; hq.on = ["192.0.2.10"];
  for (let i = 0; i < 5; i += 1) await tick();
  assert.equal(hq.loads.length, 1);
  hq.on = []; await tick();
  hq.on = ["192.0.2.10"]; await tick(); await tick();
  assert.equal(hq.loads.length, 2);
});

test("following the DAC is off unless asked for", () => {
  assert.match(read("src/config.js"), /followDac: \/\^\(1\|true\|yes\)\$\/i\.test\(process\.env\.HQPLAYER_FOLLOW_DAC \|\| ""\)/);
  assert.match(read(".env.example"), /\nHQPLAYER_FOLLOW_DAC=\n/);
  assert.match(read("src/server.js"), /if \(config\.hqplayerProfiles\.followDac && hqplayerDacList\.length > 1\) \{\s*createHqplayerDacs/);
});
