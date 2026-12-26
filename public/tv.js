"use strict";
(() => {
  const model = window.tvModel;
  const $ = (id) => document.getElementById(id);
  const store = {
    get(key, fallback = "") { try { return localStorage.getItem(`rabbitHole.tv.${key}`) || fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(`rabbitHole.tv.${key}`, value); } catch {} }
  };
  const RESUME_FOCUS = "rabbitHole.tv.resumeFocus";
  let resumeFocus = "";
  try { resumeFocus = sessionStorage.getItem(RESUME_FOCUS) || ""; sessionStorage.removeItem(RESUME_FOCUS); } catch {}
  const state = {
    system: store.get("system", "roon") === "lyrion" ? "lyrion" : "roon",
    zones: [], roonConnected: false, players: [], lyrionSelected: "", lyrionStatus: null,
    pages: [], card: null, receivedAt: Date.now(), lastEventAt: 0, seekHold: { key: "", until: 0 },
    trackKey: "", source: null, hqplayer: null, profiles: null, focused: null, userMoved: false,
    view: store.get("view", "now") === "browse" ? "browse" : "now"
  };

  async function getJson(path) {
    const response = await fetch(path, { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) throw new Error(data.error || `Request failed: ${response.status}`);
    return data;
  }

  async function postJson(path, body) {
    const response = await fetch(path, { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) throw Object.assign(new Error(data.error || `Request failed: ${response.status}`), { code: data.code || "" });
    return data;
  }

  let messageTimer = null;
  function say(text, ms = 5000) {
    const box = $("tvMessage");
    box.textContent = text || "";
    box.hidden = !text;
    clearTimeout(messageTimer);
    if (text) messageTimer = setTimeout(() => { box.hidden = true; }, ms);
  }

  const wave = window.waveformSeek.attach($("tvSeek"));
  let waveKey = "";
  const WAVE_TRIES = 4, WAVE_RETRY_MS = 8000;

  function rooms() {
    return state.system === "roon"
      ? state.zones.map((zone) => ({ id: zone.zone_id, name: zone.display_name, playing: zone.state === "playing" }))
      : state.players.map((player) => ({ id: player.id, name: player.name, playing: !!player.playing }));
  }

  function roomButtons() {
    const list = rooms();
    const current = list.find((room) => room.id === (state.card?.id || ""));
    const button = $("tvRoom");
    button.hidden = !list.length;
    $("tvRoomName").textContent = current ? current.name || "Unnamed" : (state.system === "roon" ? "Choose a Zone" : "Choose a Player");
    button.dataset.playing = String(!!current?.playing);
    button.setAttribute("aria-label", `${state.system === "roon" ? "Zone" : "Player"}: ${current?.name || "none"}. Choose another`);
    fitWeather();
  }

  function fitWeather() {
    const box = $("tvWeather"), label = $("tvWeatherLabel"), room = $("tvRoomName");
    box.classList.remove("tvWeatherTight");
    if (!box.hidden && [label, room].some((text) => text.scrollWidth > text.clientWidth)) box.classList.add("tvWeatherTight");
  }

  function signalLine(h) {
    const box = $("tvSignal");
    const nodes = [];
    const add = (text, level) => {
      if (!text) return null;
      if (nodes.length) nodes.push(" · ");
      const span = document.createElement("span");
      span.textContent = text;
      if (level) span.dataset.level = level;
      nodes.push(span);
      return span;
    };
    const grade = !(h && h.rate) && state.system === "roon" ? model.roonQuality(state.source) : null;
    if (grade) {
      add(grade.label, grade.level).className = "tvGrade";
      grade.notes.forEach((note) => add(note, note === "Clipping" ? "bad" : ""));
    }
    if (h && h.rate) {
      add(h.filter);
      add(h.shaper);
      const host = hqpHostParts(h);
      if (host) host.forEach((part) => add(part.text, part.level));
      else if (h.speed > 0) add(`${(+h.speed).toFixed(2)}x realtime`);
    }
    box.replaceChildren(...nodes);
    box.hidden = !nodes.length;
  }

  const profileChip = document.createElement("button");
  profileChip.type = "button";
  profileChip.id = "tvProfile";
  profileChip.className = "tvChainProfile";
  profileChip.dataset.tvFocus = "";
  profileChip.textContent = "HQPlayer ▾";
  const pagesChip = document.createElement("button");
  pagesChip.type = "button";
  pagesChip.id = "tvPages";
  pagesChip.className = "tvChainProfile";
  pagesChip.dataset.tvFocus = "";
  let shownChain = "";

  function chainLine(card, h) {
    const box = $("tvChain");
    const choosable = !!state.profiles;
    if (!card || (!card.title && !choosable)) { box.hidden = true; return; }
    if (choosable) profileChip.setAttribute("aria-label", `HQPlayer Profile: ${state.profiles.active || "none"}. Choose another`);
    const parts = [state.system === "roon" ? state.source?.content : "", state.system === "roon" ? "Roon" : "Lyrion", card.room];
    const lyrion = state.lyrionStatus?.nowPlaying?.details;
    const rate = model.rateLabel(model.deviceRate(state.system, h, state.source, lyrion) || {});
    if (h && h.rate) parts.push("HQPlayer", rate);
    else if (choosable) parts.push("HQPlayer");
    else if (state.system === "roon") parts.push(state.source?.device, rate || state.source?.output);
    else parts.push(rate);
    const nodes = [], shown = parts.filter(Boolean), led = rate && shown[shown.length - 1] === rate ? model.deviceLed(state.system, h, state.source, lyrion) : "";
    const paged = state.pages.length && shown.includes("HQPlayer") ? shown.indexOf(card.room) : -1;
    const chain = JSON.stringify([shown, led, choosable, paged]);
    if (chain === shownChain) { box.hidden = false; return; }
    shownChain = chain;
    shown.forEach((part, index) => {
      if (index) { const arrow = document.createElement("i"); arrow.textContent = "→"; nodes.push(arrow); }
      if (choosable && part === "HQPlayer" && index >= shown.length - 2) { nodes.push(profileChip); return; }
      if (index === paged) {
        pagesChip.textContent = `${part} ▾`;
        pagesChip.setAttribute("aria-label", `${part}: Links`);
        nodes.push(pagesChip);
        return;
      }
      const bold = document.createElement("b"); bold.textContent = part;
      if (led && index === shown.length - 1) bold.dataset.led = led;
      nodes.push(bold);
    });
    box.replaceChildren(...nodes);
    box.hidden = false;
    if ([profileChip, pagesChip].includes(state.focused) && $("tvMenu").hidden) focus(focusable(state.focused) ? state.focused : defaultFocus());
  }

  function hqplayerTarget() {
    if (!state.card) return {};
    return state.system === "roon" ? { zone: state.card.room } : { playerId: state.card.id };
  }

  async function refreshPages() {
    if (!window.RabbitHolePages) return;
    try { state.pages = (await Promise.all(["hqplayer-links", "playback-links"].map((name) => getJson(`/api/lyrion/${name}`)))).flatMap((answer) => answer.links || []); } catch {}
    render();
  }

  let profileRequest = 0, profileTarget = "";
  async function refreshProfiles() {
    const asked = ++profileRequest, target = hqplayerTarget(), key = JSON.stringify(target);
    if (key !== profileTarget) { profileTarget = key; state.profiles = null; }
    if (key === "{}") return;
    let data = null;
    try { data = await getJson(`/api/hqplayer/profiles?${new URLSearchParams(target)}`); } catch {}
    if (asked !== profileRequest) return;
    state.profiles = data?.available ? data : null;
    render();
  }

  function chips(card) {
    const list = [];
    if (state.system === "roon") list.push(...(state.source?.chips || (state.source?.format ? [state.source.format] : [])));
    if (state.system === "lyrion") list.push(...model.formatChips(state.lyrionStatus?.nowPlaying?.details, state.lyrionStatus?.nowPlaying?.source));
    const { type, family, rest } = formatBadge.split(list[0]);
    if (type) list.splice(0, 1, ...(rest ? [rest] : []));
    $("tvChips").innerHTML = formatBadge.badge({ type, family });
    $("tvChips").append(...list.map((text) => { const span = document.createElement("span"); span.textContent = text; return span; }));
  }

  function seekHeld() {
    return model.seekHeld(state.seekHold, state.card, Date.now());
  }

  function holdSeek(ms) {
    state.seekHold = { key: state.card?.trackKey || "", until: ms ? Date.now() + ms : 0 };
  }

  function crossfade(selector, url) {
    const layers = [...document.querySelectorAll(selector)];
    const shown = layers.find((layer) => layer.classList.contains("tvShown"));
    const next = layers.find((layer) => layer !== shown) || layers[0];
    if (url) next.style.backgroundImage = `url("${url.replace(/"/g, "%22")}")`;
    shown?.classList.remove("tvShown");
    if (url) next.classList.add("tvShown");
  }

  const artistArt = { enabled: false, artist: "", found: null, photo: "", logo: "", drawn: "", turn: 0, turnedAt: 0, failed: new Set() };

  const REMEMBERED_ARTISTS = 300;

  function artistChoices() {
    try { return JSON.parse(store.get("artistArt.choices", "{}")) || {}; } catch { return {}; }
  }

  function lastPhotos() {
    try { return new Map(JSON.parse(store.get("artistArt.last", "[]"))); } catch { return new Map(); }
  }

  function rememberPhoto() {
    const { artist, photos, choice, rotate, turn } = artistArtSettings();
    if (!artist || photos < 2 || choice || !(rotate > 0)) return;
    const last = lastPhotos();
    last.delete(artist);
    last.set(artist, turn % photos);
    store.set("artistArt.last", JSON.stringify([...last].slice(-REMEMBERED_ARTISTS)));
  }

  function artistArtSettings() {
    const photos = artistArt.found?.photos || [];
    const settings = { enabled: artistArt.enabled, on: store.get("artistArt.on", "1") === "1", artist: artistArt.artist, photos: photos.length, logo: !!artistArt.found?.logo, choice: artistChoices()[artistArt.artist] || "", turn: artistArt.turn, failed: artistArt.failed, rotate: Number(store.get("artistArt.rotate", String(model.ROTATE_AFTER_MS))) || 0 };
    return { ...settings, shown: photos.indexOf(model.artistArtView(artistArt.found, settings).photo) };
  }

  function restartPhotos() {
    artistArt.turn = 0;
    artistArt.turnedAt = Date.now();
    artistArt.failed.clear();
  }

  function setArtistRotate(ms) {
    store.set("artistArt.rotate", String(ms));
    artistArt.turnedAt = Date.now();
  }

  function turnPhoto() {
    const { rotate, photos, choice } = artistArtSettings();
    if (!model.photoTurnDue({ every: rotate, turnedAt: artistArt.turnedAt, now: Date.now(), photos, choice, view: state.view, menuOpen: !$("tvMenu").hidden })) return;
    artistArt.turn += 1;
    artistArt.turnedAt = Date.now();
    rememberPhoto();
    render();
  }

  function setArtistArt({ on, choice }) {
    if (on !== undefined) store.set("artistArt.on", on ? "1" : "0");
    if (choice !== undefined && artistArt.artist) {
      const choices = artistChoices();
      delete choices[artistArt.artist];
      if (choice && choice !== "0") choices[artistArt.artist] = choice;
      store.set("artistArt.choices", JSON.stringify(choices));
      restartPhotos();
      rememberPhoto();
    }
    artistChanged();
    render();
  }

  function artistChanged() {
    const artist = state.card?.title && store.get("artistArt.on", "1") === "1" ? state.card.artist : "";
    if (!artistArt.enabled || artist === artistArt.artist) return;
    artistArt.artist = artist;
    artistArt.found = null;
    restartPhotos();
    if (!artist) return;
    getJson(`/api/artist-art?name=${encodeURIComponent(artist)}`)
      .then((found) => {
        if (artistArt.artist !== artist) return;
        artistArt.found = found;
        const { rotate, choice, photos } = artistArtSettings();
        artistArt.turn = model.photoStart({ every: rotate, choice, last: lastPhotos().get(artist), photos });
        artistArt.turnedAt = Date.now();
        rememberPhoto();
        render();
      })
      .catch(() => setTimeout(() => { if (artistArt.artist === artist && !artistArt.found) { artistArt.artist = ""; artistChanged(); } }, 65000));
  }

  function showPhoto(url) {
    if (url === artistArt.photo) return;
    artistArt.photo = url;
    const show = () => { if (artistArt.photo === url) { crossfade(".tvArtistPhoto", url); document.body.classList.toggle("tvPhotoOn", !!url); } };
    if (!url) return show();
    const photo = new Image();
    photo.onload = show;
    photo.onerror = () => { if (artistArt.photo === url) { artistArt.failed.add(url); render(); } };
    photo.src = url;
  }

  function showLogo(url) {
    if (url === artistArt.logo) return;
    artistArt.logo = url;
    artistArt.drawn = "";
    if (!url) return;
    const logo = new Image();
    logo.onload = () => {
      if (artistArt.logo !== url) return;
      const scale = Math.min(1, 800 / Math.max(logo.naturalWidth, logo.naturalHeight));
      const sheet = document.createElement("canvas");
      sheet.width = Math.max(1, Math.round(logo.naturalWidth * scale));
      sheet.height = Math.max(1, Math.round(logo.naturalHeight * scale));
      const pen = sheet.getContext("2d", { willReadFrequently: true });
      pen.drawImage(logo, 0, 0, sheet.width, sheet.height);
      const box = model.logoBounds(pen.getImageData(0, 0, sheet.width, sheet.height).data, sheet.width, sheet.height);
      if (!box) return;
      const canvas = $("tvArtistLogo");
      canvas.width = box.width;
      canvas.height = box.height;
      canvas.getContext("2d").drawImage(sheet, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
      canvas.style.setProperty("--ratio", String(box.width / box.height));
      canvas.classList.toggle("tvLogoDark", box.dark);
      artistArt.drawn = url;
      render();
    };
    logo.src = url;
  }

  function renderArtistArt(view) {
    const current = artistArt.found && !view.empty && view.artist === artistArt.artist;
    const wanted = model.artistArtView(current ? artistArt.found : null, artistArtSettings());
    showPhoto(state.view === "now" ? wanted.photo : "");
    showLogo(wanted.logo);
    const drawn = !!wanted.logo && artistArt.drawn === wanted.logo;
    $("tvArtistLogo").hidden = !drawn;
    $("tvArtistLogo").setAttribute("aria-label", view.artist || "");
    $("tvArtist").hidden = drawn;
  }

  const lyrics = { key: "", data: null, shown: "", line: -2, offset: -1, peaks: null, colorFor: "", song: "", songSince: 0 };
  const RADIO_NOTE_MS = 15000;
  const VISUALIZERS = ["off", "bars", "glow", "both"], VIZ_BARS = 40;

  function lyricsSettings() {
    const visualizer = store.get("visualizer", "off");
    return { on: store.get("lyrics.on", "0") === "1", visualizer: VISUALIZERS.includes(visualizer) ? visualizer : "off" };
  }

  function setLyrics(on) {
    store.set("lyrics.on", on ? "1" : "0");
    lyricsChanged();
    render();
  }

  function setVisualizer(choice) {
    store.set("visualizer", VISUALIZERS.includes(choice) ? choice : "off");
    render();
  }

  function lyricsChanged() {
    const card = state.card, live = !!card?.live, song = card ? [card.id, card.title, card.artist].join("|") : "";
    if (song !== lyrics.song) { lyrics.song = song; lyrics.songSince = Date.now(); }
    const query = lyricsSettings().on ? model.lyricsQuery(card) : null;
    const key = query ? JSON.stringify([live, query]) : "";
    if (key === lyrics.key) return;
    lyrics.key = key;
    lyrics.data = null;
    if (!query) return;
    getJson(`/api/lyrics?${new URLSearchParams(query)}`)
      .then((found) => { if (lyrics.key === key) { lyrics.data = live ? model.untimed(found) : found; render(); } })
      .catch(() => setTimeout(() => { if (lyrics.key === key && !lyrics.data) { lyrics.key = ""; lyricsChanged(); } }, 65000));
  }

  function positionNow() {
    const card = state.card;
    if (!card || !(card.duration > 0)) return 0;
    const drift = card.state === "playing" ? Math.max(0, (Date.now() - state.receivedAt) / 1000) : 0;
    return Math.min(card.duration, card.position + drift);
  }

  function renderLyrics(view) {
    const data = lyricsSettings().on && !view.empty ? lyrics.data : null;
    const showing = !!(data?.found && !data.instrumental && data.lines?.length);
    document.body.classList.toggle("tvLyricsOn", showing && state.view === "now");
    const unknownRadio = lyricsSettings().on && !view.empty && !lyrics.key && !!state.card?.live && Date.now() - lyrics.songSince > RADIO_NOTE_MS;
    const note = data?.instrumental ? "Instrumental" : unknownRadio || (data && !data.found) ? "No Lyrics Found" : "";
    $("tvLyricsNote").textContent = note;
    $("tvLyricsNote").hidden = !note;
    if (!showing) { if (lyrics.shown) { $("tvLyricsLines").replaceChildren(); lyrics.shown = ""; } return; }
    const title = document.createElement("b");
    title.textContent = view.title;
    $("tvLyricsHead").replaceChildren(title, ...(view.artist ? [` · ${view.artist}`] : []), ...(data.synced ? [] : [Object.assign(document.createElement("span"), { textContent: "Not Timed" })]));
    if (lyrics.shown !== lyrics.key) {
      $("tvLyricsLines").classList.toggle("tvLyricsPlain", !data.synced);
      $("tvLyricsLines").replaceChildren(...data.lines.map((line) => { const row = document.createElement("p"); row.textContent = line.text || "♪"; return row; }));
      lyrics.shown = lyrics.key;
      lyrics.line = -2;
      lyrics.offset = -1;
    }
    placeLyrics();
  }

  function placeLyrics() {
    const data = lyrics.data, box = $("tvLyrics"), lines = $("tvLyricsLines");
    if (!document.body.classList.contains("tvLyricsOn") || !data?.lines || !box.clientHeight) return;
    let offset;
    if (data.synced) {
      const line = model.lyricLine(data, positionNow());
      if (line === lyrics.line && lyrics.offset >= 0) return;
      lyrics.line = line;
      [...lines.children].forEach((row, i) => { row.classList.toggle("tvLyricNow", i === line); row.classList.toggle("tvLyricPast", i < line); });
      const row = lines.children[Math.max(0, line)];
      offset = row ? Math.max(0, row.offsetTop + row.offsetHeight / 2 - box.clientHeight * 0.4) : 0;
    } else {
      const card = state.card, length = card?.live ? card.songLength : card?.duration;
      const seconds = card?.live ? (Date.now() - lyrics.songSince) / 1000 : positionNow();
      const fraction = length > 0 ? Math.min(1, seconds / length) : 0;
      offset = Math.round(fraction * Math.max(0, lines.scrollHeight - box.clientHeight));
      if (Math.abs(offset - lyrics.offset) < 2) return;
    }
    lyrics.offset = offset;
    lines.style.transform = `translateY(${-offset}px)`;
  }

  function vizColor(url) {
    if (url === lyrics.colorFor) return;
    lyrics.colorFor = url;
    const frame = document.querySelector(".tvArtFrame");
    frame.style.removeProperty("--viz-color");
    if (!url || !url.startsWith("/api/")) return;
    const picture = new Image();
    picture.onload = () => {
      if (lyrics.colorFor !== url) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 24;
        const pen = canvas.getContext("2d", { willReadFrequently: true });
        pen.drawImage(picture, 0, 0, 24, 24);
        const color = model.artGlow(pen.getImageData(0, 0, 24, 24).data);
        if (color) frame.style.setProperty("--viz-color", color);
      } catch {}
    };
    picture.src = url;
  }

  function renderViz() {
    const { visualizer } = lyricsSettings(), card = state.card;
    const ready = state.view === "now" && !!card?.title && card.duration > 0 && !!lyrics.peaks;
    const bars = ready && (visualizer === "bars" || visualizer === "both");
    const glow = ready && (visualizer === "glow" || visualizer === "both");
    document.body.classList.toggle("tvVizBars", bars);
    document.body.classList.toggle("tvVizGlow", glow);
    if (!bars && !glow) return;
    const quiet = card.state === "playing" ? 1 : 0.35, levels = model.vizLevels(lyrics.peaks, positionNow(), card.duration, VIZ_BARS) || [];
    if (bars) {
      const box = $("tvViz");
      if (box.children.length !== VIZ_BARS) box.replaceChildren(...Array.from({ length: VIZ_BARS }, () => document.createElement("i")));
      levels.forEach((level, i) => { box.children[i].style.transform = `scaleY(${(0.06 + 0.94 * level * quiet).toFixed(3)})`; });
    }
    if (glow) document.querySelector(".tvArtFrame").style.setProperty("--viz", ((levels[VIZ_BARS / 2] || 0) * quiet).toFixed(3));
  }

  function swapAnimation() {
    const main = document.querySelector(".tvMain");
    main.classList.remove("tvSwap");
    void main.offsetWidth;
    main.classList.add("tvSwap");
    clearTimeout(swapAnimation.timer);
    swapAnimation.timer = setTimeout(() => main.classList.remove("tvSwap"), 1600);
  }

  function render() {
    const card = state.card;
    const view = model.view(card, Date.now(), state.receivedAt);
    document.querySelectorAll("[data-tv-system]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.tvSystem === state.system)));
    roomButtons();
    $("tvState").textContent = view.stateLabel;
    $("tvState").dataset.state = card?.state || "";
    $("tvTitle").textContent = view.title;
    $("tvArtist").textContent = view.artist || "";
    $("tvAlbum").textContent = view.album || "";
    renderArtistArt(view);
    renderLyrics(view);
    vizColor(view.art || "");
    const art = $("tvArt");
    if (view.art) { if (art.getAttribute("src") !== view.art) { art.src = view.art; crossfade(".tvBackdropLayer", view.art); } }
    else if (art.hasAttribute("src")) { art.removeAttribute("src"); crossfade(".tvBackdropLayer", ""); }
    art.hidden = !view.art;
    $("tvArtEmpty").hidden = !!view.art;
    $("tvArtEmpty").textContent = card ? "No Artwork" : (state.system === "roon" ? "Waiting for Roon" : "Waiting for Lyrion");
    const stars = $("tvStars");
    stars.hidden = !view.stars;
    if (view.stars) stars.innerHTML = `${"★".repeat(view.stars)}<span class="off">${"★".repeat(5 - view.stars)}</span>`;
    const h = state.system === "roon" ? state.hqplayer : card?.hqplayer;
    chips(card);
    chainLine(card, h);
    signalLine(view.empty ? null : h);
    const upNext = $("tvUpNext");
    upNext.hidden = !view.upNext;
    if (view.upNext) {
      const [first, ...rest] = view.upNext.split(" · ");
      const label = /queued|left$/.test(first) ? "" : first;
      upNext.replaceChildren("Up Next: ");
      if (label) { const bold = document.createElement("b"); bold.textContent = label; upNext.append(bold); }
      const tail = (label ? rest : [first, ...rest]).join(" · ");
      if (tail) upNext.append(`${label ? " · " : ""}${tail}`);
    }
    document.body.dataset.playing = String(view.playing);
    window.RabbitHoleTv?.setPlaying?.(!!view.playing);
    document.querySelectorAll("[data-tv-play-icon]").forEach((icon) => icon.setAttribute("d", view.playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M7 5v14l11-7z"));
    document.querySelectorAll('[data-tv-control="playpause"]').forEach((button) => button.setAttribute("aria-label", view.playing ? "Pause" : "Play"));
    document.querySelectorAll("[data-tv-view]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.tvView === state.view)));
    $("tvNowView").hidden = state.view !== "now";
    $("tvBrowseView").hidden = state.view !== "browse";
    const miniArt = $("tvMiniArt");
    if (view.art) { if (miniArt.getAttribute("src") !== view.art) miniArt.src = view.art; } else miniArt.removeAttribute("src");
    miniArt.hidden = !view.art;
    $("tvMiniTitle").textContent = view.title;
    $("tvMiniSub").textContent = [view.artist, view.room].filter(Boolean).join(" · ");
    $("tvMiniProgress").style.width = `${card?.duration ? Math.min(100, (view.seekValue / view.seekMax) * 100) : 0}%`;
    document.querySelectorAll("[data-tv-control]").forEach((button) => { button.disabled = !card; });
    const seek = $("tvSeek");
    seek.disabled = !view.seekable;
    seek.max = String(view.seekMax);
    if (!seekHeld()) {
      seek.value = String(view.seekValue);
      $("tvElapsed").textContent = view.elapsed;
    }
    $("tvTotal").textContent = view.total;
    seek.dispatchEvent(new Event("input"));
    $("tvVolume").hidden = !card?.volume && !view.volumeFixed;
    $("tvVolumeText").textContent = view.volumeFixed ? "" : view.volumeText || (card?.volume?.muted ? "Muted" : "Volume");
    $("tvVolumeText").hidden = !!view.volumeFixed;
    $("tvVolumeFixed").hidden = !view.volumeFixed;
    document.querySelectorAll("[data-tv-volume]").forEach((button) => { button.hidden = !!view.volumeFixed; });
    if (resumeFocus && $("tvMenu").hidden) {
      const resumed = document.querySelector(resumeFocus);
      if (focusable(resumed)) { resumeFocus = ""; state.userMoved = true; return focus(resumed); }
    }
    if (!state.userMoved || (state.focused && (!state.focused.isConnected || !focusable(state.focused)))) focus(defaultFocus());
  }

  function loadWave(url, waveFor, triesLeft) {
    getJson(url)
      .then((result) => {
        if (waveKey !== waveFor) return;
        if (!result?.peaks && triesLeft > 1) return void setTimeout(() => { if (waveKey === waveFor) loadWave(url, waveFor, triesLeft - 1); }, WAVE_RETRY_MS);
        wave.setPeaks(result?.peaks || null);
        lyrics.peaks = Array.isArray(result?.peaks) && result.peaks.length ? result.peaks : null;
        $("tvWaveNote").textContent = model.waveNote(result);
      })
      .catch(() => {});
  }

  function trackChanged() {
    const card = state.card;
    const key = card?.trackKey || "";
    if (key === state.trackKey) return;
    if (model.trackSwap(state.trackKey, key)) swapAnimation();
    state.trackKey = key;
    const nextWave = card?.waveform || "";
    const nextKey = nextWave ? `${key}|${nextWave}` : "";
    if (nextKey !== waveKey) {
      waveKey = nextKey;
      wave.setPeaks(null);
      lyrics.peaks = null;
      $("tvWaveNote").textContent = "";
      if (nextWave) loadWave(nextWave, nextKey, WAVE_TRIES);
    }
    refreshHqplayer();
  }

  let shownSource = "";
  function sourceChanged() {
    const card = state.card;
    const sourceKey = card && state.system === "roon" && card.title ? `${card.id}|${card.trackKey}|${card.state === "playing"}` : "";
    if (sourceKey === shownSource) return;
    shownSource = sourceKey;
    state.source = null;
    if (!sourceKey) return;
    getJson(`/api/roon/source-format?zone_id=${encodeURIComponent(card.id)}`)
      .then((result) => { if (shownSource === sourceKey && result?.format) { state.source = result; render(); } })
      .catch(() => {});
  }

  function profilesChanged() {
    if (JSON.stringify(hqplayerTarget()) !== profileTarget) void refreshProfiles();
  }

  let hqRequest = 0;
  async function refreshHqplayer() {
    const card = state.card;
    if (state.system !== "roon" || !card) { state.hqplayer = null; return; }
    const asked = ++hqRequest;
    try {
      const result = await getJson(`/api/roon/hqplayer?zone=${encodeURIComponent(card.room)}`);
      if (asked === hqRequest) { state.hqplayer = result.hqplayer || null; render(); }
    } catch {
      if (asked === hqRequest) { state.hqplayer = null; render(); }
    }
  }

  function applyRoon(payload) {
    if (!payload || !Array.isArray(payload.zones)) return;
    state.zones = payload.zones;
    state.roonConnected = payload.connected !== false;
    state.lastEventAt = Date.now();
    if (state.system !== "roon") return;
    const zone = model.pickZone(state.zones, store.get("roonZone"));
    state.card = model.roonCard(zone);
    state.receivedAt = Date.now();
    trackChanged();
    artistChanged();
    lyricsChanged();
    sourceChanged();
    profilesChanged();
    render();
  }

  let lyrionRequest = 0;
  async function refreshLyrion() {
    if (state.system !== "lyrion") return;
    const asked = ++lyrionRequest;
    try {
      if (!state.players.length || Date.now() - (state.playersAt || 0) > 30000) {
        const result = await getJson("/api/lyrion/players");
        state.players = result.players || [];
        state.lyrionSelected = result.selectedPlayer || "";
        state.playersAt = Date.now();
      }
      const player = model.pickPlayer(state.players, store.get("lyrionPlayer"), state.lyrionSelected);
      if (!player) { state.card = null; render(); return; }
      const status = await getJson(`/api/lyrion/status?playerId=${encodeURIComponent(player.id)}`);
      if (asked !== lyrionRequest || state.system !== "lyrion") return;
      state.lyrionStatus = status;
      state.card = model.lyrionCard(status);
      state.receivedAt = Date.now();
      trackChanged();
      artistChanged();
      lyricsChanged();
      profilesChanged();
      render();
    } catch (error) {
      if (asked === lyrionRequest) say(error.message);
    }
  }

  function setView(next) {
    if (next === state.view) return;
    state.view = next;
    store.set("view", next);
    if (next === "browse") window.tvBrowse?.show();
    render();
    if (!state.focused || !focusable(state.focused)) focus(defaultFocus());
  }

  function setSystem(system) {
    if (system === state.system) return;
    state.system = system;
    store.set("system", system);
    state.card = null; state.trackKey = ""; state.hqplayer = null; state.profiles = null; profileTarget = ""; state.lyrionStatus = null;
    if (system === "roon") applyRoon({ zones: state.zones, connected: state.roonConnected });
    else { render(); void refreshLyrion(); }
    window.tvBrowse?.contextChanged();
  }

  function chooseRoom(id) {
    if (state.system === "roon") { store.set("roonZone", id); applyRoon({ zones: state.zones, connected: state.roonConnected }); }
    else { store.set("lyrionPlayer", id); state.card = null; render(); void refreshLyrion(); }
    window.tvBrowse?.contextChanged();
  }

  async function act(work) {
    try { await work(); } catch (error) { say(error.message || "That did not work."); }
    if (state.system === "lyrion") void refreshLyrion();
  }

  function control(action) {
    const card = state.card;
    if (!card) return;
    if (action === "forward" || action === "rewind") return seekBy(action === "forward" ? 10 : -10);
    return act(() => state.system === "roon"
      ? postJson("/api/control", { zoneId: card.id, control: action })
      : postJson("/api/lyrion/control", { playerId: card.id, action }));
  }

  function seekTo(seconds) {
    const card = state.card;
    if (!card || !card.canSeek) return;
    const target = Math.max(0, Math.min(card.duration, Math.round(seconds)));
    holdSeek(2500);
    $("tvSeek").value = String(target);
    $("tvElapsed").textContent = model.clock(target);
    $("tvSeek").dispatchEvent(new Event("input"));
    return act(() => state.system === "roon"
      ? postJson("/api/seek", { zoneId: card.id, seconds: target })
      : postJson("/api/lyrion/seek", { playerId: card.id, seconds: target }));
  }

  function seekBy(delta) {
    const base = seekHeld() ? Number($("tvSeek").value) : model.view(state.card, Date.now(), state.receivedAt).seekValue;
    return seekTo(base + delta);
  }

  function volume(direction) {
    const card = state.card;
    if (!card?.volume) return;
    return act(() => state.system === "roon"
      ? postJson("/api/volume", { outputId: card.volume.outputId, how: "relative_step", value: direction })
      : postJson("/api/lyrion/volume", { playerId: card.id, step: direction * 2 }));
  }

  function focusable(element) {
    return !!element && !element.disabled && !element.closest("[hidden]") && element.getClientRects().length > 0;
  }

  function scope() {
    const menu = $("tvMenu");
    return menu.hidden ? document : menu;
  }

  function candidates() {
    return [...scope().querySelectorAll("[data-tv-focus]")].filter(focusable);
  }

  function defaultFocus() {
    if (!$("tvMenu").hidden) return candidates()[0] || null;
    if (state.view === "browse") { const chosen = window.tvBrowse?.defaultFocus(); if (focusable(chosen)) return chosen; }
    const play = $("tvNowView").querySelector('[data-tv-control="playpause"]');
    return focusable(play) ? play : candidates()[0] || null;
  }

  function reloadKeepingFocus(element) {
    const selector = model.focusSelector(element?.id, element ? [...element.attributes].map((attribute) => attribute.name) : []);
    try { if (selector) sessionStorage.setItem(RESUME_FOCUS, selector); } catch {}
    location.reload();
  }

  function focus(element) {
    if (!element) return;
    state.focused?.classList.remove("tvFocus");
    state.focused = element;
    element.classList.add("tvFocus");
    element.focus({ preventScroll: true });
    element.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    window.tvBrowse?.focused(element);
  }

  function move(direction) {
    state.userMoved = true;
    const from = state.focused && focusable(state.focused) ? state.focused : null;
    if (!from) return focus(defaultFocus());
    const shortcut = direction === "up" && (from.closest("[data-tv-up]")?.dataset.tvUp || "").split(" ").map($).find(focusable);
    if (shortcut) return focus(shortcut);
    const rect = from.getBoundingClientRect();
    const pick = (elements) => {
      const list = elements.map((element) => ({ element, rect: element.getBoundingClientRect() }));
      return model.nextFocus({ left: rect.left, top: rect.top, width: rect.width, height: rect.height, self: list.find((item) => item.element === from) }, list, direction, { reach: window.innerHeight * 0.4 });
    };
    const grid = (direction === "up" || direction === "down") && from.closest("#tvGrid");
    const best = (grid && pick([...grid.querySelectorAll("[data-tv-focus]")].filter(focusable))) || pick(candidates());
    if (best) focus(best.element);
  }

  function goBack() {
    if (wake()) return true;
    if (window.tvBrowse?.back()) return true;
    if (state.view === "browse") { setView("now"); return true; }
    return false;
  }

  function activate(element) {
    if (!element) return;
    if (element.dataset.tvView) return setView(element.dataset.tvView);
    if (element.dataset.tvSearchOpen !== undefined) { setView("browse"); return window.tvBrowse?.openSearch(); }
    if (window.tvBrowse?.activate(element)) return;
    if (element.dataset.tvSystem) return setSystem(element.dataset.tvSystem);
    if (element.id === "tvRoom") return window.tvBrowse?.openRooms(element);
    if (element.id === "tvProfile") return window.tvBrowse?.openProfiles(element);
    if (element.id === "tvPages") return window.tvBrowse?.openPages(element);
    if (element.id === "tvUpNext") return window.tvBrowse?.openQueue(element);
    if (element.dataset.tvControl) return control(element.dataset.tvControl);
    if (element.dataset.tvVolume) return volume(Number(element.dataset.tvVolume));
  }

  let lastInput = Date.now();
  function idleAfter() {
    const saved = Number(store.get("idleAfter", String(model.AMBIENT_AFTER_MS)));
    return Number.isFinite(saved) && saved >= 0 ? saved : model.AMBIENT_AFTER_MS;
  }
  function ambient(on) {
    if (document.body.classList.contains("tvAmbientOn") === on) return;
    document.body.classList.toggle("tvAmbientOn", on);
  }
  function wake() {
    lastInput = Date.now();
    if (!document.body.classList.contains("tvAmbientOn")) return false;
    ambient(false);
    return true;
  }
  function returnAfter() {
    const saved = Number(store.get("returnAfter", String(model.RETURN_AFTER_MS)));
    return Number.isFinite(saved) && saved >= 0 ? saved : model.RETURN_AFTER_MS;
  }
  setInterval(() => {
    if (model.returnDue({ lastInput, now: Date.now(), view: state.view, menuOpen: !$("tvMenu").hidden }, returnAfter())) {
      window.tvBrowse?.leave();
      if (state.view === "now") focus(defaultFocus());
      else setView("now");
    }
    ambient(model.ambientDue({ lastInput, now: Date.now(), view: state.view, menuOpen: !$("tvMenu").hidden, editing: document.activeElement?.tagName === "INPUT" }, idleAfter()));
  }, 5000);

  document.addEventListener("keydown", (event) => {
    const woke = wake();
    const action = model.keyAction(event);
    if (action) { event.preventDefault(); return void control(action); }
    if (woke) { event.preventDefault(); return; }
    const direction = model.keyDirection(event);
    if (direction) {
      event.preventDefault();
      return move(direction);
    }
    if (model.isBack(event) && !(event.key === "Backspace" && event.target?.tagName === "INPUT")) {
      event.preventDefault();
      goBack();
      return;
    }
    if (event.key === "Enter" || event.keyCode === 23 || event.keyCode === 13) {
      event.preventDefault();
      if (!state.focused || !focusable(state.focused)) return focus(defaultFocus());
      activate(state.focused);
    }
  });

  document.addEventListener("click", (event) => {
    if (wake()) return;
    const element = event.target.closest("[data-tv-focus]");
    if (!element) return;
    state.userMoved = true;
    focus(element);
    activate(element);
  });

  $("tvSeek").addEventListener("input", (event) => {
    if (!event.isTrusted) return;
    holdSeek(60000);
    $("tvElapsed").textContent = model.clock(event.target.value);
  });
  $("tvSeek").addEventListener("change", (event) => { holdSeek(0); seekTo(Number(event.target.value)); });

  function tick() {
    $("tvClock").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    $("tvAmbientClock").textContent = $("tvClock").textContent;
    turnPhoto();
    if (state.card?.state === "playing") render();
  }

  function voiceSearch(text) {
    if (state.view !== "browse") setView("browse");
    return window.tvBrowse?.searchFor(text) || false;
  }

  function voicePlay(text) {
    if (state.view !== "browse") setView("browse");
    return window.tvBrowse?.playFor(text) || false;
  }

  const events = new EventSource("/api/events?compact=1&tv=1");
  let pageBuild = "";
  events.addEventListener("build", (event) => {
    try {
      const build = String(JSON.parse(event.data).build || "");
      if (pageBuild && build && build !== pageBuild) reloadKeepingFocus(document.activeElement);
      else if (build) pageBuild = build;
    } catch {}
  });
  events.addEventListener("voice", (event) => { wake(); try { const voice = JSON.parse(event.data); if (voice.action === "play") voicePlay(voice.query); else voiceSearch(voice.query); } catch {} });
  events.onmessage = (event) => { try { applyRoon(JSON.parse(event.data)); } catch { say("Rabbit Hole sent an unreadable update."); } };
  events.onerror = () => { if (Date.now() - state.lastEventAt > 8000) getJson("/api/status/live").then(applyRoon).catch(() => {}); };

  const WEATHER_PARTS = {
    sun: ["wxRays", "wxSun"],
    moon: ["wxMoon"],
    "sun-cloud": ["wxRays wxBehind", "wxSun wxBehind", "wxCloud"],
    "moon-cloud": ["wxMoon wxBehind", "wxCloud"],
    cloudy: ["wxCloud wxBack", "wxCloud"],
    fog: ["wxFog", "wxFog", "wxFog"],
    drizzle: ["wxCloud", "wxDrop", "wxDrop"],
    rain: ["wxCloud", "wxDrop", "wxDrop", "wxDrop"],
    snow: ["wxCloud", "wxFlake", "wxFlake", "wxFlake"],
    thunder: ["wxCloud", "wxBolt", "wxDrop", "wxDrop"]
  };

  function renderWeather(chip) {
    const box = $("tvWeather");
    box.hidden = !chip;
    if (!chip) { $("tvAmbientWeather").replaceChildren(); return; }
    const icon = $("tvWx");
    if (icon.dataset.icon !== chip.icon) {
      icon.dataset.icon = chip.icon;
      icon.replaceChildren(...WEATHER_PARTS[chip.icon].map((name) => { const part = document.createElement("i"); part.className = name; return part; }));
    }
    $("tvWeatherTemp").textContent = chip.temperature;
    $("tvWeatherLabel").textContent = chip.label;
    $("tvWeatherRange").textContent = chip.range ? `· ${chip.range}` : "";
    fitWeather();
    $("tvAmbientWeather").replaceChildren(...[...box.children].map((node) => {
      const copy = node.cloneNode(true);
      [copy, ...copy.querySelectorAll("[id]")].forEach((part) => part.removeAttribute("id"));
      return copy;
    }));
    box.title = chip.label;
  }

  async function refreshWeather() {
    try { renderWeather(model.weatherChip(await getJson("/api/weather"))); } catch { renderWeather(null); }
  }

  setInterval(tick, 1000);
  setInterval(() => { if (!document.hidden) { placeLyrics(); renderViz(); } }, 100);
  setInterval(() => { if (!document.hidden) void refreshWeather(); }, 600000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void refreshWeather(); });
  void refreshWeather();
  setInterval(() => { if (state.system === "lyrion" && !document.hidden) void refreshLyrion(); }, 2000);
  setInterval(() => { if (state.system === "roon" && state.card?.state === "playing" && !document.hidden) void refreshHqplayer(); }, 5000);
  setInterval(() => { if (Date.now() - state.lastEventAt > 15000) getJson("/api/status/live").then(applyRoon).catch(() => {}); }, 5000);

  setInterval(() => { if (!document.hidden) void refreshProfiles(); }, 15000);
  void refreshPages();
  setInterval(() => { if (!document.hidden) void refreshPages(); }, 600000);

  window.tvApp = {
    state, getJson, postJson, say, focus, defaultFocus, focusable, render, back: goBack, rooms, chooseRoom, current: () => state.card?.id || "",
    refreshLyrion: () => refreshLyrion(),
    reloadKeepingFocus,
    idleAfter,
    setIdleAfter: (ms) => { store.set("idleAfter", String(ms)); lastInput = Date.now(); },
    returnAfter,
    setReturnAfter: (ms) => { store.set("returnAfter", String(ms)); lastInput = Date.now(); },
    artistArt: artistArtSettings,
    setArtistArt,
    setArtistRotate,
    lyrics: lyricsSettings,
    setLyrics,
    setVisualizer,
    queue: () => {
      if (state.system === "lyrion") return { system: "lyrion", status: state.lyrionStatus, total: Number(state.lyrionStatus?.queueCount) || 0 };
      const zone = state.zones.find((item) => item.zone_id === state.card?.id);
      return { system: "roon", zone, total: Number(zone?.queue_items_remaining) || 0 };
    },
    voiceSearch,
    target: () => (state.system === "roon" ? { zoneId: state.card?.id || "" } : { playerId: state.card?.id || "" }),
    hqplayerTarget, refreshProfiles: () => { void refreshProfiles(); void refreshHqplayer(); }
  };

  getJson("/api/artist-art").then((answer) => { artistArt.enabled = answer.enabled === true; artistChanged(); }).catch(() => {});
  tick();
  render();
  if (!state.focused || !focusable(state.focused)) focus(defaultFocus());
  getJson("/api/status/live").then(applyRoon).catch((error) => say(error.message));
  if (state.system === "lyrion") void refreshLyrion();
})();
