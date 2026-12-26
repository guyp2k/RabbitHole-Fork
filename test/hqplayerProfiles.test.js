"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { createHqplayerControl, parseHqplayerProfiles, parseHqplayerState } = require("../src/hqplayerControl");
const { parseDacs, dacFor, digestHeader, createHqplayerProfiles, createHqplayerProfilesApi } = require("../src/hqplayerProfiles");
const { LyrionClient } = require("../src/lyrionClient");
const ui = require("../public/hqplayerProfileModel");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

const LIST = '<?xml version="1.0"?><ConfigurationList active="A10 One" result="OK"><ConfigurationItem name="A10 One"/><ConfigurationItem name="A10 R&amp;B"/><ConfigurationItem name="DMP-A8-G2 One"/></ConfigurationList>';

function fakeHqplayer({ state = 0, ignoresStop = false, ignoresLoad = false } = {}) {
  let now = 0;
  const hq = { state, active: "A10 One", calls: [], names: ["A10 One", "A10 Two", "A8 One"] };
  const control = {
    profiles: async () => ({ active: hq.active, names: hq.names }),
    state: async () => ({ state: hq.state }),
    stop: async () => { hq.calls.push("stop"); if (!ignoresStop) hq.state = 0; }
  };
  const challenge = 'Digest realm="com.signalyst.hqplayer.embedded", qop="auth", algorithm=MD5, nonce="n1", opaque="o1", charset=UTF-8';
  const md5 = (value) => crypto.createHash("md5").update(value).digest("hex");
  const request = async (url, options) => {
    const header = options.headers.authorization || "", field = (name) => header.match(new RegExp(`\\b${name}="?([^",]+)`))?.[1];
    const expected = md5([md5("listener:com.signalyst.hqplayer.embedded:secret"), "n1", field("nc"), field("cnonce"), "auth", md5("POST:/config/profile/load")].join(":"));
    if (!header || field("response") !== expected) return new Response("", { status: 401, headers: { "www-authenticate": challenge } });
    const name = new URLSearchParams(options.body).get("profile");
    hq.calls.push(`load ${url} ${name}`);
    if (!ignoresLoad) hq.active = name;
    return new Response("<html></html>", { status: 200 });
  };
  const make = (options = {}) => createHqplayerProfiles({ control, request, user: "listener", password: "secret", dacs: parseDacs("A10=192.0.2.10,A8=192.0.2.8:9529"),
    probe: async (host) => host === "192.0.2.10", clock: () => now, sleep: async (ms) => { now += ms; }, ...options });
  return { hq, make };
}

test("profiles and the playing state are read from HQPlayer's control port, with names unescaped", async () => {
  assert.deepEqual(parseHqplayerProfiles(LIST), { active: "A10 One", names: ["A10 One", "A10 R&B", "DMP-A8-G2 One"] });
  assert.equal(parseHqplayerProfiles(""), null);
  assert.equal(parseHqplayerProfiles('<ConfigurationList result="Error">no</ConfigurationList>'), null);
  assert.deepEqual(parseHqplayerState('<State state="2" volume="-35.000"/>'), { state: 2 });
  assert.deepEqual(parseHqplayerState('<State state="0"/>'), { state: 0 });
  assert.equal(parseHqplayerState("<State/>"), null);
  const sent = [];
  const connect = () => { const socket = new EventEmitter(); Object.assign(socket, { setTimeout() {}, destroy() {}, write(text) { sent.push(text); const half = LIST.indexOf("R&amp"); queueMicrotask(() => { socket.emit("data", Buffer.from(LIST.slice(0, half))); socket.emit("data", Buffer.from(LIST.slice(half))); }); } }); queueMicrotask(() => socket.emit("connect")); return socket; };
  assert.equal((await createHqplayerControl({ connect }).profiles("192.0.2.1")).names.length, 3);
  assert.match(sent[0], /<ConfigurationList\/>/);
});

test("a profile belongs to the one DAC whose label is a whole word in its name", () => {
  const dacs = parseDacs("A10=192.0.2.10, A8=192.0.2.8:9529, bad, x=http://no/");
  assert.deepEqual(dacs, [{ label: "A10", host: "192.0.2.10", port: 43210 }, { label: "A8", host: "192.0.2.8", port: 9529 }]);
  assert.equal(dacFor("ES DMP-A8-G2 DSD512", dacs).label, "A8");
  assert.equal(dacFor("A10 MGa", dacs).label, "A10");
  assert.equal(dacFor("A100 MGa", dacs), null);
  assert.equal(dacFor("A10 and A8", dacs), null);
});

