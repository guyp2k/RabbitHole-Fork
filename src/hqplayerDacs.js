"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { dacFor, reachable, NAA_PORT } = require("./hqplayerProfiles");

function readSaved(file) {
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

function createHqplayerDacs({ hosts, dacs, control, profiles, file, probe = reachable, log = console.log }) {
  const saved = readSaved(file), seen = new Map();
  const lastUsed = (host) => (saved[host] ||= { profiles: {} }).profiles;
  const view = (host) => { if (!seen.has(host)) seen.set(host, { on: null, tried: "" }); return seen.get(host); };
  const labelOf = (name) => dacFor(name, dacs)?.label || "";

  function remember(host, label, name) {
    if (lastUsed(host)[label] === name) return;
    lastUsed(host)[label] = name;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(saved));
    fs.renameSync(`${file}.tmp`, file);
  }

  async function switchTo(host, label, found) {
    const at = view(host), own = found.names.filter((name) => labelOf(name) === label);
    const last = lastUsed(host)[label];
    const name = own.includes(last) ? last : own.length === 1 ? own[0] : "";
    if (!name || at.tried === name) return;
    const dac = dacs.find((item) => item.label === label);
    if (!await probe(dac.host, NAA_PORT)) return;
    at.tried = name;
    try {
      await profiles.load(host, name);
      log(`HQPlayer: ${label} is on, loaded ${name}`);
    } catch (error) {
      log(`HQPlayer: ${label} is on, but ${name} was not loaded (${error.message})`);
    }
  }

  async function tick(host) {
    if (profiles.switching(host)) return;
    const at = view(host);
    const states = await Promise.all(dacs.map((dac) => probe(dac.host, dac.port)));
    const on = dacs.filter((dac, index) => states[index]).map((dac) => dac.label).join(",");
    const stable = on === at.on;
    if (!stable) at.tried = "";
    at.on = on;
    const [found, now] = await Promise.all([control.profiles(host), control.state(host)]);
    if (!found || !now || profiles.switching(host)) return;
    const label = labelOf(found.active);
    if (label && on.split(",").includes(label)) remember(host, label, found.active);
    if (now.state !== 2 && stable && on && !on.includes(",") && label && label !== on) await switchTo(host, on, found);
  }

  return {
    tick,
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
