"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { dacFor, reachable, NAA_PORT, SAFE_START_DB } = require("./hqplayerProfiles");

const JUMP_DB = 6;
const MAX_CORRECTIONS = 3;

function readSaved(file) {
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

function createHqplayerDacs({ hosts, dacs, control, profiles, roonOutputs, setRoonVolume, file, probe = reachable, log = console.log,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), clock = Date.now, pollMs = 250, watchMs = 30000, startMs = 60000 }) {
  const saved = readSaved(file), seen = new Map(), watching = new Set();
  const memory = (host) => (saved[host] ||= { dac: "", profiles: {}, volumes: {} });
  const view = (host) => { if (!seen.has(host)) seen.set(host, { on: null, stable: false, volume: null, tried: "" }); return seen.get(host); };
  const labelOf = (name) => dacFor(name, dacs)?.label || "";
  const targetFor = (host, label) => memory(host).volumes[label] ?? SAFE_START_DB;

  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(saved));
    fs.renameSync(`${file}.tmp`, file);
  }

  function remember(host, kind, label, value) {
    if (memory(host)[kind][label] === value) return;
    memory(host)[kind][label] = value;
    save();
  }

  async function setRoon(host, db) {
    for (const output of roonOutputs(host)) {
      if (output.volume?.type !== "db" || typeof output.volume.value !== "number") continue;
      await setRoonVolume(output.output_id, Math.max(output.volume.min ?? db, Math.min(output.volume.max ?? db, db)));
    }
  }

  async function watch(host, label) {
    if (watching.has(host)) return;
    watching.add(host);
    try {
      let wanted = targetFor(host, label), last = null, corrections = 0, end = clock() + startMs;
      for (;;) {
        if (clock() >= end || profiles.switching(host)) break;
        const now = await control.state(host);
        if (last !== null && now && now.state !== 2) return;
        if (now?.state === 2 && now.volume !== null) {
          if (last === null) end = clock() + watchMs;
          const moved = last === null ? now.volume !== wanted : Math.abs(now.volume - last) > JUMP_DB;
          const alone = view(host).on === label;
          if (moved && now.volume !== wanted && corrections < MAX_CORRECTIONS && (now.volume > wanted || alone)) {
            corrections += 1;
            await control.setVolume(host, wanted);
            await setRoon(host, wanted).catch((error) => log(`HQPlayer volume for ${label}: Roon did not take it (${error.message})`));
            log(`HQPlayer volume for ${label}: ${now.volume} dB set to ${wanted} dB`);
          } else {
            wanted = now.volume;
          }
          last = wanted;
        }
        await sleep(pollMs);
      }
      if (last === null || profiles.switching(host)) return;
      memory(host).dac = label;
      memory(host).volumes[label] = last;
      save();
    } finally {
      watching.delete(host);
    }
  }

  async function started(host) {
    if (watching.has(host) || profiles.switching(host)) return;
    const label = labelOf((await control.profiles(host))?.active);
    if (label && memory(host).dac !== label) await watch(host, label);
  }

  async function beforeSwitch(host, name) {
    const label = labelOf(name);
    if (!label || label === memory(host).dac) return;
    const target = targetFor(host, label);
    if (roonOutputs(host).some((output) => output.volume?.value > target)) {
      await setRoon(host, target);
      await sleep(500);
    }
  }

  async function switchTo(host, label, found) {
    const at = view(host), own = found.names.filter((name) => labelOf(name) === label);
    const last = memory(host).profiles[label];
    const name = own.includes(last) ? last : own.length === 1 ? own[0] : "";
    if (!name || at.tried === name) return;
    const dac = dacs.find((item) => item.label === label);
    if (!await probe(dac.host, NAA_PORT)) return;
    at.tried = name;
    try {
      const result = await profiles.load(host, name);
      log(`HQPlayer: ${label} is on, loaded ${name} at ${result.volume} dB`);
    } catch (error) {
      log(`HQPlayer: ${label} is on, but ${name} was not loaded (${error.message})`);
    }
  }

  async function tick(host) {
    if (profiles.switching(host)) return;
    const at = view(host);
    const states = await Promise.all(dacs.map((dac) => probe(dac.host, dac.port)));
    const on = dacs.filter((dac, index) => states[index]).map((dac) => dac.label).join(",");
    at.stable = on === at.on;
    if (!at.stable) at.tried = "";
    at.on = on;
    const [found, now] = await Promise.all([control.profiles(host), control.state(host)]);
    if (!found || !now || profiles.switching(host)) return;
    const label = labelOf(found.active);
    if (label && on.split(",").includes(label)) remember(host, "profiles", label, found.active);
    if (now.state === 2 && label) {
      if (!memory(host).dac) { memory(host).dac = label; save(); }
      if (memory(host).dac !== label) { void watch(host, label); return; }
      if (!watching.has(host) && now.volume !== null && now.volume === at.volume) remember(host, "volumes", label, now.volume);
      at.volume = now.volume;
      return;
    }
    at.volume = null;
    if (at.stable && on && !on.includes(",") && label && label !== on) await switchTo(host, on, found);
  }

  return {
    started, beforeSwitch, tick,
    start(everyMs = 10000) {
      let busy = false;
      const timer = setInterval(async () => {
        if (busy) return;
        busy = true;
        for (const host of hosts) await tick(host).catch((error) => log(`HQPlayer DAC check failed (${error.message})`));
        busy = false;
      }, everyMs);
      timer.unref?.();
      return timer;
    }
  };
}

module.exports = { createHqplayerDacs };
