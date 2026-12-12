"use strict";

const { nowPlayingTrack, libraryTrackId } = require("./roonSourceFormat");

const POINTS = 240;
const NOTHING_PLAYING = "Nothing is playing in this zone.";
const NOT_YET = "Roon has not made a waveform for this track yet.";

function createRoonWaveform({ deepRoon, libraryRows, filePeaks }) {
  async function fromRoon(zone, track) {
    if (!deepRoon?.enabled) return null;
    const result = await deepRoon.call("roon_waveform", { zone: zone.display_name, points: POINTS }).catch(() => null);
    if (result?.zone !== zone.display_name || result?.title !== track.title) return null;
    const peaks = Array.isArray(result.waveform) ? result.waveform.map(Number) : [];
    return peaks.length && peaks.every(Number.isFinite) && Math.max(...peaks) > 0 ? peaks : null;
  }

  async function fromFile(track) {
    const trackId = libraryTrackId(track, await libraryRows(track).catch(() => []));
    if (!trackId) return null;
    const result = await filePeaks(trackId).catch(() => null);
    return result?.peaks || null;
  }

  return async function roonWaveform(zone) {
    const track = nowPlayingTrack(zone);
    if (!track) return { peaks: null, reason: NOTHING_PLAYING };
    const peaks = await fromRoon(zone, track) || await fromFile(track);
    return peaks ? { peaks } : { peaks: null, reason: NOT_YET };
  };
}

module.exports = { createRoonWaveform, NOT_YET };
