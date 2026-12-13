"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { RoonClient } = require("../src/roonClient");

const tracks = Array.from({ length: 6 }, (_, i) => ({ artist: "Fake Artist", title: `Song ${i}` }));

function fakeClient({ dropAt, returnAfterMs, mode = "throw" }) {
  const zone = { zone_id: "z", display_name: "Living Room", settings: {} };
  const zones = new Map([["z", zone]]);
  const calls = [];
  const fake = {
    zones,
    zoneReturnMs: 300,
    zoneReturnPollMs: 10,
    getZone: RoonClient.prototype.getZone,
    requireTransport: () => {},
    emit: () => {},
    calls,
    performSearchAction: async function (track, zoneId) {
      calls.push(track.title);
      if (calls.length === dropAt) {
        zones.delete("z");
        if (returnAfterMs !== null) setTimeout(() => zones.set("z", zone), returnAfterMs);
        if (mode === "reason") return { success: false, reason: "ZoneNotFound" };
        if (mode === "timeout") throw Object.assign(new Error("Roon did not answer within 15 seconds."), { code: "ETIMEDOUT" });
      }
      this.getZone(zoneId);
      return { success: true, action: "Queue", match: { title: track.title, subtitle: track.artist } };
    }
  };
  return fake;
}

test("a zone that drops out of Roon and comes back with the same id gets the track retried and the rest of the queue", async () => {
  const fake = fakeClient({ dropAt: 3, returnAfterMs: 50 });
  const result = await RoonClient.prototype.queueTracks.call(fake, tracks, "z", { mode: "replace" });
  assert.equal(result.queuedCount, 6);
  assert.equal(result.failedCount, 0);
  assert.deepEqual(fake.calls, ["Song 0", "Song 1", "Song 2", "Song 2", "Song 3", "Song 4", "Song 5"]);
});

test("Roon answering ZoneNotFound is treated as the zone dropping out, not as a missing track", async () => {
  const fake = fakeClient({ dropAt: 2, returnAfterMs: 50, mode: "reason" });
  const result = await RoonClient.prototype.queueTracks.call(fake, tracks, "z", { mode: "replace" });
  assert.equal(result.queuedCount, 6);
  assert.equal(result.failedCount, 0);
});

test("a Roon timeout while the zone is missing from Roon is treated as the zone dropping out and the track is retried", async () => {
  const fake = fakeClient({ dropAt: 4, returnAfterMs: 50, mode: "timeout" });
  const result = await RoonClient.prototype.queueTracks.call(fake, tracks, "z", { mode: "replace" });
  assert.equal(result.queuedCount, 6);
  assert.equal(result.failedCount, 0);
  assert.deepEqual(fake.calls, ["Song 0", "Song 1", "Song 2", "Song 3", "Song 3", "Song 4", "Song 5"]);
});

test("a Roon timeout while the zone is still listed stays a failure for that track and does not wait", async () => {
  const fake = fakeClient({ dropAt: 99, returnAfterMs: null });
  fake.performSearchAction = async (track) => { fake.calls.push(track.title); if (track.title === "Song 1") throw new Error("Roon did not answer within 15 seconds."); return { success: true, action: "Queue", match: { title: track.title } }; };
  const result = await RoonClient.prototype.queueTracks.call(fake, tracks, "z", { mode: "replace" });
  assert.equal(result.queuedCount, 5);
  assert.deepEqual(result.failed.map((item) => [item.track.title, item.reason]), [["Song 1", "Roon did not answer within 15 seconds."]]);
  assert.equal(fake.calls.length, 6);
});

test("a zone that does not come back stops the queue with one reason naming the zone instead of trying every remaining track", async () => {
  const fake = fakeClient({ dropAt: 3, returnAfterMs: null });
  const result = await RoonClient.prototype.queueTracks.call(fake, tracks, "z", { mode: "replace" });
  assert.equal(result.queuedCount, 2);
  assert.equal(result.failedCount, 4);
  assert.deepEqual(fake.calls, ["Song 0", "Song 1", "Song 2"]);
  assert.deepEqual(result.failed.map((item) => item.track.title), ["Song 2", "Song 3", "Song 4", "Song 5"]);
  assert.ok(result.failed.every((item) => item.reason === "Living Room left Roon and did not come back within 0.3 seconds."));
});

test("the queue carries on as soon as Roon lists the zone again instead of sitting out the whole wait", async () => {
  const timed = async (fake) => { const started = Date.now(); const result = await RoonClient.prototype.queueTracks.call(fake, tracks, "z", { mode: "replace" }); return { result, ms: Date.now() - started }; };
  const steady = await timed(fakeClient({ dropAt: 0, returnAfterMs: null }));
  const fake = fakeClient({ dropAt: 2, returnAfterMs: 30 });
  fake.zoneReturnMs = 3000;
  const dropped = await timed(fake);
  assert.equal(dropped.result.queuedCount, 6);
  assert.ok(dropped.ms - steady.ms < 1000, `steady ${steady.ms} ms, dropped ${dropped.ms} ms`);
});
