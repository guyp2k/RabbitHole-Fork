"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const formatBadge = require("../public/formatBadge");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", "public", file), "utf8");

test("the file type is split from the quality, for the names Roon and Lyrion use", () => {
  const named = (text) => { const { type, family, rest } = formatBadge.split(text); return [type, family, rest]; };
  assert.deepEqual(named("FLAC · 96 kHz / 24-bit · 2304 kbps"), ["FLAC", "lossless", "96 kHz / 24-bit · 2304 kbps"]);
  assert.deepEqual(named("ALAC · 44.1 kHz / 16-bit"), ["ALAC", "lossless", "44.1 kHz / 16-bit"]);
  assert.deepEqual(named("WAV"), ["WAV", "lossless", ""]);
  assert.deepEqual(named("AIF · 48 kHz"), ["AIFF", "lossless", "48 kHz"]);
  assert.deepEqual(named("DSF · 2.8224 MHz / 1-bit"), ["DSF", "dsd", "2.8224 MHz / 1-bit"]);
  assert.deepEqual(named("DFF"), ["DFF", "dsd", ""]);
  assert.deepEqual(named("MQA · 44.1 kHz / 24-bit"), ["MQA", "mqa", "44.1 kHz / 24-bit"]);
  assert.deepEqual(named("MP3 Radio · 256 kbps CBR"), ["MP3", "lossy", "Radio · 256 kbps CBR"]);
  assert.deepEqual(named("Ogg Vorbis · 44.1 kHz"), ["OGG", "lossy", "44.1 kHz"]);
  assert.deepEqual(["AAC", "Opus", "WMA", "WavPack", "Monkey's Audio"].map((text) => formatBadge.split(text).type), ["AAC", "OPUS", "WMA", "WV", "APE"]);
});

test("a format with no known file type gets no badge and keeps its text", () => {
  for (const text of ["44.1 kHz / 16-bit", "Flacon · 48 kHz", "constructor", ""]) {
    assert.deepEqual(formatBadge.split(text), { type: "", family: "", rest: text });
    assert.equal(formatBadge.html(text), text);
  }
  assert.equal(formatBadge.badge(formatBadge.split(undefined)), "");
});

test("each family has its own icon, the badge says its family, and text from a player is escaped", () => {
  const icon = (type) => formatBadge.badge(formatBadge.split(type)).match(/<svg[^>]*>(.*)<\/svg>/)[1];
  assert.equal(new Set(["FLAC", "DSF", "MQA", "MP3"].map(icon)).size, 4);
  assert.equal(icon("FLAC"), icon("WAV"));
  assert.match(formatBadge.html("MP3 · 320 kbps"), /^<span class="formatBadge" data-format="MP3" title="MP3, Lossy">.*<em>MP3<\/em><\/span> <span class="formatRate">320 kbps<\/span>$/);
  assert.match(formatBadge.badge(formatBadge.split("MQA")), /title="MQA"/);
  assert.ok(formatBadge.html('FLAC · <img src=x onerror="a">').endsWith('<span class="formatRate">&#60;img src=x onerror=&#34;a&#34;&#62;</span>'));
  assert.ok(formatBadge.html("FLAC · 96 kHz / 24-bit · <b>").endsWith('<span class="formatRate">96 kHz / 24-bit</span> · &#60;b&#62;'));
});

test("every type the badge knows has its own colour rule, except WMA which keeps the neutral one", () => {
  const css = read("formatBadge.css");
  for (const type of ["FLAC", "ALAC", "WAV", "AIFF", "WV", "APE", "DSF", "DFF", "DSD", "MQA", "MP3", "AAC", "OGG", "OPUS"]) assert.ok(css.includes(`[data-format="${type}"]`), type);
});

test("Roon and Lyrion show the badge on the TV, in the Format row, under the art and in the Source box", () => {
  assert.match(read("tv.js"), /formatBadge\.split\(list\[0\]\)/);
  assert.match(read("app.js"), /label: "Format", value: format\.text, html: formatBadge\.html\(format\.text\)/);
  assert.match(read("lyrion.js"), /if\(label==="Format"\)dd\.innerHTML=formatBadge\.html\(value\)/);
  const modern = read("modernShell.js");
  assert.match(modern, /node\.innerHTML = formatBadge\.html\(formatLine\(detail\)\)/);
  for (const strip of ["chainStrip", "lyrionChainStrip"]) assert.ok(modern.includes(`showChain(${strip}, { format: detail.text })`), strip);
  for (const page of ["index.html", "tv.html"]) {
    const html = read(page);
    assert.match(html, /formatBadge\.css\?v=\d+/);
    assert.ok(html.indexOf("/formatBadge.js") > 0 && html.indexOf("/formatBadge.js") < html.indexOf(page === "tv.html" ? "/tv.js" : "/app.js"), page);
  }
});

test("no theme repaints the badge, so its coloured text keeps its dark background on the light themes", () => {
  const publicDir = path.join(__dirname, "..", "public");
  const file = path.join(publicDir, "formatBadge.css");
  const themes = require("../src/uiThemes").createThemes({ themesDir: path.join(__dirname, "..", "src", "themes"), defaultTheme: "original" });
  const ids = themes.list().themes.map(({ id }) => id);
  assert.ok(ids.includes("roon-light") && ids.includes("colorful-light"));
  for (const id of ids) assert.equal(String(themes.render(publicDir, file, fs.readFileSync(file), `rh_theme=${id}`)), read("formatBadge.css"), id);
});