test("the list says which profile is active, which DAC is off, and stays unknown for a DAC nobody named", async () => {
  const { hq, make } = fakeHqplayer({ state: 2 });
  hq.names = [...hq.names, "Headphones"];
  const list = await make().list("192.0.2.1");
  assert.deepEqual(list.profiles, [{ name: "A10 One", active: true, dac: "on" }, { name: "A10 Two", active: false, dac: "on" }, { name: "A8 One", active: false, dac: "off" }, { name: "Headphones", active: false, dac: "unknown" }]);
  assert.equal(list.playing, true);
  assert.equal((await make().list("")).available, false);
});

test("a switch signs in, loads the profile and is only reported once HQPlayer names it active", async () => {
  const { hq, make } = fakeHqplayer();
  assert.deepEqual(await make().load("192.0.2.1", "A10 Two"), { active: "A10 Two", changed: true });
  assert.deepEqual(hq.calls, ["load http://192.0.2.1:8088/config/profile/load A10 Two"]);
  await assert.rejects(fakeHqplayer({ ignoresLoad: true }).make().load("192.0.2.1", "A10 Two"), /did not confirm/);
  await assert.rejects(fakeHqplayer().make({ password: "wrong" }).load("192.0.2.1", "A10 Two"), /rejected the saved login/);
});

