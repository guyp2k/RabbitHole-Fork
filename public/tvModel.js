"use strict";
(function (root, factory) {
  const model = factory();
  if (typeof module === "object" && module.exports) module.exports = model;
  else root.tvModel = model;
})(typeof self !== "undefined" ? self : this, function () {
  const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
  const STATE_LABELS = { playing: "Playing", paused: "Paused", stopped: "Stopped", loading: "Loading" };
  const STARS = { love: 5, like: 4, ok: 3, dislike: 2, never: 1 };

  function clock(seconds) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60), secs = total % 60;
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}` : `${minutes}:${String(secs).padStart(2, "0")}`;
  }

  function roonSummary(now = {}) {
    const lookup = now.radio_lookup || {}, enriched = now.radio_enrichment || {};
    if (lookup.title && lookup.artist) return { title: clean(lookup.title), artist: clean(lookup.artist), album: clean(enriched.album || lookup.album) };
    if (enriched.title && enriched.artist) return { title: clean(enriched.title), artist: clean(enriched.artist), album: clean(enriched.album || now.three_line?.line3) };
    return {
      title: clean(now.two_line?.line1 || now.three_line?.line1 || now.one_line?.line1),
      artist: clean(now.two_line?.line2 || now.three_line?.line2 || now.one_line?.line2),
      album: clean(now.three_line?.line3)
    };
  }

  function metadataArtAllowed(now = {}, metadata = {}) {
    const roonMs = Number(now.length || 0) * 1000, metadataMs = Number(metadata.durationMs || 0);
    if (!(roonMs > 0) || !(metadataMs > 0)) return true;
    return Math.abs(roonMs - metadataMs) <= Math.max(30000, roonMs * 0.12);
  }

  function roonArt(now = {}) {
    const radio = now.radio_enrichment || {}, metadata = now.metadata_enrichment || {};
    const allowed = metadataArtAllowed(now, metadata);
    const meta = allowed ? [metadata.sourceImageUrl, metadata.imageUrl] : [];
    const roon = now.image_key ? `/api/roon/image/${encodeURIComponent(now.image_key)}?width=720&height=720` : "";
    const list = now.radio_lookup ? [...meta, radio.sourceImageUrl, radio.imageUrl, roon] : [roon, ...meta, radio.sourceImageUrl, radio.imageUrl];
    return list.map(clean).find((url) => /^(https?:\/\/|\/api\/)/.test(url)) || "";
  }

  function roonUpNext(zone = {}, summary = {}) {
    if (zone.now_playing?.radio_lookup) return "";
    const items = Array.isArray(zone.queue?.items) ? zone.queue.items : [];
    const playingTitle = clean(summary.title).toLowerCase();
    const rest = items.length && playingTitle && clean(items[0].title).toLowerCase().startsWith(playingTitle) ? items.slice(1) : items;
    const count = Number(zone.queue_items_remaining);
    const left = Number(zone.queue_time_remaining);
    const parts = [];
    if (rest[0]?.title) parts.push(clean(rest[0].title));
    if (Number.isFinite(count) && count > 0) parts.push(`${count} queued`);
    if (Number.isFinite(left) && left > 0) parts.push(`${clock(left)} left`);
    return parts.length ? parts.join(" · ") : "";
  }

  function roonVolume(zone = {}) {
    const output = (zone.outputs || []).find((candidate) => candidate.volume) || null;
    const volume = output?.volume;
    if (!volume) return null;
    return { outputId: output.output_id, value: volume.value ?? null, min: volume.min ?? 0, max: volume.max ?? 100, step: volume.step ?? 1, type: volume.type || "", muted: !!volume.is_muted };
  }

  function radioSongLength(now) {
    const enriched = now.radio_enrichment || {};
    const ms = Number(now.radio_lookup?.durationMs) || (enriched.verified ? Number(enriched.durationMs) : 0);
    return ms > 0 ? ms / 1000 : 0;
  }

  function roonCard(zone) {
    if (!zone) return null;
    const now = zone.now_playing || null;
    const summary = now ? roonSummary(now) : { title: "", artist: "", album: "" };
    const length = Math.max(0, Number(now?.length || 0));
    const live = !!now?.radio_lookup;
    const stars = STARS[clean(zone.memoryTrack?.feedback).toLowerCase()] || 0;
    return {
      system: "roon",
      id: zone.zone_id,
      room: clean(zone.display_name),
      state: clean(zone.state) || "stopped",
      title: summary.title,
      artist: summary.artist,
      album: summary.album && ![summary.title, summary.artist].some((value) => value.toLowerCase() === summary.album.toLowerCase()) ? summary.album : "",
      art: now ? roonArt(now) : "",
      position: Math.max(0, Number(now?.seek_position || 0)),
      duration: live ? 0 : length,
      songLength: live ? radioSongLength(now) : length,
      live,
      canSeek: !!zone.is_seek_allowed && length > 0 && !live,
      stars,
      upNext: now ? roonUpNext(zone, summary) : "",
      volume: roonVolume(zone),
      volumeFixed: (zone.outputs || []).length > 0 && !roonVolume(zone),
      waveform: now && !live ? `/api/roon/waveform?zone_id=${encodeURIComponent(zone.zone_id)}` : "",
      trackKey: now ? [zone.zone_id, summary.title, summary.artist, summary.album, length].join("|") : ""
    };
  }

  function lyrionUpNext(status = {}) {
    const queue = Array.isArray(status.queue) ? status.queue : [];
    const index = Number(status.queueIndex) || 0;
    const next = queue.find((item) => item.index === index + 1);
    const remaining = Math.max(0, (Number(status.queueCount) || 0) - index - 1);
    const parts = [];
    if (next) parts.push([clean(next.title), clean(next.artist)].filter(Boolean).join(" - "));
    if (remaining) parts.push(`${remaining} queued`);
    return parts.join(" · ");
  }

  function lyrionCard(status) {
    if (!status || !status.playerId) return null;
    const now = status.nowPlaying || null;
    const duration = Math.max(0, Number(status.duration || 0));
    const volume = status.volume || null;
    const local = now?.source === "Local" && /^\d+$/.test(String(now?.id || ""));
    return {
      system: "lyrion",
      id: status.playerId,
      room: clean(status.playerName),
      state: status.connected === false ? "stopped" : clean(status.state) || "stopped",
      title: clean(now?.title),
      artist: clean(now?.artist),
      album: clean(now?.album),
      art: clean(now?.artwork),
      position: Math.max(0, Number(status.position || 0)),
      duration,
      live: !!now && !duration,
      canSeek: !!status.canSeek && duration > 0,
      stars: 0,
      upNext: now ? lyrionUpNext(status) : "",
      volumeFixed: status.volumeFixed === true && !volume,
      volume: volume ? { value: volume.value ?? null, min: volume.min ?? 0, max: volume.max ?? 100, step: volume.step ?? 1, type: volume.type || "", muted: !!volume.is_muted } : null,
      waveform: local ? `/api/lyrion/waveform?trackId=${encodeURIComponent(now.id)}` : "",
      trackKey: now ? [status.playerId, now.id, now.url, now.title].join("|") : "",
      hqplayer: status.hqplayer || null
    };
  }

  const CODECS = { flc: "FLAC", alc: "ALAC", mp3: "MP3", aac: "AAC", mp4: "AAC", wav: "WAV", aif: "AIFF", dsf: "DSF", dff: "DFF", ogg: "Ogg Vorbis", ops: "Opus", wma: "WMA", wvp: "WavPack", ape: "Monkey's Audio" };

  function rateText(rate) {
    return rate >= 1e6 ? `${+(rate / 1e6).toFixed(4)} MHz` : `${+(rate / 1000).toFixed(1)} kHz`;
  }

  function formatChips(details = {}, source = "") {
    if (!details) return [];
    const chips = [];
    const rate = Number(details.sampleRate) || 0, bits = Number(details.bitDepth) || 0;
    const codec = CODECS[clean(details.format).toLowerCase()] || clean(details.format);
    const head = [codec, rate ? `${rateText(rate)}${bits ? ` / ${bits}-bit` : ""}` : ""].filter(Boolean).join(" · ");
    if (head) chips.push(head);
    const bitrate = clean(details.bitrate).replace(/(\d)kbps/i, "$1 kbps");
    if (bitrate) chips.push(bitrate);
    if (clean(source)) chips.push(clean(source));
    if (Number(details.trackNumber) > 0) chips.push(`Track ${details.trackNumber}`);
    if (Number(details.year) > 0) chips.push(String(details.year));
    return chips;
  }

  const GRADES = { lossless: ["ok", "Lossless"], enhanced: ["ok", "Enhanced"], high: ["warn", "High Quality"], low: ["bad", "Low Quality"] };

  function rateLed({ rate, dsd } = {}) {
    rate = Number(rate) || 0;
    if (!rate) return "";
    if (dsd) {
      const multiple = rate % 44100 === 0 ? rate / 44100 : rate % 48000 === 0 ? rate / 48000 : 0;
      return multiple < 64 ? "" : multiple <= 128 ? "cyan" : "red";
    }
    return rate <= 48000 ? "yellow" : "white";
  }

  function deviceRate(system, h, source, lyrion) {
    if (h && h.rate) return { rate: Number(h.rate), dsd: /dsd|sdm/i.test(h.mode || "") };
    if (system === "roon") return Number(source?.deviceRate?.rate) > 0 ? { rate: Number(source.deviceRate.rate), dsd: !!source.deviceRate.dsd } : null;
    if (system === "lyrion") return Number(lyrion?.sampleRate) > 0 ? { rate: Number(lyrion.sampleRate), dsd: /^(dsf|dff|dsd)$/i.test(clean(lyrion?.format)) } : null;
    return null;
  }

  function deviceLed(system, h, source, lyrion) {
    return rateLed(deviceRate(system, h, source, lyrion) || {});
  }

  function rateLabel({ rate, dsd } = {}) {
    rate = Number(rate) || 0;
    if (!rate) return "";
    if (dsd) {
      const multiple = rate % 44100 === 0 ? rate / 44100 : rate % 48000 === 0 ? rate / 48000 : 0;
      return multiple ? `DSD${multiple}` : "DSD";
    }
    return rate >= 1e6 ? `${+(rate / 1e6).toFixed(4)} MHz` : `${+(rate / 1000).toFixed(1)} kHz`;
  }

  function roonQuality(source) {
    const grade = GRADES[clean(source?.quality).toLowerCase()];
    if (!grade) return null;
    const processing = Array.isArray(source.processing) ? source.processing.map(clean).filter(Boolean) : [];
    const notes = processing.length || grade[1] !== "Lossless" ? processing : ["Bit-Perfect to the Device", "No DSP", "No Volume Change"];
    return { level: grade[0], label: grade[1], notes: source.clipping ? [...notes, "Clipping"] : notes };
  }

  function view(card, now = Date.now(), receivedAt = now) {
    if (!card) return { empty: true, stateLabel: "", title: "Nothing Playing", artist: "", album: "", room: "", elapsed: "", total: "", seekMax: 1, seekValue: 0, seekable: false, playing: false };
    const playing = card.state === "playing";
    const drift = playing && card.duration ? Math.max(0, (now - receivedAt) / 1000) : 0;
    const position = card.duration ? Math.min(card.duration, card.position + drift) : card.position;
    return {
      empty: !card.title,
      stateLabel: STATE_LABELS[card.state] || clean(card.state),
      playing,
      title: card.title || "Nothing Playing",
      artist: card.artist,
      album: card.album,
      room: card.room,
      art: card.art,
      stars: card.stars,
      upNext: card.upNext,
      seekable: card.canSeek,
      seekMax: card.duration || 1,
      seekValue: card.duration ? Math.floor(position) : 0,
      elapsed: card.title ? clock(position) : "",
      total: card.live ? "Live" : card.duration ? clock(card.duration) : "",
      volumeFixed: !!card.volumeFixed,
      volumeText: card.volumeFixed ? "" : card.volume && card.volume.value !== null ? `${card.volume.value}${card.volume.type === "db" ? " dB" : ""}${card.volume.muted ? " · Muted" : ""}` : ""
    };
  }

  function pickZone(zones = [], wanted = "") {
    const list = Array.isArray(zones) ? zones : [];
    return list.find((zone) => zone.zone_id === wanted)
      || list.find((zone) => zone.state === "playing" && zone.now_playing)
      || list.find((zone) => zone.now_playing)
      || list[0]
      || null;
  }

  function pickPlayer(players = [], wanted = "", fallback = "") {
    const list = Array.isArray(players) ? players : [];
    return list.find((player) => player.id === wanted)
      || list.find((player) => player.id === fallback)
      || list.find((player) => player.playing)
      || list[0]
      || null;
  }

  function seekHeld(hold, card, now = Date.now()) {
    return !!card && !!hold && hold.key === card.trackKey && now < hold.until;
  }

  const KEY_ACTIONS = {
    MediaPlayPause: "playpause", MediaPlay: "play", MediaPause: "pause", MediaStop: "stop",
    MediaTrackNext: "next", MediaTrackPrevious: "previous", MediaFastForward: "forward", MediaRewind: "rewind"
  };
  const KEYCODE_ACTIONS = { 85: "playpause", 126: "play", 127: "pause", 86: "stop", 87: "next", 88: "previous", 90: "forward", 89: "rewind", 179: "playpause", 176: "next", 177: "previous", 178: "stop" };
  const DIRECTIONS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

  function keyAction(event = {}) {
    return KEY_ACTIONS[event.key] || KEYCODE_ACTIONS[event.keyCode] || null;
  }

  function keyDirection(event = {}) {
    return DIRECTIONS[event.key] || { 37: "left", 38: "up", 39: "right", 40: "down" }[event.keyCode] || null;
  }

  function isBack(event = {}) {
    return ["Escape", "GoBack", "BrowserBack", "Backspace"].includes(event.key) || [4, 27].includes(event.keyCode);
  }

  function nextFocus(from, candidates, direction, { reach = Infinity } = {}) {
    if (!from || !Array.isArray(candidates) || !["left", "right", "up", "down"].includes(direction)) return null;
    const cx = from.left + from.width / 2, cy = from.top + from.height / 2;
    const sideways = direction === "left" || direction === "right";
    let best = null, bestScore = Infinity, bestInRow = false;
    for (const candidate of candidates) {
      const rect = candidate.rect;
      if (!rect || candidate === from.self) continue;
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      if (direction === "left" && rect.left + rect.width > cx) continue;
      if (direction === "right" && rect.left < cx) continue;
      if (direction === "up" && rect.top + rect.height > cy) continue;
      if (direction === "down" && rect.top < cy) continue;
      const main = sideways ? Math.abs(x - cx) : Math.abs(y - cy);
      const cross = sideways ? Math.abs(y - cy) : Math.abs(x - cx);
      const inRow = !sideways || (rect.top < from.top + from.height && rect.top + rect.height > from.top);
      if (main <= 0 || (!inRow && cross > reach)) continue;
      const score = main + cross * 2;
      if ((inRow && !bestInRow) || (inRow === bestInRow && score < bestScore)) { bestScore = score; best = candidate; bestInRow = inRow; }
    }
    return best;
  }


  const WEATHER_ICONS = {
    clear: ["sun", "moon"],
    "partly-cloudy": ["sun-cloud", "moon-cloud"],
    cloudy: ["cloudy", "cloudy"],
    fog: ["fog", "fog"],
    drizzle: ["drizzle", "drizzle"],
    rain: ["rain", "rain"],
    snow: ["snow", "snow"],
    thunder: ["thunder", "thunder"]
  };

  function weatherChip(weather) {
    if (!weather || !weather.enabled || !weather.available) return null;
    const icons = WEATHER_ICONS[weather.condition];
    const temperature = Number(weather.temperature);
    if (!icons || weather.temperature === null || !Number.isFinite(temperature)) return null;
    const range = Number.isFinite(weather.high) && Number.isFinite(weather.low) ? `${weather.high}° / ${weather.low}°` : "";
    return { icon: icons[weather.isDay ? 0 : 1], temperature: `${Math.round(temperature)}°`, label: String(weather.label || ""), range };
  }

  const AMBIENT_AFTER_MS = 180000;

  const RETURN_AFTER_MS = 150000;

  const ROTATE_AFTER_MS = 120000;

  function returnDue({ lastInput = 0, now = 0, view = "", menuOpen = false } = {}, after = RETURN_AFTER_MS) {
    return Number(after) > 0 && (view !== "now" || menuOpen) && now - lastInput >= after;
  }

  function ambientDue({ lastInput = 0, now = 0, view = "", menuOpen = false, editing = false } = {}, after = AMBIENT_AFTER_MS) {
    return Number(after) > 0 && view === "now" && !menuOpen && !editing && now - lastInput >= after;
  }

  function artistArtView(art, { on = true, choice = "", turn = 0, failed = new Set() } = {}) {
    if (!art || !on || choice === "hidden") return { photo: "", logo: "" };
    const photos = Array.isArray(art.photos) ? art.photos : [];
    const first = photos[Number(choice)] ? Number(choice) : 0;
    const usable = [...photos.slice(first), ...photos.slice(0, first)].filter((photo) => !failed.has(photo));
    return { photo: choice === "none" ? "" : usable[turn % usable.length] || "", logo: art.logo || "" };
  }

  function photoStart({ every, choice, last, photos }) {
    return every > 0 && !choice && photos > 1 && Number.isInteger(last) ? (last + 1) % photos : 0;
  }

  function photoTurnDue({ every, turnedAt, now, photos, choice, view, menuOpen }) {
    return every > 0 && photos > 1 && choice !== "none" && choice !== "hidden" && view === "now" && !menuOpen && now - turnedAt >= every;
  }

  function logoBounds(pixels, width, height) {
    let left = width, top = height, right = -1, bottom = -1, light = 0, count = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if (pixels[i + 3] < 40) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        light += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
        count += 1;
      }
    }
    return count ? { x: left, y: top, width: right - left + 1, height: bottom - top + 1, dark: light / count < 80 } : null;
  }

  function trackSwap(previousKey, nextKey) {
    return Boolean(previousKey && nextKey && previousKey !== nextKey);
  }

  function waveNote(result) {
    if (!result || (Array.isArray(result.peaks) && result.peaks.length)) return "";
    return typeof result.reason === "string" ? result.reason : "";
  }

  function lyricsQuery(card) {
    const seconds = Number(card?.live ? card.songLength : card?.duration);
    if (!card || !card.title || !card.artist || !(seconds > 0)) return null;
    return { artist: card.artist, title: card.title, album: card.album || "", duration: String(Math.round(seconds)) };
  }

  function untimed(lyrics) {
    if (!lyrics?.synced) return lyrics;
    return { ...lyrics, synced: false, lines: lyrics.lines.map(({ text }) => ({ text })) };
  }

  function lyricLine(lyrics, seconds) {
    if (!lyrics || !lyrics.synced || !Array.isArray(lyrics.lines)) return -1;
    let current = -1;
    for (let i = 0; i < lyrics.lines.length && lyrics.lines[i].at <= seconds + 0.25; i += 1) current = i;
    return current;
  }

  function peakAt(peaks, seconds, duration) {
    if (!Array.isArray(peaks) || !peaks.length || !(duration > 0)) return 0;
    const spot = (seconds / duration) * peaks.length - 0.5;
    if (spot < 0 || spot > peaks.length - 1) return 0;
    const low = Math.floor(spot), high = Math.min(peaks.length - 1, low + 1), mix = spot - low;
    return Math.max(0, Math.min(1, (Number(peaks[low]) || 0) * (1 - mix) + (Number(peaks[high]) || 0) * mix));
  }

  function vizLevels(peaks, seconds, duration, count, span = 24) {
    if (!Array.isArray(peaks) || !peaks.length || !(duration > 0) || !(count > 0)) return null;
    const raw = Array.from({ length: count }, (_, i) => peakAt(peaks, seconds - span / 2 + (span * i) / Math.max(1, count - 1), duration));
    const low = Math.min(...raw), spread = Math.max(Math.max(...raw) - low, 0.12);
    return raw.map((level) => Math.min(1, 0.12 + (0.88 * (level - low)) / spread));
  }

  function artGlow(pixels) {
    let red = 0, green = 0, blue = 0, weight = 0;
    for (let i = 0; i + 3 < (pixels?.length || 0); i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], high = Math.max(r, g, b), low = Math.min(r, g, b);
      const w = ((high - low) / 255) * (high / 255) * (pixels[i + 3] / 255);
      red += r * w; green += g * w; blue += b * w; weight += w;
    }
    if (weight < 0.5) return "";
    const scale = 255 / Math.max(red / weight, green / weight, blue / weight, 1);
    return [red, green, blue].map((value) => Math.round(Math.min(255, (value / weight) * scale))).join(" ");
  }

  function focusSelector(id = "", attributes = []) {
    if (/^[A-Za-z][\w-]*$/.test(String(id || ""))) return `#${id}`;
    const menu = (Array.isArray(attributes) ? attributes : []).find((name) => /^data-tv-[a-z]+(?:-[a-z]+)*-menu$/.test(String(name)));
    return menu ? `[${menu}]` : "";
  }

  return { artGlow, lyricsQuery, untimed, lyricLine, peakAt, vizLevels, artistArtView, photoStart, photoTurnDue, logoBounds, focusSelector, ambientDue, returnDue, trackSwap, waveNote, AMBIENT_AFTER_MS, RETURN_AFTER_MS, ROTATE_AFTER_MS, weatherChip, clock, roonSummary, roonCard, lyrionCard, formatChips, roonQuality, rateLed, deviceLed, deviceRate, rateLabel, view, seekHeld, pickZone, pickPlayer, keyAction, keyDirection, isBack, nextFocus };
});
