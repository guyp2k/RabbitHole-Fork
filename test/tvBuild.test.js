"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { tvBuildId } = require("../src/tvBuild");

const made = [];
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }); });

function site(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tv-build-"));
  made.push(dir);
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
  }
  return dir;
}

const PAGE = '<link rel="stylesheet" href="/tv.css?v=1"><img src="/assets/mark.png"><script src="/tv.js?v=2"></script><script src="https://cdn.example/x.js"></script>';

test("the TV build id is the same for the same page and assets", () => {
  const files = { "tv.html": PAGE, "tv.css": "a{}", "tv.js": "1", "assets/mark.png": "png" };
  assert.match(tvBuildId(site(files)), /^[0-9a-f]{16}$/);
  assert.equal(tvBuildId(site(files)), tvBuildId(site(files)));
});

test("the TV build id changes when tv.html changes", () => {
  const files = { "tv.html": PAGE, "tv.css": "a{}", "tv.js": "1", "assets/mark.png": "png" };
  assert.notEqual(tvBuildId(site(files)), tvBuildId(site({ ...files, "tv.html": `${PAGE}<p></p>` })));
});

test("the TV build id changes when a script, stylesheet or image the page loads changes, even with the same ?v", () => {
  const files = { "tv.html": PAGE, "tv.css": "a{}", "tv.js": "1", "assets/mark.png": "png" };
  const before = tvBuildId(site(files));
  assert.notEqual(tvBuildId(site({ ...files, "tv.js": "2" })), before);
  assert.notEqual(tvBuildId(site({ ...files, "tv.css": "b{}" })), before);
  assert.notEqual(tvBuildId(site({ ...files, "assets/mark.png": "png2" })), before);
});

test("the TV build id ignores files the page does not load, so server-only deploys do not reload the TV", () => {
  const files = { "tv.html": PAGE, "tv.css": "a{}", "tv.js": "1", "assets/mark.png": "png" };
  assert.equal(tvBuildId(site({ ...files, "app.js": "changed" })), tvBuildId(site({ ...files, "app.js": "original" })));
});

test("a missing asset still gives a build id instead of stopping the server", () => {
  assert.match(tvBuildId(site({ "tv.html": PAGE })), /^[0-9a-f]{16}$/);
});

test("the server sends the TV build id to TV pages only, when their event stream opens", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "src", "server.js"), "utf8");
  assert.match(server, /const tvBuild = require\("\.\/tvBuild"\)\.tvBuildId\(publicDir\);/);
  assert.match(server, /tvVoice\.watch\(res, req, url\);\n\s+if \(res\.tvPage\) res\.write\(`event: build\\ndata: \$\{JSON\.stringify\(\{ build: tvBuild \}\)\}\\n\\n`\);/);
});

test("the TV page remembers the first build id and reloads, keeping focus, when a reconnect brings a different one", () => {
  const page = fs.readFileSync(path.join(__dirname, "..", "public", "tv.js"), "utf8");
  assert.match(page, /events\.addEventListener\("build", \(event\) => \{[\s\S]*?if \(pageBuild && build && build !== pageBuild\) reloadKeepingFocus\(document\.activeElement\);\n\s+else if \(build\) pageBuild = build;/);
});