test("profiles and automatic switching never send a volume, to HQPlayer or to Roon", async () => {
  for (const file of ["src/hqplayerProfiles.js", "src/hqplayerDacs.js", "src/hqplayerControl.js", "public/hqplayerProfileModel.js", "public/hqplayerProfiles.js"]) assert.doesNotMatch(read(file), /volume/i, file);
  const server = read("src/server.js");
  assert.deepEqual(server.match(/changeVolume\([^,]*/g), ["changeVolume(body.outputId"]);
  const sent = [];
  const connect = () => { const socket = new EventEmitter(); Object.assign(socket, { setTimeout() {}, destroy() {}, write(text) { sent.push(text); queueMicrotask(() => socket.emit("data", Buffer.from(text.includes("ConfigurationList") ? LIST : text.includes("<Stop") ? '<Stop result="OK"/>' : '<State state="0"/>'))); } }); queueMicrotask(() => socket.emit("connect")); return socket; };
  const control = createHqplayerControl({ connect });
  await control.profiles("192.0.2.1"); await control.state("192.0.2.1"); await control.stop("192.0.2.1");
  assert.equal(sent.length, 3);
  assert.doesNotMatch(sent.join(), /volume/i);
});

test("playing music is never stopped without the caller saying so, and nothing loads if it will not stop", async () => {
  const { hq, make } = fakeHqplayer({ state: 2 });
  await assert.rejects(make().load("192.0.2.1", "A10 Two"), (error) => error.code === "playing" && error.statusCode === 409);
  assert.deepEqual(hq.calls, []);
  await make().load("192.0.2.1", "A10 Two", { stopPlayback: true });
  assert.deepEqual(hq.calls.map((call) => call.split(" ")[0]), ["stop", "load"]);
  const stuck = fakeHqplayer({ state: 2, ignoresStop: true });
  await assert.rejects(stuck.make().load("192.0.2.1", "A10 Two", { stopPlayback: true }), /did not stop/);
  assert.deepEqual(stuck.hq.calls, ["stop"]);
});

test("a switch is refused for an off DAC, an unknown profile, a missing login, or while another switch runs", async () => {
  const { hq, make } = fakeHqplayer();
  await assert.rejects(make().load("192.0.2.1", "A8 One"), /DAC for that profile is off/);
  await assert.rejects(make().load("192.0.2.1", "Gone"), /no longer has/);
  await assert.rejects(make({ password: "" }).load("192.0.2.1", "A10 Two"), /web login/);
  await assert.rejects(make().load("", "A10 Two"), /does not play through HQPlayer/);
  assert.deepEqual(await make().load("192.0.2.1", "A10 One"), { active: "A10 One", changed: false });
  assert.deepEqual(hq.calls, []);
  const shared = make(), first = shared.load("192.0.2.1", "A10 Two");
  await assert.rejects(shared.load("192.0.2.1", "A10 Two"), /already switching/);
  await first;
});

test("an unsupported sign-in challenge yields no header instead of a wrong one", () => {
  const login = { user: "listener", password: "secret", method: "POST", uri: "/x" };
  assert.equal(digestHeader('Basic realm="x"', login), "");
  assert.equal(digestHeader('Digest realm="x", nonce="n", algorithm=SHA-512-256', login), "");
  assert.match(digestHeader('Digest realm="x", nonce="n", algorithm=SHA-256', login), /response="[0-9a-f]{64}"/);
});

test("the API finds HQPlayer from a Roon zone or a Lyrion player, never from an address the browser sends", async () => {
  const sent = [], asked = [], loads = [];
  const api = createHqplayerProfilesApi({ hostFor: async (target) => { asked.push(target); return "192.0.2.1"; }, readJson: async (req) => req.body, sendJson: (res, status, body) => sent.push([status, body]),
    profiles: { list: async (host) => ({ host }), load: async (...args) => { loads.push(args); throw Object.assign(new Error("Music is playing."), { statusCode: 409, code: "playing" }); } } });
  const at = (text) => new URL(`http://rh.example${text}`), headers = { "content-type": "application/json" };
  assert.equal(await api({ method: "GET", headers: {} }, {}, at("/api/hqplayer/profiles?playerId=p1&host=evil")), true);
  await api({ method: "POST", headers, body: { zone: "Study", host: "evil", name: "A10 Two", stopPlayback: "yes" } }, {}, at("/api/hqplayer/profile"));
  assert.deepEqual(asked, [{ zone: "", playerId: "p1" }, { zone: "Study", playerId: "" }]);
  assert.deepEqual(loads, [["192.0.2.1", "A10 Two", { stopPlayback: false }]]);
  assert.deepEqual(sent[1], [409, { error: "Music is playing.", code: "playing" }]);
  await api({ method: "POST", headers: { "content-type": "text/plain" }, body: {} }, {}, at("/api/hqplayer/profile"));
  assert.equal(sent[2][0], 415);
  assert.equal(loads.length, 1);
  assert.equal(await api({ method: "GET", headers: {} }, {}, at("/api/hqplayer/other")), false);
});

test("a Lyrion player only resolves to HQPlayer when it is the HQPlayer bridge", async () => {
  const client = new LyrionClient({ baseUrl: "http://lms.example:9000" });
  client.rpc = async (player, command) => command[0] === "serverstatus" ? { players_loop: [{ playerid: "p1", connected: 1, model: "hqplayer", ip: "127.0.0.1:0" }, { playerid: "p2", connected: 1, model: "squeezelite", ip: "192.0.2.5:1" }] } : { _p2: "192.0.2.1" };
  assert.equal(await client.hqplayerHostOf("p1"), "192.0.2.1");
  assert.equal(await client.hqplayerHostOf("p2"), "");
});

test("the picker marks the active profile, greys an off DAC, and cannot switch without a login", () => {
  const data = { available: true, canSwitch: true, switching: false, profiles: [{ name: "A8 One", active: false, dac: "off" }, { name: "A10 One", active: true, dac: "on" }, { name: "Other", active: false, dac: "unknown" }] };
  assert.deepEqual(ui.rows(data).map((row) => [row.status, row.disabled]), [["DAC Off", true], ["✓ Active", false], ["", false]]);
  assert.equal(ui.menu(data).focus, 1);
  assert.ok(ui.rows({ ...data, canSwitch: false }).every((row) => row.disabled));
  assert.match(ui.note({ ...data, canSwitch: false }), /Add HQPlayer's login/);
  assert.deepEqual(ui.rows(null), []);
  assert.deepEqual(ui.confirmMenu("A10 Two").actions.map((action) => [action.label, !!action.call.stopPlayback]), [["Keep Playing", false], ["Switch To A10 Two", true]]);
});

test("the login stays on the server and its settings are documented empty", () => {
  for (const name of ["HQPLAYER_USER", "HQPLAYER_PASSWORD", "HQPLAYER_DACS"]) {
    assert.match(read("src/config.js"), new RegExp(`process\\.env\\.${name} \\|\\| ""`));
    assert.match(read(".env.example"), new RegExp(`\\n${name}=\\n`));
  }
  for (const file of fs.readdirSync(path.join(__dirname, "../public")).filter((name) => name.endsWith(".js"))) assert.doesNotMatch(read(`public/${file}`), /HQPLAYER_PASSWORD/);
});

test("on the TV the profile button is the signal chain's HQPlayer chip, so the top bar keeps its room for the weather and time", () => {
  const page = read("public/tv.js"), html = read("public/tv.html");
  assert.doesNotMatch(html.slice(0, html.indexOf('id="tvNowView"')), /tvProfile/);
  assert.match(page, /if \(choosable && part === "HQPlayer" && index >= shown\.length - 2\) \{ nodes\.push\(profileChip\); return; \}/);
  assert.match(page, /if \(!card \|\| \(!card\.title && !choosable\)\) \{ box\.hidden = true; return; \}/);
  assert.match(page, /state\.system === "roon" \? \{ zone: state\.card\.room \} : \{ playerId: state\.card\.id \}/);
});

test("every screen asks before stopping music, because only the confirmed choice sends stopPlayback", () => {
  assert.match(read("public/tvBrowse.js"), /if \(error\.code === "playing"\) \{ app\.say\(""\); return openMenu\(window\.hqplayerProfileModel\.confirmMenu\(call\.name\), returnTo\); \}/);
  const web = read("public/hqplayerProfiles.js");
  assert.match(web, /async function choose\(name, stopPlayback = false\)/);
  assert.equal(web.match(/choose\([^)]*, true\)/g).length, 1);
  assert.match(web, /button\("hqpProfileChoice", `Switch To \$\{name\}`, \(\) => void choose\(name, true\)\)/);
});

test("a long room name gives up its own width before it pushes the weather into the clock", () => {
  const css = read("public/tv.css");
  assert.match(css, /\.tvRoom \{[^}]*flex: 0 1 auto; min-width: 6em; max-width: 24vw;/);
  assert.match(css, /\.tvWeather \{[^}]*flex: 0 0 auto; \}/);
});

