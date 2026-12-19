"use strict";

const MIME_CODECS = { "audio/flac": "FLAC", "audio/x-flac": "FLAC", "audio/wav": "WAV", "audio/x-wav": "WAV", "audio/aiff": "AIFF", "audio/x-aiff": "AIFF", "audio/x-dsf": "DSF", "audio/x-dff": "DFF", "audio/mpeg": "MP3", "audio/mp4": "AAC" };
const LIBRARY_TAGS = "tags:altdrTIo";
const DURATION_SLACK_SECONDS = 1.5;

const words = value => String(value || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const unbracketed = value => String(value || "").replace(/\s*[([][^)\]]*[)\]]/g, "").trim();
const base = value => words(unbracketed(value));
const artistNames = value => String(value || "").split(/\s*(?:\/|;|,|&|\bfeat\.?|\bft\.?)\s*/i).map(words).filter(Boolean);

function rateText(rateHz) {
  const rate = Number(rateHz) || 0;
  if (!rate) return "";
  return rate >= 1e6 ? `${+(rate / 1e6).toFixed(4)} MHz` : `${+(rate / 1000).toFixed(1)} kHz`;
}

function formatText({ codec = "", rateHz = 0, bits = 0, bitrate = "" } = {}) {
  const rate = [rateText(rateHz), Number(bits) > 0 ? `${Number(bits)}-bit` : ""].filter(Boolean).join(" / ");
  return [codec, rate, String(bitrate || "").replace(/(\d)kbps/i, "$1 kbps")].filter(Boolean).join(" · ");
}

function nowPlayingTrack(zone) {
  const lines = zone?.now_playing?.three_line || {};
  const title = String(lines.line1 || "").trim();
  if (!title) return null;
  return { title, artist: String(lines.line2 || "").trim(), album: String(lines.line3 || "").trim(), lengthSeconds: Number(zone.now_playing.length) || 0 };
}

function libraryMatches(track, rows = []) {
  const title = base(track.title), album = base(track.album), artists = new Set(artistNames(track.artist));
  if (!title || !artists.size || !track.lengthSeconds) return [];
  const matches = rows.filter(row => base(row.title) === title
    && [...artistNames(row.artist), ...artistNames(row.albumArtist)].some(name => artists.has(name))
    && Math.abs(Number(row.duration) - track.lengthSeconds) <= DURATION_SLACK_SECONDS
    && Number(row.samplerate) > 0);
  const sameAlbum = album ? matches.filter(row => base(row.album) === album) : [];
  return sameAlbum.length ? sameAlbum : matches;
}

function libraryTrackId(track, rows = []) {
  const ids = new Set(libraryMatches(track, rows).map(row => String(row.id || "")).filter(id => /^\d+$/.test(id)));
  return ids.size ? [...ids][0] : "";
}

const CONTENT = { library: "Library", tidal: "TIDAL", qobuz: "Qobuz", streaming: "Streaming" };
const NOTHING = { format: null, from: null };

function stepName(step) {
  return String(step || "").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
}

function channelsText(channels) {
  const count = Number(channels) || 0;
  if (count === 1) return "Mono";
  if (count === 2) return "Stereo";
  return count > 2 ? `${count} Channels` : "";
}

function sourceStep(path) {
  return (Array.isArray(path?.steps) ? path.steps : []).find(step => step.step === "Source");
}

function codecOf(path) {
  return String(sourceStep(path)?.Format || "").trim().toUpperCase();
}

function contentOf(path) {
  const raw = String(sourceStep(path)?.ContentSource || "").trim();
  return CONTENT[raw.toLowerCase()] || raw;
}

function deviceRate(source, steps) {
  const rate = Number(source.SampleRate) || 0;
  if (!rate || steps.some(step => /rate|dsd|pcm|resampl|conver/i.test(String(step.step || "")) && step.step !== "Source")) return {};
  return { deviceRate: { rate, dsd: Number(source.BitsPerSample) === 1 || /^(dsf|dff|dsd)$/i.test(String(source.Format || "")) } };
}

function roonPathFormat(path) {
  const steps = Array.isArray(path?.steps) ? path.steps : [];
  const source = sourceStep(path);
  if (!source) return NOTHING;
  const head = formatText({ codec: codecOf(path), rateHz: source.SampleRate, bits: source.BitsPerSample });
  const bitrate = Number(source.BitRate) > 0 ? `${Number(source.BitRate)} kbps` : "";
  const content = contentOf(path);
  const device = steps.find(step => step.Device);
  const output = steps.find(step => step.step === "Output");
  return {
    format: [head, bitrate].filter(Boolean).join(" · ") || null,
    from: "roon",
    chips: [head, channelsText(source.Channels), bitrate].filter(Boolean),
    content,
    quality: String(path.quality || ""),
    device: String(device?.Device || ""),
    output: String(output?.OutputType || ""),
    ...deviceRate(source, steps),
    processing: steps.filter(step => step !== source && step !== output && !step.Device).map(step => stepName(step.step)).filter(Boolean),
    clipping: path.clipping === true
  };
}

function createRoonSourceFormat({ getZone, hqplayerZones, control, signalPath }) {
  return async (zoneId) => {
    const zone = getZone(String(zoneId || ""));
    const track = nowPlayingTrack(zone);
    if (!track) return NOTHING;

    const pathFor = signalPath(zone.display_name)
      .then(paths => (paths?.zones || []).find(entry => entry.zone === zone.display_name) || null)
      .catch(() => null);
    const host = hqplayerZones.get(zone.display_name);
    if (host) {
      const source = (await control.status(host).catch(() => null))?.source;
      if (source?.rate) {
        const path = await pathFor, content = contentOf(path);
        return { format: formatText({ codec: MIME_CODECS[source.mime] || codecOf(path), rateHz: source.rate, bits: source.bits }), from: "hqplayer", ...(content ? { content } : {}) };
      }
    }

    const path = await pathFor;
    return path ? roonPathFormat(path) : NOTHING;
  };
}

function lyrionLibraryRows(client) {
  return async (track) => {
    const rows = (await client.rpc("", ["titles", 0, 50, `search:${unbracketed(track.title) || track.title}`, LIBRARY_TAGS])).titles_loop || [];
    if (libraryMatches(track, rows).length || !base(track.album)) return rows;
    const artists = new Set(artistNames(track.artist));
    const albums = ((await client.rpc("", ["albums", 0, 20, `search:${unbracketed(track.album) || track.album}`, "tags:al"])).albums_loop || [])
      .filter(album => base(album.album) === base(track.album) && artistNames(album.artist).some(name => artists.has(name)))
      .slice(0, 5);
    const lists = await Promise.all(albums.map(async album => ((await client.rpc("", ["titles", 0, 200, `album_id:${album.id}`, LIBRARY_TAGS])).titles_loop || []).map(row => ({ ...row, albumArtist: album.artist }))));
    return rows.concat(...lists);
  };
}

module.exports = { createRoonSourceFormat, lyrionLibraryRows, libraryMatches, libraryTrackId, nowPlayingTrack, formatText };
