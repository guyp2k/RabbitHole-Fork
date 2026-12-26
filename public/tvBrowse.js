"use strict";
(() => {
  const app = window.tvApp;
  const model = window.tvBrowseModel;
  const $ = (id) => document.getElementById(id);
  const store = {
    get(key, fallback = "") { try { return localStorage.getItem(`rabbitHole.tv.${key}`) || fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(`rabbitHole.tv.${key}`, value); } catch {} }
  };
  const browse = {
    section: { roon: store.get("browse.roon", "albums"), lyrion: store.get("browse.lyrion", "home") },
    sort: store.get("browse.sort", "added"),
    filters: [],
    library: store.get("browse.library", ""),
    query: "",
    stack: [],
    tiles: [],
    more: null,
    loading: false,
    request: 0,
    loadedFor: "",
    menuTile: null
  };

  const system = () => app.state.system;
  const rails = () => model.RAILS[system()];
  const section = () => (rails().some((rail) => rail.id === browse.section[system()]) ? browse.section[system()] : rails()[1].id);
  const contextKey = () => JSON.stringify([system(), section(), app.state.card?.id || "", browse.sort, browse.filters, browse.library, browse.query, browse.stack.map((level) => level.title)]);

  function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "dataset") Object.assign(node.dataset, value);
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
  }

  function status(text) { $("tvBrowseStatus").textContent = text || ""; }

  function keepFocus(box, attribute, draw) {
    const focusedValue = app.state.focused && box.contains(app.state.focused) ? app.state.focused.getAttribute(attribute) : null;
    draw();
    if (focusedValue === null) return;
    const again = [...box.querySelectorAll(`[${attribute}]`)].find((node) => node.getAttribute(attribute) === focusedValue);
    app.focus(again || app.defaultFocus());
  }

  function renderRail() {
    const current = section();
    keepFocus($("tvRail"), "data-tv-rail", () => $("tvRail").replaceChildren(...rails().map((rail) => el("button", {
      type: "button", textContent: rail.label, className: "tvRailItem", dataset: { tvFocus: "", tvRail: rail.id },
      "aria-current": String(rail.id === current)
    }))));
  }

  function renderTools() {
    keepFocus($("tvBrowseTools"), "data-tv-tool", drawTools);
  }

  function drawTools() {
    const tools = $("tvBrowseTools");
    const level = browse.stack.at(-1);
    $("tvSearchForm").hidden = section() !== "search" || !!level;
    const keyboard = section() === "search" && !level;
    tools.classList.toggle("tvKeyboard", keyboard);
    if (level) { tools.replaceChildren(); return; }
    if (keyboard) {
      tools.replaceChildren(...model.KEYBOARD.map((key) => el("button", { type: "button", className: key.length > 1 ? "tvKey tvKeyWide" : "tvKey", textContent: model.keyLabel(key), dataset: { tvFocus: "", tvKey: key, tvTool: `key-${key}` } })));
      return;
    }
    if (system() === "roon" && section() === "albums") {
      tools.replaceChildren(
        el("button", { type: "button", className: "tvChip", textContent: model.libraryLabel(browse.library), dataset: { tvFocus: "", tvLibrary: "", tvTool: "library" } }),
        ...model.ALBUM_FILTERS.map((filter) => el("button", { type: "button", className: "tvChip", textContent: filter.label, dataset: { tvFocus: "", tvFilter: filter.id, tvTool: filter.id }, "aria-pressed": String(browse.filters.includes(filter.id)) })),
        el("button", { type: "button", className: "tvChip", textContent: model.sortLabel(browse.sort), dataset: { tvFocus: "", tvSort: "", tvTool: "sort" } })
      );
      return;
    }
    tools.replaceChildren();
  }

  function title() {
    const level = browse.stack.at(-1);
    if (level) return level.title;
    return rails().find((rail) => rail.id === section())?.label || "";
  }

  let roonPlaylistLine = Promise.resolve();
  let coverRun = 0;
  const roonCovers = new Map();

  function roonPlaylistLookup(body) {
    const run = roonPlaylistLine.then(() => app.postJson("/api/roon/playlist-tracks", body));
    roonPlaylistLine = run.catch(() => {});
    return run;
  }

  async function fillRoonCovers(tiles) {
    const run = ++coverRun;
    for (const tile of tiles) {
      const call = tile.actions[0]?.call;
      if (tile.art || call?.kind !== "roon-playlist") continue;
      if (!roonCovers.has(tile.title)) {
        if (run !== coverRun) return;
        try { roonCovers.set(tile.title, model.playlistCover(await roonPlaylistLookup({ itemKey: call.itemKey, title: call.title }))); } catch { roonCovers.set(tile.title, ""); }
      }
      if (run !== coverRun) return;
      const art = roonCovers.get(tile.title);
      const index = browse.tiles.indexOf(tile);
      const slot = index >= 0 ? $("tvGrid").querySelector(`[data-tv-tile="${index}"] .tvTileArt`) : null;
      if (!art || !slot) continue;
      tile.art = art;
      slot.replaceChildren(el("img", { src: art, alt: "", loading: "lazy", decoding: "async" }));
    }
  }

  function renderGrid(sections, append = false) {
    const grid = $("tvGrid");
    if (!append) { grid.replaceChildren(); browse.tiles = []; grid.scrollTop = 0; showSectionLabel(); }
    let box = append && grid.lastElementChild?.classList.contains("tvGridSection") ? grid.lastElementChild : grid;
    for (const part of sections) {
      if (!append) box = part.title ? grid.appendChild(el("section", { className: "tvGridSection" }, [el("h3", { className: "tvGridHeading", textContent: part.title })])) : grid;
      for (const tile of part.tiles) {
        const index = browse.tiles.push(tile) - 1;
        const art = tile.art ? el("img", { src: tile.art, alt: "", loading: "lazy", decoding: "async" }) : el("span", { className: "tvTileBlank", textContent: (tile.title || "?").slice(0, 1) });
        box.append(el("button", { type: "button", className: "tvTile", dataset: { tvFocus: "", tvTile: String(index) }, "aria-label": [tile.title, tile.subtitle].filter(Boolean).join(", ") }, [
          el("span", { className: "tvTileArt" }, [art]),
          el("span", { className: "tvTileTitle", textContent: tile.title }),
          el("span", { className: "tvTileSub", textContent: tile.note || tile.subtitle })
        ]));
      }
    }
  }

  function showSectionLabel() {
    const grid = $("tvGrid");
    const top = grid.getBoundingClientRect().top;
    let current = null;
    for (const part of grid.querySelectorAll(".tvGridSection")) if (part.firstElementChild.getBoundingClientRect().bottom <= top + 1) current = part;
    const label = $("tvSectionLabel");
    label.hidden = !current;
    label.textContent = current ? current.firstElementChild.textContent : "";
  }

  async function fetchSections(offset = 0) {
    const target = app.target();
    const level = browse.stack.at(-1);
    if (level) return level.load(offset);
    const name = section();
    if (system() === "roon") {
      if (name === "search") {
        if (!browse.query) return { sections: [], message: "Search your Roon library and TIDAL by album or artist." };
        const found = await app.getJson(`/api/roon-library/search?text=${encodeURIComponent(browse.query)}`);
        const sections = model.roonAlbumSections({ sections: [{ title: "In Your Library", albums: found.albums || [] }, ...(found.sections || [])] });
        const count = sections.reduce((sum, part) => sum + part.tiles.length, 0);
        return { sections, total: count, message: model.searchMessage(found, count) };
      }
      if (name === "albums") {
        const result = await app.getJson(`/api/roon-library/albums?${model.albumQuery({ sort: browse.sort, filters: browse.filters, library: browse.library, offset })}`);
        return { sections: model.roonAlbumSections(result), total: result.total, offset, message: result.total ? `${result.total.toLocaleString()} albums` : "No albums match." };
      }
      if (["recent", "top", "picks"].includes(name)) return { sections: model.roonAlbumSections(await app.getJson(`/api/roon-library/view/${name}`)) };
      if (name === "playlists") {
        const tiles = model.playlistTiles(await app.getJson("/api/roon/playlists"));
        for (const tile of tiles) if (!tile.art && roonCovers.get(tile.title)) tile.art = roonCovers.get(tile.title);
        queueMicrotask(() => void fillRoonCovers(tiles));
        return { sections: [{ title: "", tiles }] };
      }
      if (name === "tidal") {
        const [mixes, playlists] = await Promise.all(["/api/tidal/mixes", "/api/tidal/playlists"].map((path) => app.getJson(path).catch((error) => ({ error: error.message }))));
        return model.tidalSections(mixes, playlists);
      }
      if (name === "radio") {
        if (!target.zoneId) return { sections: [], message: "Pick a Roon zone first." };
        return { sections: [{ title: "", tiles: model.radioTiles(await app.getJson(`/api/roon/radio?zoneId=${encodeURIComponent(target.zoneId)}`)) }] };
      }
      if (name === "queue") {
        const zone = app.state.zones.find((item) => item.zone_id === target.zoneId);
        return { sections: [{ title: "", tiles: model.roonQueueTiles(zone) }], message: "The queue is empty." };
      }
    } else {
      if (!target.playerId) return { sections: [], message: "Pick a Lyrion player first." };
      const player = encodeURIComponent(target.playerId);
      if (name === "search") {
        if (!browse.query) return { sections: [], message: "Search every Lyrion source." };
        return { sections: model.lyrionSections(await app.postJson("/api/lyrion/search", { playerId: target.playerId, query: browse.query, sources: [] })) };
      }
      if (name === "home") return { sections: model.lyrionSections(await app.getJson(`/api/lyrion/home?playerId=${player}`)) };
      if (name === "sources") return { sections: [{ title: "", tiles: model.lyrionSourceTiles(await app.getJson(`/api/lyrion/sources?playerId=${player}`)) }] };
      if (name === "queue") return { sections: [{ title: "", tiles: model.lyrionQueueTiles(app.state.lyrionStatus) }], message: "The queue is empty." };
    }
    return { sections: [] };
  }

  async function load({ append = false } = {}) {
    const asked = ++browse.request;
    if (!append) coverRun += 1;
    if (!append) {
      browse.loadedFor = contextKey();
      browse.more = null;
      $("tvBrowseTitle").textContent = title();
      renderRail();
      renderTools();
      renderGrid([]);
      status("Loading…");
    }
    browse.loading = true;
    try {
      const offset = append ? browse.tiles.length : 0;
      const result = await fetchSections(offset);
      if (asked !== browse.request) return;
      renderGrid(result.sections || [], append);
      const total = Number(result.total);
      browse.more = Number.isFinite(total) && browse.tiles.length < total ? { offset: browse.tiles.length } : null;
      status(browse.tiles.length ? (result.message && result.total ? result.message : "") : (result.message || "Nothing here."));
    } catch (error) {
      if (asked === browse.request) status(error.message || "Rabbit Hole could not load this.");
    } finally {
      if (asked === browse.request) browse.loading = false;
    }
  }

  function openMenu(tile, returnTo = null) {
    browse.menuTile = tile;
    browse.menuReturn = returnTo;
    $("tvMenuTitle").textContent = [tile.title, tile.subtitle].filter(Boolean).join(" · ");
    $("tvMenuActions").replaceChildren(...tile.actions.map((action, index) => tile.side ? queueRow(action, index) : action.status !== undefined ? statusRow(action, index) : el("button", { type: "button", className: "tvMenuAction", textContent: action.label, dataset: { tvFocus: "", tvAction: String(index) } })));
    $("tvMenuNote").textContent = tile.note && !tile.side ? tile.note : "";
    $("tvMenuNote").hidden = !$("tvMenuNote").textContent;
    $("tvMenu").classList.toggle("tvMenuSide", !!tile.side);
    $("tvMenu").hidden = false;
    const chosen = $("tvMenuActions").children[tile.focus || 0];
    app.focus(chosen && app.focusable(chosen) ? chosen : app.defaultFocus());
  }

  function statusRow(action, index) {
    return el("button", { type: "button", className: "tvMenuAction tvMenuSplit", disabled: !!action.disabled, dataset: { tvFocus: "", tvAction: String(index) } },
      [el("span", { textContent: action.label }), el("span", { className: "tvMenuStatus", textContent: action.status, dataset: { active: String(!!action.active) } })]);
  }

  function queueRow(action, index) {
    const art = action.art ? el("img", { className: "tvQueueArt", src: action.art, alt: "", loading: "lazy" }) : el("span", { className: "tvQueueArt" });
    const text = el("span", { className: "tvQueueText" }, [el("b", { textContent: action.label }), el("span", { textContent: action.detail || "" })]);
    return el("button", { type: "button", className: `tvMenuAction tvQueueRow${action.now ? " tvQueueNow" : ""}`, dataset: { tvFocus: "", tvAction: String(index) }, "aria-label": `${action.now ? "Now playing: " : "Play from here: "}${action.label}${action.detail ? `, ${action.detail}` : ""}` }, [art, text, el("span", { className: "tvQueueLen", textContent: action.length || "" })]);
  }

  function openQueue(returnTo) {
    const source = app.queue();
    const tiles = source.system === "roon" ? model.roonQueueTiles(source.zone) : model.lyrionQueueTiles(source.status);
    if (!tiles.length) return app.say("The queue is empty.");
    openMenu(model.queueMenu(tiles, source.total), returnTo);
  }

  function searchFor(text) {
    const query = String(text || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!query) return false;
    browse.section[system()] = "search";
    store.set(`browse.${system()}`, "search");
    browse.stack = [];
    browse.query = query;
    $("tvSearch").value = query;
    void load().then(() => app.focus(defaultFocus() || $("tvSearch")));
    return true;
  }

  const TYPE_PAUSE_MS = 700;
  let typing = null;

  function searchSoon() {
    clearTimeout(typing);
    typing = setTimeout(() => {
      const query = $("tvSearch").value.trim();
      if (query === browse.query) return;
      browse.query = query;
      void load();
    }, TYPE_PAUSE_MS);
  }

  async function playFor(text) {
    const target = app.target();
    if (!searchFor(text)) return false;
    if (system() !== "roon" || !target.zoneId) return status("Voice play works with a Roon zone. Showing the search instead.");
    try {
      const found = await app.getJson(`/api/roon-library/search?text=${encodeURIComponent(text)}`);
      let album = model.bestAlbum(found.albums, found.searched);
      let from = "";
      for (const part of album ? [] : found.sections || []) {
        album = model.bestAlbum(part.albums, found.searched);
        if (album) { from = part.title.replace(/^From /, ""); break; }
      }
      if (!album) return status(`Nothing in your library or on TIDAL matches "${found.searched}".`);
      await app.postJson("/api/roon-library/play", { key: album.key, zoneId: target.zoneId, action: "play" });
      status(from ? `Playing from ${from}: ${album.title}` : `Playing: ${album.title}`);
    } catch (error) {
      status(error.message || "Rabbit Hole could not play that.");
    }
    return true;
  }

  function openSearch() {
    browse.section[system()] = "search";
    store.set(`browse.${system()}`, "search");
    browse.stack = [];
    void load().then(() => app.focus(firstKey() || $("tvSearch")));
  }

  function firstKey() {
    return $("tvBrowseTools").querySelector("[data-tv-key]");
  }

  function openRooms(returnTo) {
    openMenu(model.roomMenu(app.rooms(), app.current(), system()), returnTo);
  }

  async function openProfiles(returnTo) {
    try {
      const data = await app.getJson(`/api/hqplayer/profiles?${new URLSearchParams(app.hqplayerTarget())}`);
      if (!data.available) throw new Error("HQPlayer did not answer.");
      openMenu(window.hqplayerProfileModel.menu(data), returnTo);
    } catch (error) {
      app.say(error.message || "HQPlayer did not answer.");
    }
  }

  function openPages(returnTo) {
    openMenu(model.hqplayerPagesMenu(app.state.pages), returnTo);
  }

  async function switchProfile(call, returnTo) {
    const target = app.hqplayerTarget();
    closeMenu();
    app.say(`Switching To ${call.name}…`, 40000);
    try {
      app.say(window.hqplayerProfileModel.result(await app.postJson("/api/hqplayer/profile", { ...target, name: call.name, stopPlayback: !!call.stopPlayback })));
    } catch (error) {
      if (error.code === "playing") { app.say(""); return openMenu(window.hqplayerProfileModel.confirmMenu(call.name), returnTo); }
      app.say(error.message || "That did not work.", 10000);
    }
    app.refreshProfiles();
  }

  async function openThemes(returnTo) {
    try {
      openMenu(model.themeMenu(await app.getJson("/api/themes"), document.cookie), returnTo);
    } catch (error) {
      app.say(error.message || "Rabbit Hole could not load the themes.");
    }
  }

  async function openLibraries(returnTo) {
    try {
      openMenu(model.libraryMenu(await app.getJson("/api/roon-library/focus"), browse.library), returnTo);
    } catch (error) {
      app.say(error.message || "Rabbit Hole could not load the Roon libraries.");
    }
  }

  function closeMenu() {
    const tile = browse.menuTile;
    const returnTo = browse.menuReturn;
    $("tvMenu").hidden = true;
    browse.menuTile = null;
    browse.menuReturn = null;
    if (returnTo && app.focusable(returnTo)) return app.focus(returnTo);
    const index = browse.tiles.indexOf(tile);
    const back = index >= 0 ? $("tvGrid").querySelector(`[data-tv-tile="${index}"]`) : null;
    app.focus(app.focusable(back) ? back : app.defaultFocus());
  }

  function pushLevel(level) {
    browse.stack.push(level);
    void load();
  }

  async function perform(action, tile) {
    const call = action.call;
    if (call.kind === "hqplayer-cancel") return closeMenu();
    if (call.kind === "hqplayer-page") { closeMenu(); return window.RabbitHolePages.open(call.url); }
    if (call.kind === "hqplayer-profile") return switchProfile(call, browse.menuReturn);
    if (call.kind === "settings-theme") return void openThemes(browse.menuReturn);
    if (call.kind === "settings-idle") return openMenu(model.idleMenu(app.idleAfter()), browse.menuReturn);
    if (call.kind === "idle") {
      closeMenu();
      app.setIdleAfter(call.ms);
      return app.say(`Idle Screen: ${model.idleLabel(call.ms)}`);
    }
    if (call.kind === "settings-artist-art") return openMenu(model.artistArtMenu(app.artistArt()), browse.menuReturn);
    if (call.kind === "settings-artist-rotate") return openMenu(model.rotateMenu(app.artistArt().rotate), browse.menuReturn);
    if (call.kind === "artist-rotate") {
      closeMenu();
      app.setArtistRotate(call.ms);
      return app.say(`Rotate Photos: ${model.idleLabel(call.ms)}`);
    }
    if (call.kind === "artist-art") { closeMenu(); return app.setArtistArt(call); }
    if (call.kind === "settings-lyrics") return openMenu(model.lyricsMenu(app.lyrics().on), browse.menuReturn);
    if (call.kind === "lyrics") {
      closeMenu();
      app.setLyrics(call.on);
      return app.say(`Lyrics: ${call.on ? "On" : "Off"}`);
    }
    if (call.kind === "settings-visualizer") return openMenu(model.visualizerMenu(app.lyrics().visualizer), browse.menuReturn);
    if (call.kind === "visualizer") {
      closeMenu();
      app.setVisualizer(call.choice);
      return app.say(`Visualizer: ${model.vizLabel(call.choice)}`);
    }
    if (call.kind === "settings-return") return openMenu(model.returnMenu(app.returnAfter()), browse.menuReturn);
    if (call.kind === "return") {
      closeMenu();
      app.setReturnAfter(call.ms);
      return app.say(`Back to Now Playing: ${model.idleLabel(call.ms)}`);
    }
    if (call.kind === "library") {
      closeMenu();
      browse.library = call.name;
      store.set("browse.library", browse.library);
      return void load();
    }
    if (call.kind === "room") {
      closeMenu();
      return app.chooseRoom(call.id);
    }
    if (call.kind === "theme") {
      const cookie = model.themeCookie(call.id);
      if (!cookie) return;
      document.cookie = cookie;
      return app.reloadKeepingFocus(browse.menuReturn);
    }
    const target = app.target();
    if (call.kind === "lyrion-open") {
      closeMenu();
      return pushLevel({ title: call.title, load: async (offset) => {
        const result = await app.postJson("/api/lyrion/browse", { playerId: target.playerId, ...(call.token ? { token: call.token } : { source: call.source }), offset, limit: 60 });
        return { sections: model.lyrionSections(result), total: result.count, message: result.message };
      } });
    }
    if (call.kind === "roon-radio-open") {
      closeMenu();
      return pushLevel({ title: call.title, load: async () => {
        const params = new URLSearchParams({ zoneId: target.zoneId, itemKey: call.itemKey, hierarchy: call.hierarchy, session: call.session });
        return { sections: [{ title: "", tiles: model.radioTiles(await app.getJson(`/api/roon/radio?${params}`)) }] };
      } });
    }
    if (!target.zoneId && !target.playerId) { closeMenu(); return app.say("Pick a zone or player first."); }
    if (tile.side) {
      closeMenu();
      try {
        const request = model.request(call, target);
        await app.postJson(request.path, request.body);
        if (system() === "lyrion") void app.refreshLyrion();
      } catch (error) {
        app.say(error.message || "That did not work.");
      }
      return;
    }
    closeMenu();
    status(`${action.label}: ${tile.title}…`);
    try {
      const source = model.playlistTracks(call);
      if (source) {
        coverRun += 1;
        const loaded = call.kind === "roon-playlist" ? await roonPlaylistLookup(source.body) : await app.postJson(source.path, source.body);
        if (!loaded.tracks?.length) throw new Error(`${call.title} has no playable tracks.`);
        const request = model.playlistQueue(loaded.tracks, call.mode, target.zoneId);
        await app.postJson(request.path, request.body);
      } else {
        const request = model.request(call, target);
        if (!request) throw new Error("That action is not available here.");
        await app.postJson(request.path, request.body);
      }
      status(`${action.label}: ${tile.title}`);
      if (system() === "lyrion") void app.refreshLyrion();
      if (section() === "queue" && !browse.stack.length) void load();
    } catch (error) {
      status(error.message || "That did not work.");
    }
  }

  function activate(element) {
    if (element.dataset.tvThemeMenu !== undefined) { void openThemes(element); return true; }
    if (element.dataset.tvSettingsMenu !== undefined) { openMenu(model.settingsMenu(app.idleAfter(), app.returnAfter(), app.artistArt(), app.lyrics()), element); return true; }
    if (element.dataset.tvRail) {
      browse.section[system()] = element.dataset.tvRail;
      store.set(`browse.${system()}`, element.dataset.tvRail);
      browse.stack = [];
      const loaded = load();
      if (element.dataset.tvRail === "search") void loaded.then(() => app.focus(firstKey() || $("tvSearch")));
      return true;
    }
    if (element.dataset.tvLibrary !== undefined) { void openLibraries(element); return true; }
    if (element.dataset.tvFilter !== undefined) {
      const id = element.dataset.tvFilter;
      browse.filters = browse.filters.includes(id) ? browse.filters.filter((item) => item !== id) : [...browse.filters, id];
      void load();
      return true;
    }
    if (element.dataset.tvSort !== undefined) {
      browse.sort = model.nextSort(browse.sort);
      store.set("browse.sort", browse.sort);
      void load();
      return true;
    }
    if (element.dataset.tvTile !== undefined) {
      const tile = browse.tiles[Number(element.dataset.tvTile)];
      if (!tile) return true;
      if (!tile.actions.length) { status(tile.note || "Nothing to play here."); return true; }
      if (tile.actions.length === 1 && tile.actions[0].id === "open") void perform(tile.actions[0], tile);
      else openMenu(tile);
      return true;
    }
    if (element.dataset.tvAction !== undefined) {
      const tile = browse.menuTile;
      const action = tile?.actions[Number(element.dataset.tvAction)];
      if (action) void perform(action, tile);
      return true;
    }
    if (element.id === "tvSearch") { app.focus(firstKey() || element); return true; }
    if (element.dataset.tvKey !== undefined) {
      $("tvSearch").value = model.typeKey($("tvSearch").value, element.dataset.tvKey);
      searchSoon();
      return true;
    }
    return false;
  }

  function back() {
    if (!$("tvMenu").hidden) { closeMenu(); return true; }
    if (app.state.view !== "browse") return false;
    if (browse.stack.length) { browse.stack.pop(); void load(); return true; }
    return false;
  }

  function defaultFocus() {
    return $("tvRail").querySelector('[aria-current="true"]') || $("tvGrid").querySelector("[data-tv-tile]");
  }

  function showHeadingFor(element) {
    const heading = element.closest(".tvGridSection")?.firstElementChild;
    const first = heading?.nextElementSibling;
    if (!first || element.getBoundingClientRect().top - first.getBoundingClientRect().top > 1) return;
    const above = heading.getBoundingClientRect().top - $("tvGrid").getBoundingClientRect().top;
    if (above < 0) $("tvGrid").scrollTop += above;
  }

  function focused(element) {
    if (element?.dataset.tvTile !== undefined) showHeadingFor(element);
    if (element?.dataset.tvTile === undefined || !browse.more || browse.loading) return;
    if (Number(element.dataset.tvTile) >= browse.tiles.length - 12) void load({ append: true });
  }

  function leave() {
    if (!$("tvMenu").hidden) { $("tvMenu").hidden = true; browse.menuTile = null; browse.menuReturn = null; }
    clearTimeout(typing);
    browse.stack = [];
    browse.query = "";
    $("tvSearch").value = "";
    browse.loadedFor = "";
  }

  function show() {
    if (browse.loadedFor !== contextKey()) void load();
    else { renderRail(); renderTools(); }
  }

  function contextChanged() {
    browse.stack = [];
    if (app.state.view === "browse") void load();
    else browse.loadedFor = "";
  }

  $("tvMenu").addEventListener("click", (event) => { if (event.target === $("tvMenu")) closeMenu(); });

  $("tvGrid").addEventListener("scroll", showSectionLabel, { passive: true });
  window.tvBrowse = { openSearch, searchFor, playFor, openRooms, openProfiles, openPages, openQueue, show, contextChanged, activate, back, defaultFocus, focused, leave };
  if (app.state.view === "browse") { show(); app.render(); }
})();
