"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const LOCAL_ASSET = /\s(?:src|href)="\/(?!\/)([^"?#]+)/g;

function readOrMissing(file) {
  try { return fs.readFileSync(file); } catch { return Buffer.from("missing"); }
}

function tvBuildId(publicDir) {
  const page = readOrMissing(path.join(publicDir, "tv.html"));
  const assets = [...new Set([...page.toString("utf8").matchAll(LOCAL_ASSET)].map((match) => match[1]))].sort();
  const hash = crypto.createHash("sha256").update(page);
  for (const asset of assets) hash.update(`\0${asset}\0`).update(readOrMissing(path.join(publicDir, asset)));
  return hash.digest("hex").slice(0, 16);
}

module.exports = { tvBuildId };
