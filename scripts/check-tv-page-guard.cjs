"use strict";

// Loads the Android TV app's page guard into small stand-ins for the HQPlayer pages, with every request answered here.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const guard = fs.readFileSync(path.join(__dirname, "..", "android-tv/app/src/main/assets/page-guard.js"), "utf8");
const origin = "http://hqplayer-page.test";
const page = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0">
  <button id="filter">Filter</button>
  <div id="volumeRow"><button id="less">-</button><input type="range" aria-label="Volume"><button id="more">+</button></div>
  <form oninput="window.submitted = true"><div><h3>Volume (dB)</h3><input type="range" id="slider" name="volume" min="-60" max="-35" value="-41"></div></form>
  <form><select name="mode"><option>One</option></select><select id="shaper" name="shaper"><option>One</option></select></form>
  <div><button id="muteAll">Mute All</button><button id="pauseAll">Pause All</button></div>
  <div id="knob" role="slider" aria-label="Playback volume" style="width:60px;height:60px"></div>
  <iframe id="frame" srcdoc="<body style='margin:0'><input id='inner' name='volume' style='width:90px;height:30px'>" style="width:200px;height:80px;border:0"></iframe>
  <div id="list" style="height:100px;overflow:auto"><div style="height:900px">Long list</div></div>
  <div style="height:3000px"></div>`;

(async () => {
  const { chromium } = require(process.env.RH_BROWSER_PLAYWRIGHT_MODULE || "playwright");
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  try {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const sent = [];
    const saved = {
      "/api/instances/a/presets": [{ id: "7", name: "Quiet", settings: { filter1x: "x" } }, { id: "8", name: "Loud", settings: { volume: -3 } }],
      "/api/livepresets": { presets: [{ name: "Evening", fields: { shaper: "4" } }, { name: "Adaptive", fields: { adaptive_volume: "1" } }] },
      "/api/config/pending": { live: {}, http: { volume_max: "-3" } }
    };
    await tab.route("**/*", (route) => {
      const request = route.request(), url = new URL(request.url());
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: page });
      if (request.method() !== "GET") sent.push(`${request.method()} ${url.pathname}`);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(saved[url.pathname] || {}) });
    });
    await tab.goto(`${origin}/`);
    await tab.evaluate(guard);

    const press = (selector) => tab.evaluate((name) => {
      const box = document.querySelector(name).getBoundingClientRect();
      return window.rabbitHoleGuard.press((box.left + box.width / 2) / innerWidth, (box.top + box.height / 2) / innerHeight);
    }, selector);
    for (const name of ["#filter", "#shaper", "#pauseAll"]) assert.equal(await press(name), "open", name);
    for (const name of ["#less", "#more", "#volumeRow input", "#slider", "#knob", "#muteAll"]) assert.equal(await press(name), "volume", name);
    assert.equal(await tab.evaluate(() => { const box = document.querySelector("#frame").getBoundingClientRect(); return window.rabbitHoleGuard.press((box.left + 40) / innerWidth, (box.top + 15) / innerHeight); }), "volume", "a volume field inside a frame");

    const call = async (method, url, body) => {
      const before = sent.length;
      const status = await tab.evaluate(async ([verb, address, data]) => (await fetch(address, { method: verb, headers: { "content-type": "application/json" }, body: data === null ? undefined : JSON.stringify(data) })).status, [method, url, body ?? null]);
      assert.equal(sent.length - before, status === 423 ? 0 : 1, `${url} reached the server only when allowed`);
      return status !== 423;
    };
    const change = "/api/instances/a/change", stage = "/api/config/stage";
    for (const [url, body] of [
      [change, { filter1x: "poly-sinc-gauss-long" }], ["/api/instances/a/transport", { action: "stop" }], ["/api/instances/a/setup", { volume: "hqplayer", amp: "tube" }],
      ["/api/presets", { name: "Mine", includeVolume: false }], ["/api/instances/a/presets/7/apply"], ["/api/livepresets/Evening/apply"], ["/api/config/live", { fields: { shaper: "4" } }], [stage, { live: {}, http: { samplerate: "0" } }]
    ]) assert.equal(await call("POST", url, body), true, `${url} ${JSON.stringify(body)} is allowed`);
    for (const [url, body] of [
      [change, { volume: -20 }], [change, { adaptive: true }], ["/api/volume", { level: "-20" }], ["/api/instances/a/undo"], ["/api/instances/a/restartcap", { maxDb: 0 }], ["/api/instances/a/presets/8/apply"], ["/api/instances/a/presets/99/apply"],
      ["/api/livepresets/Adaptive/apply"], ["/api/presets", { includeVolume: true }], ["/api/config/live", { fields: { adaptive_volume: "0" } }], [stage, { live: { adaptive_volume: { value: "1" } } }], [stage, { http: { defaults_volume: "-10" } }],
      [stage, { http: { fixed_volume_enabled: "0" } }], [stage, { http: { dsd_gain_6db: "1" } }], ["/api/config/apply", {}], ["/api/profile/load", { name: "Evening" }], ["/api/restore"], ["/api/speakers", {}],
      ["/api/volume", { zone_or_output_id: "z", mute: false }], ["/api/mute-all", { how: "unmute" }], ["/api/zone", { muted: false }]
    ]) assert.equal(await call("POST", url, body), false, `${url} ${JSON.stringify(body)} is locked`);
    saved["/api/config/pending"] = { live: {}, http: { samplerate: "0" } };
    assert.equal(await call("POST", "/api/config/apply", {}), true, "applying staged changes without volume is allowed");
    assert.equal(await call("POST", "/api/config/apply", { switch_to: "Evening" }), false, "an apply that also loads a whole preset is locked");
    assert.equal(await call("POST", "/api/config/apply", { switch_to: "", save: { name: "Mine" } }), true, "an apply that only clears the preset name, or saves one, is allowed");

    const refusal = await tab.evaluate(async () => (await fetch("/api/volume", { method: "POST" })).json());
    assert.deepEqual([refusal.error, refusal.detail], Array(2).fill("Locked on the TV because it can change the volume"), "HQPweb and HQPTuner both find the reason");

    const before = sent.length;
    await tab.evaluate(() => { for (const body of ['{"volume":-10}', '{"shaper":"4"}']) { const call = new XMLHttpRequest(); call.open("POST", "/api/xhr"); call.send(body); } });
    await tab.waitForTimeout(300);
    assert.equal(sent.length - before, 1, "an XMLHttpRequest that sets the volume is dropped, another goes through");

    const scrolled = await tab.evaluate(() => {
      const list = document.querySelector("#list"), box = list.getBoundingClientRect();
      window.rabbitHoleGuard.scroll((box.left + 20) / innerWidth, (box.top + 20) / innerHeight, 60);
      window.rabbitHoleGuard.scroll(0.9, 0.95, 80);
      return [list.scrollTop, scrollY];
    });
    assert.deepEqual(scrolled, [60, 80], "a list under the pointer scrolls first, otherwise the page");
    console.log("TV page guard: all checks passed");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
