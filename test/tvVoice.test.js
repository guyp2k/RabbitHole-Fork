"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createTvVoice, clientAddress } = require("../src/tvVoice");

function client({ tv = true, address = "192.168.60.23", fails = false } = {}) {
  const written = [];
  return { tvPage: tv, tvAddress: address, destroyed: false, writableEnded: false, written, write(chunk) { if (fails) throw new Error("gone"); written.push(chunk); } };
}

test("spoken text goes only to the Rabbit Hole TV page open on the named TV, as a voice event", () => {
  const br = client(), den = client({ address: "192.168.60.66" }), browser = client({ tv: false });
  const clients = new Set([br, den, browser]);
  const result = createTvVoice({ clients }).deliver({ query: "  pink   floyd ", tv: "192.168.60.23" });
  assert.deepEqual(result, { status: 200, body: { query: "pink floyd", tv: "192.168.60.23", action: "search", delivered: 1 } });
  assert.deepEqual(br.written, ['event: voice\ndata: {"query":"pink floyd","action":"search"}\n\n']);
  assert.deepEqual(den.written, []);
  assert.deepEqual(browser.written, []);
});

test("a play request is sent to the TV page as a voice event with action play, and anything else is a search", () => {
  const tv = client();
  const voice = createTvVoice({ clients: new Set([tv]) });
  assert.deepEqual(voice.deliver({ query: "wish you were here", tv: "192.168.60.23", action: "play" }).body, { query: "wish you were here", tv: "192.168.60.23", action: "play", delivered: 1 });
  assert.equal(voice.deliver({ query: "low", tv: "192.168.60.23", action: "delete everything" }).body.action, "search");
  assert.deepEqual(tv.written, ['event: voice\ndata: {"query":"wish you were here","action":"play"}\n\n', 'event: voice\ndata: {"query":"low","action":"search"}\n\n']);
});

test("a TV with no Rabbit Hole page open is reported as not found so the caller can say so", () => {
  const result = createTvVoice({ clients: new Set([client({ address: "192.168.60.66" })]) }).deliver({ query: "low", tv: "192.168.60.23" });
  assert.equal(result.status, 404);
  assert.equal(result.body.error, "No Rabbit Hole TV page is open on 192.168.60.23.");
});

test("blank text or a TV that is not an IPv4 address is refused before anything is sent", () => {
  const tv = client();
  const voice = createTvVoice({ clients: new Set([tv]) });
  assert.equal(voice.deliver({ query: "   ", tv: "192.168.60.23" }).status, 400);
  assert.equal(voice.deliver({ query: "low", tv: "bedroom" }).status, 400);
  assert.equal(voice.deliver({ query: "low", tv: "192.168.60.256" }).status, 400);
  assert.equal(voice.deliver({ query: "low" }).status, 400);
  assert.deepEqual(tv.written, []);
});

test("long text is cut to 120 characters and a page whose connection broke is dropped", () => {
  const broken = client({ fails: true }), good = client();
  const clients = new Set([broken, good]);
  const result = createTvVoice({ clients }).deliver({ query: "x".repeat(300), tv: "192.168.60.23" });
  assert.equal(result.body.query.length, 120);
  assert.equal(result.body.delivered, 1);
  assert.equal(clients.has(broken), false);
});

test("the event stream remembers whether it is a TV page and its IPv4 address, unwrapping IPv4-mapped IPv6", () => {
  const res = {};
  createTvVoice({ clients: new Set() }).watch(res, { socket: { remoteAddress: "::ffff:192.168.60.23" } }, new URL("http://x/api/events?compact=1&tv=1"));
  assert.deepEqual(res, { tvPage: true, tvAddress: "192.168.60.23" });
  const other = {};
  createTvVoice({ clients: new Set() }).watch(other, { socket: { remoteAddress: "192.168.60.10" } }, new URL("http://x/api/events?compact=1"));
  assert.equal(other.tvPage, false);
  assert.equal(clientAddress("::1"), "::1");
});

test("the server wires the voice route and the TV page listens for voice events on its own TV stream", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "src", "server.js"), "utf8");
  assert.match(server, /tvVoice\.watch\(res, req, url\);\n\s*(?:if \(res\.tvPage\) res\.write\(`event: build[^\n]*\n\s*)?clients\.add\(res\);/);
  assert.match(server, /req\.method === "POST" && pathname === "\/api\/tv\/voice"\) \{\s*const result = tvVoice\.deliver\(body\);\s*return sendJson\(res, result\.status, result\.body\);/);
  const page = fs.readFileSync(path.join(__dirname, "..", "public", "tv.js"), "utf8");
  assert.match(page, /new EventSource\("\/api\/events\?compact=1&tv=1"\)/);
  assert.match(page, /events\.addEventListener\("voice", \(event\) => \{ wake\(\); try \{ const voice = JSON\.parse\(event\.data\); if \(voice\.action === "play"\) voicePlay\(voice\.query\); else voiceSearch\(voice\.query\); \} catch \{\} \}\);/);
});