test("the zone's chip in the TV's signal chain opens the HQPlayer pages, only inside the TV app and only when HQPlayer is in the chain", () => {
  const links = [{ id: "hqplayer", label: "Web Interface", url: "http://192.0.2.1:8088/" }, { id: "hqptuner", label: "HQPTuner", url: "http://192.0.2.3:8090/" }, { id: "hqpweb", label: "HQPweb", url: "http://192.0.2.2:4380/" }, { id: "rouen", label: "Rouen", url: "http://192.0.2.4:3399/" }];
  const menu = require("../public/tvBrowseModel").hqplayerPagesMenu(links);
  assert.deepEqual(menu.actions.map((action) => [action.label, action.call]), [["HQPweb", { kind: "hqplayer-page", url: "http://192.0.2.2:4380/" }], ["Rouen", { kind: "hqplayer-page", url: "http://192.0.2.4:3399/" }], ["HQPTuner", { kind: "hqplayer-page", url: "http://192.0.2.3:8090/" }], ["Web Interface", { kind: "hqplayer-page", url: "http://192.0.2.1:8088/" }]]);
  assert.match(menu.note, /Volume is locked/);
  assert.equal(menu.title, "Links");
  const page = read("public/tv.js"), browse = read("public/tvBrowse.js");
  assert.match(page, /async function refreshPages\(\) \{\s*if \(!window\.RabbitHolePages\) return;/);
  assert.match(page, /\["hqplayer-links", "playback-links"\]\.map\(\(name\) => getJson\(`\/api\/lyrion\/\$\{name\}`\)\)/);
  assert.match(page, /const paged = state\.pages\.length && shown\.includes\("HQPlayer"\) \? shown\.indexOf\(card\.room\) : -1;/);
  assert.match(browse, /if \(call\.kind === "hqplayer-page"\) \{ closeMenu\(\); return window\.RabbitHolePages\.open\(call\.url\); \}/);
});

test("the TV app checks every press on an HQPlayer page against the volume lock before it lands", () => {
  const view = read("android-tv/app/src/main/java/io/github/guyp2k/rabbitholetv/PageView.kt");
  assert.match(view, /"\\"open\\"" -> tap\(pressX, pressY\)/);
  assert.equal(view.match(/tap\(pressX, pressY\)/g).length, 1);
  assert.match(view, /onPageFinished\(view: WebView, finished: String\) \{\s*if \(!failed\) view\.evaluateJavascript\(guard, null\)/);
});
