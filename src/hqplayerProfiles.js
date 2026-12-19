"use strict";
const crypto = require("node:crypto");
const net = require("node:net");

const WEB_PORT = 8088;
const NAA_PORT = 43210;
const LOUDEST_START_DB = -30;
const SAFE_START_DB = -45;

const fail = (statusCode, message, code = "") => Object.assign(new Error(message), { statusCode, code });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseDacs(text = "") {
  const dacs = [];
  for (const entry of String(text).split(",")) {
    const found = entry.trim().match(/^([^=]+)=([A-Za-z0-9.-]+)(?::(\d{1,5}))?$/);
    if (found && found[1].trim()) dacs.push({ label: found[1].trim(), host: found[2], port: Number(found[3] || NAA_PORT) });
  }
  return dacs;
}

function dacFor(name, dacs) {
  const words = (text) => ` ${String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const matches = dacs.filter((dac) => words(name).includes(words(dac.label)));
  return matches.length === 1 ? matches[0] : null;
}

function digestHeader(challenge, { user, password, method, uri, cnonce = crypto.randomBytes(8).toString("hex") }) {
  const field = (name) => String(challenge).match(new RegExp(`\\b${name}="?([^",]+)"?`, "i"))?.[1] || "";
  const realm = field("realm"), nonce = field("nonce"), opaque = field("opaque"), nc = "00000001";
  if (!/^digest\b/i.test(String(challenge).trim()) || !nonce) return "";
  const algorithm = field("algorithm") || "MD5";
  const kind = { MD5: "md5", "SHA-256": "sha256" }[algorithm.toUpperCase()];
  if (!kind) return "";
  const hash = (value) => crypto.createHash(kind).update(value).digest("hex");
  const response = hash([hash(`${user}:${realm}:${password}`), nonce, nc, cnonce, "auth", hash(`${method}:${uri}`)].join(":"));
  const name = user.replace(/["\\]/g, "\\$&");
  return `Digest username="${name}", realm="${realm}", nonce="${nonce}", uri="${uri}", algorithm=${algorithm}, response="${response}", qop=auth, nc=${nc}, cnonce="${cnonce}"${opaque ? `, opaque="${opaque}"` : ""}`;
}

function reachable(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const finish = (value) => { socket.destroy(); resolve(value); };
    socket.setTimeout(timeoutMs, () => finish(false));
    socket.on("connect", () => finish(true));
    socket.on("error", () => finish(false));
  });
}

