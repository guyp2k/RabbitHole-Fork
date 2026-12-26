"use strict";
(function (root, factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) module.exports = model;
  else root.tvBrowseModel = model;
})(typeof self !== "undefined" ? self : this, function () {
  const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
  const roonImage = (key) => (key ? `/api/roon/image/${encodeURIComponent(key)}?width=360&height=360` : "");

  const RAILS = {
    roon: [
      { id: "search", label: "Search" },
      { id: "albums", label: "Albums" },
      { id: "recent", label: "Recently Played" },
      { id: "top", label: "Most Played" },
      { id: "picks", label: "Daily Picks" },
      { id: "playlists", label: "Playlists" },
      { id: "tidal", label: "TIDAL" },
      { id: "radio", label: "Radio" },
      { id: "queue", label: "Queue" }
    ],
    lyrion: [
      { id: "search", label: "Search" },
      { id: "home", label: "Home" },
      { id: "sources", label: "Sources" },
      { id: "queue", label: "Queue" }
    ]
  };

  const ALBUM_SORTS = [
    { id: "added", label: "Added" },
    { id: "artist", label: "Artist" },
    { id: "title", label: "Title" },
    { id: "released", label: "Released" },
    { id: "most_played", label: "Most Played" },
    { id: "random", label: "Random" }
  ];
  const ALBUM_FILTERS = [
    { id: "favorites", label: "Favorites", param: ["favorites", "true"] },
    { id: "added", label: "Added 30 Days", param: ["added_within_days", "30"] },
    { id: "unplayed", label: "Unplayed 90 Days", param: ["not_played_within_days", "90"] }
  ];
  const ALBUM_ACTIONS = [["play", "Play Now"], ["next", "Play Next"], ["queue", "Add to Queue"], ["radio", "Start Radio"]];
  const STREAM_ACTIONS = ALBUM_ACTIONS.filter(([id]) => id !== "radio");
  const PLAYLIST_ACTIONS = [["replace", "Play Now"], ["next", "Play Next"], ["append", "Add to Queue"]];
  const LYRION_ACTIONS = [["play", "Play Now"], ["next", "Play Next"], ["add", "Add to Queue"]];

  function albumQuery({ text = "", sort = "added", filters = [], library = "", offset = 0 } = {}) {
    const params = new URLSearchParams();
    if (clean(text)) params.set("text", clean(text).slice(0, 120));
    if (ALBUM_SORTS.some((item) => item.id === sort)) params.set("sort", sort);
    for (const filter of ALBUM_FILTERS) if (filters.includes(filter.id)) params.set(...filter.param);
    if (clean(library)) params.set("storage", clean(library).slice(0, 80));
    if (Number.isInteger(offset) && offset > 0) params.set("offset", String(offset));
    return params.toString();
  }

  const KEYBOARD = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", "space", "delete", "clear"];
  const KEY_LABELS = { space: "Space", delete: "Delete", clear: "Clear" };

  function keyLabel(key) {
    return KEY_LABELS[key] || key;
  }

  function typeKey(text, key) {
    const value = String(text ?? "");
    if (key === "delete") return value.slice(0, -1);
    if (key === "clear") return "";
    if (key === "space") return value && !value.endsWith(" ") ? `${value} `.slice(0, 120) : value;
    if (/^[A-Z0-9]$/.test(key)) return `${value}${key.toLowerCase()}`.slice(0, 120);
    return value;
  }

  function libraryLabel(library) {
    return `Library: ${clean(library) || "All"}`;
  }

  function libraryMenu(focus = {}, current = "") {
    const albums = (count) => { const n = Number(count) || 0; return `${n.toLocaleString("en-US")} ${n === 1 ? "Album" : "Albums"}`; };
    const libraries = (Array.isArray(focus.libraries) ? focus.libraries : []).filter((library) => clean(library?.name));
    const choices = [{ name: "", label: `All Libraries · ${albums(focus.totalAlbums)}` }, ...libraries.map((library) => ({ name: clean(library.name), label: `${clean(library.name)} · ${albums(library.albums)}` }))];
    const index = choices.findIndex((choice) => choice.name === clean(current));
    return {
      title: "Library",
      subtitle: "",
      actions: choices.map((choice, i) => ({ id: choice.name || "all", label: `${choice.label}${i === index ? " (Current)" : ""}`, call: { kind: "library", name: choice.name } })),
      focus: Math.max(0, index)
    };
  }

  function nextSort(sort) {
    const index = ALBUM_SORTS.findIndex((item) => item.id === sort);
    return ALBUM_SORTS[(index + 1) % ALBUM_SORTS.length].id;
  }

  function sortLabel(sort) {
    return `Sort: ${(ALBUM_SORTS.find((item) => item.id === sort) || ALBUM_SORTS[0]).label}`;
  }

  function albumTile(album = {}) {
    const key = clean(album.key);
    const playable = /^\d+$/.test(key) && album.inLibrary !== false;
    return {
      id: `album:${key || clean(album.title)}`,
      title: clean(album.title),
      subtitle: [clean(album.artist), album.year ? String(album.year) : ""].filter(Boolean).join(" · "),
      art: clean(album.image),
      note: playable ? "" : "Not In Your Library",
      actions: playable ? (album.stream ? STREAM_ACTIONS : ALBUM_ACTIONS).map(([id, label]) => ({ id, label, call: { kind: "roon-album", key, action: id } })) : []
    };
  }

  function bestAlbum(albums = [], text = "") {
    const words = (value) => clean(value).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
    const wanted = words(text);
    const list = (Array.isArray(albums) ? albums : []).filter((album) => album?.key);
    if (!wanted || !list.length) return null;
    return list.find((album) => words(album.title) === wanted)
      || list.find((album) => words(album.title).includes(wanted))
      || list.find((album) => words(album.artist).includes(wanted))
      || null;
  }

  function searchMessage(found = {}, count = 0) {
    const corrected = found.searched && found.searched !== found.query ? `Showing results for "${clean(found.searched)}".` : "";
    if (!Array.isArray(found.sections)) return [corrected, "The TIDAL search did not answer, so only your library is searched."].filter(Boolean).join(" ");
    if (!count) return `No album in your library or on TIDAL matches "${clean(found.searched || found.query)}".`;
    return corrected;
  }

  function roonAlbumSections(payload = {}) {
    if (Array.isArray(payload.albums)) return [{ title: "", tiles: payload.albums.map(albumTile) }];
    return (payload.sections || []).filter((section) => section.albums?.length).map((section) => ({ title: clean(section.title), tiles: section.albums.map(albumTile) }));
  }

  function playlistTiles(payload = {}) {
    return (payload.playlists || []).filter((item) => item.id).map((item) => ({
      id: `playlist:${item.id}`,
      title: clean(item.title),
      subtitle: clean(item.subtitle),
      art: roonImage(item.imageKey),
      note: "",
      actions: PLAYLIST_ACTIONS.map(([id, label]) => ({ id, label, call: { kind: "roon-playlist", itemKey: item.id, title: clean(item.title), mode: id } }))
    }));
  }

  function tidalTile(kind, item, subtitle) {
    const art = clean(item.imageUrl);
    return {
      id: `${kind}:${item.id}`,
      title: clean(item.title),
      subtitle,
      art: /^https?:\/\//.test(art) ? art : "",
      note: "",
      actions: PLAYLIST_ACTIONS.map(([id, label]) => ({ id, label, call: { kind, id: String(item.id), title: clean(item.title), mode: id } }))
    };
  }

  function tidalSections(mixes = {}, playlists = {}) {
    const tracks = (count) => (Number(count) > 0 ? `${Number(count)} ${Number(count) === 1 ? "track" : "tracks"}` : "");
    const mixTiles = (Array.isArray(mixes?.mixes) ? mixes.mixes : []).filter((item) => item && item.id).map((item) => tidalTile("tidal-mix", item, clean(item.subtitle) || tracks(item.itemCount)));
    const listTiles = (Array.isArray(playlists?.playlists) ? playlists.playlists : []).filter((item) => item && item.id).map((item) => tidalTile("tidal-playlist", item, tracks(item.itemCount)));
    const sections = [];
    if (mixTiles.length) sections.push({ title: "Your Mixes", tiles: mixTiles });
    if (listTiles.length) sections.push({ title: "Your Playlists", tiles: listTiles });
    if (mixes?.connected === false && playlists?.connected === false && !mixTiles.length && !listTiles.length) {
      return { sections, message: "TIDAL is not connected. Connect it on the Rabbit Hole web page." };
    }
    const problems = [];
    if (!mixTiles.length && clean(mixes?.error)) problems.push(`Mixes: ${clean(mixes.error)}`);
    if (!listTiles.length && clean(playlists?.error)) problems.push(`Playlists: ${clean(playlists.error)}`);
    return { sections, message: problems.join(" "), total: mixTiles.length + listTiles.length };
  }

  function playlistCover(loaded = {}) {
    const track = (Array.isArray(loaded?.tracks) ? loaded.tracks : []).find((item) => clean(item?.imageKey));
    return track ? roonImage(clean(track.imageKey)) : "";
  }

  function playlistTracks(call = {}) {
    if (call.kind === "roon-playlist") return { path: "/api/roon/playlist-tracks", body: { itemKey: call.itemKey, title: call.title } };
    if (call.kind === "tidal-playlist") return { path: "/api/tidal/playlist-tracks", body: { playlistId: call.id, limit: 50 } };
    if (call.kind === "tidal-mix") return { path: "/api/tidal/mix-tracks", body: { mixId: call.id, limit: 50 } };
    return null;
  }

  function radioTiles(payload = {}) {
    const items = Array.isArray(payload.items) ? payload.items : (payload.stations || []);
    const context = { hierarchy: clean(payload.hierarchy), session: clean(payload.session) };
    return items.filter((item) => item.id).map((item) => {
      const actions = [];
      if (item.playable !== false && item.kind !== "folder" && !item.browseable) actions.push({ id: "play", label: "Play Now", call: { kind: "roon-radio", itemKey: item.id, title: clean(item.title), subtitle: clean(item.subtitle), ...context } });
      if (item.browseable || item.kind === "folder") actions.push({ id: "open", label: "Open", call: { kind: "roon-radio-open", itemKey: item.id, title: clean(item.title), ...context } });
      return { id: `radio:${item.id}`, title: clean(item.title), subtitle: clean(item.subtitle), art: roonImage(item.imageKey), note: "", actions };
    });
  }

  function roonQueueTiles(zone = {}) {
    const items = Array.isArray(zone?.queue?.items) ? zone.queue.items : [];
    return items.filter((item) => item.id !== undefined && item.id !== null).map((item, index) => {
      const [title, ...artist] = String(item.title || "").split(/\s+-\s+/);
      return {
        id: `queue:${item.id}`,
        title: clean(title),
        subtitle: clean(item.subtitle || artist.join(" - ")),
        art: roonImage(item.imageKey),
        note: index === 0 ? "Now Playing" : "",
        length: Number(item.length) || 0,
        actions: [{ id: "play", label: "Play From Here", call: { kind: "roon-queue", queueItemId: item.id } }]
      };
    });
  }

  function lyrionTile(item = {}) {
    const [title, ...rest] = String(item.title || "").split("\n");
    const actions = [];
    for (const [id, label] of LYRION_ACTIONS) if (item.actions?.[id]) actions.push({ id, label, call: { kind: "lyrion-queue", action: id, token: item.actions[id] } });
    if (item.actions?.browse && !item.input) actions.push({ id: "open", label: "Open", call: { kind: "lyrion-open", token: item.actions.browse, title: clean(title) } });
    return { id: `lyrion:${item.actions?.play || item.actions?.browse || item.url || title}`, title: clean(title), subtitle: clean(rest.join(" ")), art: clean(item.artwork), note: "", actions };
  }

  function lyrionSections(payload = {}) {
    if (Array.isArray(payload.items)) return [{ title: "", tiles: payload.items.map(lyrionTile).filter((tile) => tile.actions.length) }];
    if (Array.isArray(payload.results)) {
      return payload.results.map((result) => ({
        title: clean(result.source),
        tiles: (result.items || []).map(lyrionTile).filter((tile) => tile.actions.length)
      })).filter((section) => section.tiles.length);
    }
    const sections = [];
    for (const [key, title] of [["newMusic", "New Music"], ["favorites", "Favorites"]]) {
      const items = payload[key]?.items || [];
      const tiles = items.map(lyrionTile).filter((tile) => tile.actions.length);
      if (tiles.length) sections.push({ title, tiles });
    }
    return sections;
  }

  function lyrionSourceTiles(payload = {}) {
    const sources = payload.explore?.sources || payload.sources || [];
    return sources.filter((source) => source.id).map((source) => ({
      id: `source:${source.id}`,
      title: clean(source.title),
      subtitle: "",
      art: clean(source.artwork),
      note: "",
      actions: [{ id: "open", label: "Open", call: source.actions?.browse ? { kind: "lyrion-open", token: source.actions.browse, title: clean(source.title) } : { kind: "lyrion-open", source: source.id, title: clean(source.title) } }]
    }));
  }

  function lyrionQueueTiles(status = {}) {
    const index = Number(status?.queueIndex);
    return (Array.isArray(status?.queue) ? status.queue : []).filter((item) => Number.isInteger(item.index)).map((item) => ({
      id: `lqueue:${item.index}`,
      title: clean(item.title),
      subtitle: clean([item.artist, item.album].filter(Boolean).join(" · ")),
      art: clean(item.artwork),
      note: item.index === index ? "Now Playing" : "",
      length: Number(item.duration) || 0,
      actions: [{ id: "play", label: "Play From Here", call: { kind: "lyrion-jump", index: item.index } }]
    }));
  }

  function request(call = {}, target = {}) {
    if (call.kind === "roon-album") return { path: "/api/roon-library/play", body: { key: call.key, zoneId: target.zoneId, action: call.action } };
    if (call.kind === "roon-radio") return { path: "/api/roon/radio/play", body: { zoneId: target.zoneId, itemKey: call.itemKey, hierarchy: call.hierarchy, session: call.session, title: call.title, subtitle: call.subtitle } };
    if (call.kind === "roon-queue") return { path: "/api/roon/queue-control", body: { zoneId: target.zoneId, action: "play-from-here", queueItemId: call.queueItemId } };
    if (call.kind === "lyrion-queue") return { path: "/api/lyrion/queue", body: { playerId: target.playerId, action: call.action, token: call.token } };
    if (call.kind === "lyrion-jump") return { path: "/api/lyrion/control", body: { playerId: target.playerId, action: "jump", index: call.index } };
    return null;
  }

  const THEME_ID = /^[a-z0-9-]+$/;

  function themeMenu(list = {}, cookie = "") {
    const themes = (Array.isArray(list.themes) ? list.themes : []).filter((theme) => THEME_ID.test(String(theme?.id || "")));
    const saved = (/(?:^|;\s*)rh_theme=([a-z0-9-]+)/.exec(String(cookie)) || [])[1];
    const current = themes.some((theme) => theme.id === saved) ? saved : list.default;
    const actions = themes.map((theme) => ({ id: theme.id, label: theme.id === current ? `${clean(theme.label)} (Current)` : clean(theme.label), call: { kind: "theme", id: theme.id } }));
    return { title: "Theme", subtitle: "", actions, focus: Math.max(0, themes.findIndex((theme) => theme.id === current)) };
  }

  const IDLE_CHOICES = [0, 60000, 180000, 300000, 600000, 900000];
  const RETURN_CHOICES = [0, 60000, 150000, 300000, 600000];
  const ROTATE_CHOICES = [0, 30000, 60000, 120000, 300000];

  function idleLabel(ms) {
    const minutes = Math.round(Number(ms) / 30000) / 2;
    if (!(minutes > 0)) return "Off";
    if (minutes === 0.5) return "30 Seconds";
    return `${minutes} ${minutes === 1 ? "Minute" : "Minutes"}`;
  }

  function settingsMenu(idleAfter, returnAfter, art = {}, extras = {}) {
    return {
      title: "Settings",
      subtitle: "",
      actions: [
        { id: "theme", label: "Theme", call: { kind: "settings-theme" } },
        { id: "idle", label: `Idle Screen: ${idleLabel(idleAfter)}`, call: { kind: "settings-idle" } },
        { id: "return", label: `Back to Now Playing: ${idleLabel(returnAfter)}`, call: { kind: "settings-return" } },
        ...(art.enabled ? [{ id: "artist-art", label: `Artist Art: ${art.on ? "On" : "Off"}`, call: { kind: "settings-artist-art" } }] : []),
        { id: "lyrics", label: `Lyrics: ${extras.lyrics ? "On" : "Off"}`, call: { kind: "settings-lyrics" } },
        { id: "visualizer", label: `Visualizer: ${vizLabel(extras.visualizer)}`, call: { kind: "settings-visualizer" } }
      ],
      focus: 0
    };
  }

  function choiceMenu(title, subtitle, choices, current, kind) {
    const index = choices.indexOf(Number(current));
    return {
      title,
      subtitle,
      actions: choices.map((ms, i) => ({ id: String(ms), label: `${idleLabel(ms)}${i === index ? " (Current)" : ""}`, call: { kind, ms } })),
      focus: Math.max(0, index)
    };
  }

  function idleMenu(current) {
    return choiceMenu("Idle Screen", "Album art, song, clock and weather after no remote presses", IDLE_CHOICES, current, "idle");
  }

  function returnMenu(current) {
    return choiceMenu("Back to Now Playing", "Leave Browse and close menus after no remote presses", RETURN_CHOICES, current, "return");
  }

  const PAGE_ORDER = ["hqpweb", "rouen", "hqptuner", "hqplayer"];

  function hqplayerPagesMenu(links) {
    return {
      title: "Links", subtitle: "", note: "Full screen. Back returns here. Volume is locked.",
      actions: [...links].sort((a, b) => PAGE_ORDER.indexOf(a.id) - PAGE_ORDER.indexOf(b.id)).map((link) => ({ id: link.id, label: link.label, call: { kind: "hqplayer-page", url: link.url } })),
      focus: 0
    };
  }

  function rotateMenu(current) {
    return choiceMenu("Rotate Photos", "The artist's photos in turn", ROTATE_CHOICES, current, "artist-rotate");
  }

  function artistArtMenu({ on, artist, photos = 0, logo = false, choice = "", shown = -1, rotate = 0 } = {}) {
    const call = (change) => ({ kind: "artist-art", ...change });
    if (!on) return { title: "Artist Art", subtitle: "", actions: [{ id: "on", label: "Turn On", call: call({ on: true }) }], focus: 0 };
    const own = [
      ...Array.from({ length: photos }, (_, i) => ({ id: String(i), label: photos > 1 ? `Photo ${i + 1}` : "Photo", call: call({ choice: String(i) }) })),
      ...(photos ? [{ id: "none", label: "No Photo", call: call({ choice: "none" }) }] : []),
      ...(photos || logo ? [{ id: "hidden", label: "Wrong Artist: Hide It All", call: call({ choice: "hidden" }) }] : [])
    ];
    const at = own.findIndex((action) => action.id === (shown >= 0 ? String(shown) : choice || (photos ? "0" : "")));
    if (at >= 0) own[at].label += " (Current)";
    return { title: "Artist Art", subtitle: own.length ? clean(artist) : "", actions: [...own, { id: "rotate", label: `Rotate Photos: ${idleLabel(rotate)}`, call: { kind: "settings-artist-rotate" } }, { id: "off", label: "Turn Off for Every Artist", call: call({ on: false }) }], focus: Math.max(0, at),
      note: own.length ? "Photos and logos come from TheAudioDB." : "There is no art for this artist." };
  }

  const VISUALIZERS = ["off", "bars", "glow", "both"];

  function vizLabel(choice) {
    return { bars: "Bars", glow: "Glow", both: "Glow + Bars" }[choice] || "Off";
  }

  function lyricsMenu(on) {
    return {
      title: "Lyrics",
      subtitle: "",
      actions: [true, false].map((value) => ({ id: value ? "on" : "off", label: `${value ? "On" : "Off"}${value === !!on ? " (Current)" : ""}`, call: { kind: "lyrics", on: value } })),
      focus: on ? 0 : 1,
      note: "Shown beside the album art. Lyrics come from LRCLIB, which is sent the song's artist, title, album and length."
    };
  }

  function visualizerMenu(current) {
    const index = Math.max(0, VISUALIZERS.indexOf(current));
    return {
      title: "Visualizer",
      subtitle: "",
      actions: VISUALIZERS.map((choice, i) => ({ id: choice, label: `${vizLabel(choice)}${i === index ? " (Current)" : ""}`, call: { kind: "visualizer", choice } })),
      focus: index,
      note: "Moves with the shape of the song from its waveform, not a live sound analysis."
    };
  }

  function roomMenu(rooms = [], current = "", system = "roon") {
    const list = (Array.isArray(rooms) ? rooms : []).filter((room) => room && room.id);
    const actions = list.map((room) => ({
      id: room.id,
      label: `${clean(room.name) || "Unnamed"}${room.playing ? " · Playing" : ""}${room.id === current ? " (Current)" : ""}`,
      call: { kind: "room", id: room.id }
    }));
    return { title: system === "roon" ? "Zone" : "Player", subtitle: "", actions, focus: Math.max(0, list.findIndex((room) => room.id === current)) };
  }

  function span(seconds) {
    const whole = Math.max(0, Math.round(Number(seconds) || 0));
    const h = Math.floor(whole / 3600), m = Math.floor((whole % 3600) / 60), s = String(whole % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
  }

  function queueMenu(tiles = [], total = 0) {
    const list = Array.isArray(tiles) ? tiles : [];
    const count = Number.isInteger(total) && total > list.length ? total : list.length;
    const time = list.reduce((sum, tile) => sum + (Number(tile.length) || 0), 0);
    const now = list.findIndex((tile) => tile.note === "Now Playing");
    const subtitle = count > list.length
      ? `Showing ${list.length} of ${count} tracks`
      : [`${count} ${count === 1 ? "track" : "tracks"}`, time ? span(time) : ""].filter(Boolean).join(" · ");
    return {
      title: "Queue",
      subtitle,
      side: true,
      focus: now >= 0 && now + 1 < list.length ? now + 1 : Math.max(0, now),
      actions: list.map((tile) => ({ label: tile.title, detail: tile.subtitle, art: tile.art, length: tile.length ? span(tile.length) : "", now: tile.note === "Now Playing", call: tile.actions[0].call }))
    };
  }

  function themeCookie(id) {
    return THEME_ID.test(String(id)) ? `rh_theme=${id}; path=/; max-age=31536000; samesite=lax` : null;
  }

  function playlistQueue(tracks = [], mode = "replace", zoneId = "") {
    const list = (Array.isArray(tracks) ? tracks : []).slice(0, 50);
    return { path: "/api/roon/queue-tracks", body: { zoneId, tracks: list, targetCount: list.length, mode, preferExtendedMixes: false } };
  }

  return { hqplayerPagesMenu, lyricsMenu, visualizerMenu, vizLabel, VISUALIZERS, artistArtMenu, rotateMenu, RAILS, ALBUM_FILTERS, albumQuery, bestAlbum, searchMessage, KEYBOARD, keyLabel, typeKey, libraryLabel, libraryMenu, nextSort, sortLabel, roonAlbumSections, playlistTiles, radioTiles, roonQueueTiles, lyrionSections, lyrionSourceTiles, lyrionQueueTiles, request, playlistQueue, playlistTracks, playlistCover, tidalSections, themeMenu, themeCookie, roomMenu, queueMenu, settingsMenu, idleMenu, returnMenu, idleLabel, IDLE_CHOICES, RETURN_CHOICES };
});
