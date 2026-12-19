"use strict";
((root) => {
  const FAMILIES = { lossless: "Lossless", dsd: "DSD", mqa: "MQA", lossy: "Lossy" };
  const TYPES = [
    [/^flac\b/i, "FLAC", "lossless"], [/^alac\b/i, "ALAC", "lossless"], [/^wave?\b/i, "WAV", "lossless"], [/^aiff?\b/i, "AIFF", "lossless"],
    [/^(?:wavpack|wv)\b/i, "WV", "lossless"], [/^(?:monkey's audio|ape)\b/i, "APE", "lossless"],
    [/^dsf\b/i, "DSF", "dsd"], [/^(?:dff|dsdiff)\b/i, "DFF", "dsd"], [/^dsd\b/i, "DSD", "dsd"], [/^mqa\b/i, "MQA", "mqa"],
    [/^mp3\b/i, "MP3", "lossy"], [/^aac\b/i, "AAC", "lossy"], [/^(?:ogg vorbis|vorbis|ogg)\b/i, "OGG", "lossy"], [/^opus\b/i, "OPUS", "lossy"], [/^wma\b/i, "WMA", "lossy"]
  ];
  const bars = (heights) => heights.map((height, index) => `<rect x="${1 + index * 3}" y="${8 - height / 2}" width="2" height="${height}" rx="1"/>`).join("");
  const dots = [0, 1, 2, 3].flatMap((x) => [0, 1, 2, 3].filter((y) => (x + y * 2) % 3 !== 1).map((y) => `<circle cx="${(2.2 + x * 3.9).toFixed(1)}" cy="${(2.2 + y * 3.9).toFixed(1)}" r="1.35"/>`)).join("");
  const ICONS = {
    lossless: bars([5, 11, 15, 8, 13]),
    lossy: `${bars([3, 5, 5, 4, 3])}<path d="M1 2.2H15" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2 2" fill="none"/>`,
    dsd: dots,
    mqa: '<path d="M1 13V3l7 6 7-6v10" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>'
  };
  const escape = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

  function split(text) {
    const whole = String(text || "").trim();
    for (const [pattern, type, family] of TYPES) {
      const found = whole.match(pattern);
      if (found) return { type, family, rest: whole.slice(found[0].length).replace(/^[\s·]+/, "") };
    }
    return { type: "", family: "", rest: whole };
  }

  function badge({ type, family }) {
    return type ? `<span class="formatBadge" data-format="${type}" title="${type === FAMILIES[family] ? type : `${type}, ${FAMILIES[family]}`}"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${ICONS[family]}</svg><em>${type}</em></span>` : "";
  }

  function html(text) {
    const parts = split(text);
    if (!parts.type) return escape(parts.rest);
    const [rate, ...others] = parts.rest.split(" · ");
    return [badge(parts), rate && `<span class="formatRate">${escape(rate)}</span>${others.map((part) => ` · ${escape(part)}`).join("")}`].filter(Boolean).join(" ");
  }

  const api = { split, badge, html };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.formatBadge = api;
})(globalThis);
