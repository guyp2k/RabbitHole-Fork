"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { normalizeZone } = require("../src/roonClient");

const radio = (line2) => ({
  zone_id: "zone-1",
  state: "playing",
  now_playing: {
    image_key: "station-art",
    one_line: { line1: `Groove Station - ${line2}` },
    two_line: { line1: "Groove Station", line2 },
    three_line: { line1: "Groove Station", line2, line3: "" }
  }
});

test("Roon's Metadata Service Error text is removed from every now playing line, keeping the station", () => {
  const zone = normalizeZone(radio("Metadata Service Error ETIMEDOUT"));
  assert.deepEqual(JSON.parse(JSON.stringify(zone.now_playing)), {
    image_key: "station-art",
    one_line: { line1: "Groove Station" },
    two_line: { line1: "Groove Station", line2: "" },
    three_line: { line1: "Groove Station", line2: "", line3: "" }
  });
});

test("any Metadata Service Error code is removed, whatever its case", () => {
  for (const text of ["Metadata Service Error ECONNRESET", "metadata service error 503", "Metadata Service Error"]) {
    assert.equal(normalizeZone(radio(text)).now_playing.two_line.line2, "", text);
  }
});

test("real track text that merely mentions an error is kept", () => {
  const zone = normalizeZone(radio("Service Error Blues"));
  assert.equal(zone.now_playing.two_line.line2, "Service Error Blues");
  assert.equal(zone.now_playing.one_line.line1, "Groove Station - Service Error Blues");
});

test("a zone without a Metadata Service Error is returned unchanged", () => {
  const zone = radio("Kick Bong");
  assert.equal(normalizeZone(zone), zone);
});

test("stopped zones still lose their now playing payload", () => {
  assert.equal(normalizeZone({ ...radio("Metadata Service Error ETIMEDOUT"), state: "stopped" }).now_playing, null);
});

test("every place Roon zones enter the client goes through normalizeZone", () => {
  const source = require("node:fs").readFileSync(require.resolve("../src/roonClient"), "utf8");
  const body = source.slice(source.indexOf("class RoonClient"));
  assert.equal((body.match(/clearStoppedZoneNowPlaying\(/g) || []).length, 0);
  assert.equal((body.match(/normalizeZone\(/g) || []).length, 4);
});