function createHqplayerProfiles({ control, user = "", password = "", dacs = [], request = fetch, probe = reachable, sleep = wait, clock = Date.now,
  beforeSwitch = async () => {}, loadMs = 20000, settleMs = 4000, pollMs = 300 }) {
  const switching = new Set(), probes = new Map();
  const canSwitch = Boolean(user && password);

  async function dacState(name) {
    const dac = dacFor(name, dacs);
    if (!dac) return "unknown";
    const key = `${dac.host}:${dac.port}`, seen = probes.get(key);
    if (seen && clock() - seen.at < 5000) return seen.value;
    const value = probe(dac.host, dac.port).then((on) => (on ? "on" : "off"));
    probes.set(key, { at: clock(), value });
    return value;
  }

  async function list(host) {
    const [found, state] = await Promise.all([host ? control.profiles(host) : null, host ? control.state(host) : null]);
    if (!found || !found.names.length) return { available: false, canSwitch, switching: switching.has(host), playing: null, active: "", profiles: [] };
    const profiles = await Promise.all(found.names.map(async (name) => ({ name, active: name === found.active, dac: await dacState(name) })));
    return { available: true, canSwitch, switching: switching.has(host), playing: state ? state.state === 2 : null, active: found.active, profiles };
  }

  async function post(host, name) {
    const uri = "/config/profile/load", url = `http://${host.includes(":") ? `[${host}]` : host}:${WEB_PORT}${uri}`;
    const send = (authorization) => request(url, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/x-www-form-urlencoded", ...(authorization ? { authorization } : {}) }, body: new URLSearchParams({ profile: name }).toString() });
    let response;
    try {
      response = await send("");
      if (response.status === 401) {
        const header = digestHeader(response.headers.get("www-authenticate"), { user, password, method: "POST", uri });
        if (!header) throw fail(502, "HQPlayer asked for a sign-in Rabbit Hole does not support.");
        response = await send(header);
      }
    } catch (error) {
      throw error.statusCode ? error : fail(502, "HQPlayer's web interface did not answer.");
    }
    if (response.status === 401 || response.status === 403) throw fail(502, "HQPlayer rejected the saved login. Check HQPLAYER_USER and HQPLAYER_PASSWORD.");
    if (response.status >= 400) throw fail(502, `HQPlayer refused to load the profile (HTTP ${response.status}).`);
  }

  async function until(check, ms) {
    const end = clock() + ms;
    for (;;) {
      const value = await check();
      if (value) return value;
      if (clock() >= end) return null;
      await sleep(pollMs);
    }
  }

  async function guardVolume(host) {
    const end = clock() + settleMs;
    let lowered = false, last = null;
    for (;;) {
      last = await control.state(host);
      if (last && last.volume !== null && last.volume > LOUDEST_START_DB) {
        lowered = true;
        await control.setVolume(host, SAFE_START_DB);
        last = await control.state(host);
      }
      if (clock() >= end) break;
      await sleep(pollMs);
    }
    if (!last || last.volume === null) throw fail(502, "The profile loaded, but HQPlayer's volume could not be read. Check it before you press play.");
    if (last.volume > LOUDEST_START_DB) throw fail(502, `The profile loaded at ${last.volume} dB and Rabbit Hole could not turn it down. Lower it before you press play.`);
    return { volume: last.volume, lowered };
  }

  async function load(host, name, { stopPlayback = false } = {}) {
    if (!host) throw fail(404, "This room does not play through HQPlayer.");
    if (!canSwitch) throw fail(409, "Add HQPlayer's web login to Rabbit Hole's settings to switch profiles.");
    if (switching.has(host)) throw fail(409, "HQPlayer is already switching profiles.");
    switching.add(host);
    try {
      const [found, state] = await Promise.all([control.profiles(host), control.state(host)]);
      if (!found || !state) throw fail(502, "HQPlayer did not answer.");
      if (!found.names.includes(name)) throw fail(404, "HQPlayer no longer has that profile.");
      if (found.active === name) return { active: name, changed: false, volume: state.volume, lowered: false };
      if (await dacState(name) === "off") throw fail(409, "The DAC for that profile is off.");
      if (state.state === 2 && !stopPlayback) throw fail(409, "Music is playing. Switching profiles stops it.", "playing");
      if (state.state !== 0) {
        await beforeSwitch(host, name);
        await control.stop(host);
        if (!await until(async () => (await control.state(host))?.state === 0, 5000)) throw fail(502, "HQPlayer did not stop, so the profile was not changed.");
      }
      await post(host, name);
      if (!await until(async () => (await control.profiles(host))?.active === name, loadMs)) throw fail(502, "HQPlayer did not confirm the new profile.");
      return { active: name, changed: true, ...await guardVolume(host) };
    } finally {
      switching.delete(host);
    }
  }

  return { list, load, switching: (host) => switching.has(host) };
}

function createHqplayerProfilesApi({ profiles, hostFor, readJson, sendJson }) {
  return async (req, res, url) => {
    if (req.method === "GET" && url.pathname === "/api/hqplayer/profiles") {
      const host = await hostFor({ zone: url.searchParams.get("zone") || "", playerId: url.searchParams.get("playerId") || "" });
      sendJson(res, 200, await profiles.list(host));
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/hqplayer/profile") {
      try {
        if (!/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) throw fail(415, "Send JSON.");
        const body = await readJson(req);
        const host = await hostFor({ zone: String(body.zone || ""), playerId: String(body.playerId || "") });
        sendJson(res, 200, await profiles.load(host, String(body.name || ""), { stopPlayback: body.stopPlayback === true }));
      } catch (error) {
        sendJson(res, error.statusCode || 500, { error: error.message, code: error.code || "" });
      }
      return true;
    }
    return false;
  };
}

module.exports = { reachable, NAA_PORT, SAFE_START_DB, parseDacs, dacFor, digestHeader, createHqplayerProfiles, createHqplayerProfilesApi };
