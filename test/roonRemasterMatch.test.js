"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { RoonClient } = require("../src/roonClient");

function roonWithTracks(tracks) {
  const roon = new RoonClient();
  roon.transport = {};
  roon.zones.set("zone-1", { zone_id: "zone-1" });
  const queries = [];
  const pages = new Map();
  roon.browse = {
    browse(payload, callback) {
      const session = payload.multi_session_key;
      if (payload.input) { queries.push(payload.input); pages.set(session, "root"); }
      else if (payload.item_key === "tracks") pages.set(session, "tracks");
      else if (String(payload.item_key).startsWith("track-")) pages.set(session, "actions");
      callback(null, {});
    },
    load(payload, callback) {
      const page = pages.get(payload.multi_session_key);
      if (page === "root") return callback(null, { items: [{ title: "Tracks", subtitle: `${tracks.length} results`, item_key: "tracks", hint: "list" }] });
      if (page === "tracks") return callback(null, { items: tracks.map((track, index) => ({ ...track, item_key: `track-${index}`, hint: "action_list" })) });
      if (page === "actions") return callback(null, { items: [{ title: "Add To Queue", subtitle: "", item_key: "queue-action", hint: "action" }] });
      return callback(null, { items: [] });
    }
  };
  return { roon, queries };
}

async function resolve(request, tracks) {
  const { roon, queries } = roonWithTracks(tracks);
  const result = await roon.resolveSearchAction(request, "zone-1", "queue");
  return { result, queries };
}

test("a remaster label worded differently in Roon still matches the same song", async () => {
  const { result } = await resolve(
    { artist: "Duran Duran", title: "Rio (2009 Remaster)", album: "Rio (Collector's Edition)" },
    [{ title: "Rio (Album Version; 2009 Remaster)", subtitle: "John Taylor, Nick Rhodes, Andy Taylor, Simon Le Bon, Roger Taylor, Duran Duran" }]
  );
  assert.equal(result.success, true);
  assert.equal(result.match.title, "Rio (Album Version; 2009 Remaster)");
});

test("a requested remaster matches Roon's unlabelled title and a Remastered LP Version label", async () => {
  assert.equal((await resolve({ artist: "Billy Idol", title: "Rebel Yell (Remastered 1999)", album: "Greatest Hits" }, [{ title: "Rebel Yell", subtitle: "Billy Idol, Steve Stevens" }])).result.success, true);
  assert.equal((await resolve({ artist: "ZZ Top", title: "Sharp Dressed Man (2008 Remaster)", album: "Eliminator" }, [{ title: "Sharp Dressed Man (Remastered LP Version)", subtitle: "Chrome Division, Dusty Hill, Frank Beard, Billy Gibbons, ZZ Top" }])).result.success, true);
});

test("an artist named with a leading The matches Roon's credit without it", async () => {
  const { result } = await resolve(
    { artist: "The Traveling Wilburys", title: "End Of The Line", album: "The Traveling Wilburys, Vol. 1" },
    [{ title: "End Of The Line", subtitle: "Roy Orbison, Jeff Lynne, George Harrison, Tom Petty, Bob Dylan, Traveling Wilburys" }]
  );
  assert.equal(result.success, true);
});

test("a TIDAL title that starts with the album name searches for the song alone and matches it, not a remix", async () => {
  const { result, queries } = await resolve(
    { artist: "Fleetwood Mac", title: "Tango In The Night (Original Album - 2017 Remaster) - Big Love (2017 Remaster)", album: "Tango In the Night (Deluxe Edition)" },
    [
      { title: "Big Love (House on the Hill Dub) (2017 Remaster)", subtitle: "Fleetwood Mac, Lindsey Buckingham" },
      { title: "Big Love (2017 Remaster)", subtitle: "Fleetwood Mac, Lindsey Buckingham" }
    ]
  );
  assert.equal(result.success, true);
  assert.equal(result.match.title, "Big Love (2017 Remaster)");
  assert.equal(queries[0], "Fleetwood Mac Big Love (2017 Remaster)");
});

test("a live version is still never taken for the studio track, even when both carry a remaster label", async () => {
  const live = { title: "Start Me Up (Live / Remastered 2009)", subtitle: "Mick Jagger, Keith Richards, The Rolling Stones" };
  const request = { artist: "The Rolling Stones", title: "Start Me Up (Remastered 2009)", album: "Tattoo You (2009 Re-Mastered)" };
  assert.equal((await resolve(request, [live])).result.success, false);
  const both = await resolve(request, [live, { title: "Start Me Up (2009 Remaster)", subtitle: "Mick Jagger, Keith Richards, The Rolling Stones" }]);
  assert.equal(both.result.success, true);
  assert.equal(both.result.match.title, "Start Me Up (2009 Remaster)");
});

test("a remix is still never taken for a remastered original", async () => {
  const { result } = await resolve(
    { artist: "Duran Duran", title: "Rio (2009 Remaster)", album: "Rio (Collector's Edition)" },
    [{ title: "Rio (Carnival Remix) (2009 Remaster)", subtitle: "Duran Duran" }]
  );
  assert.equal(result.success, false);
});

test("when Roon has the requested remaster and another one, the requested label wins", async () => {
  const { result } = await resolve(
    { artist: "Pixies", title: "Gigantic (2007 Remaster)", album: "Surfer Rosa (2007 Remaster)" },
    [{ title: "Gigantic (2023 Remaster)", subtitle: "Pixies" }, { title: "Gigantic (2007 Remaster)", subtitle: "Pixies" }]
  );
  assert.equal(result.match.title, "Gigantic (2007 Remaster)");
});
