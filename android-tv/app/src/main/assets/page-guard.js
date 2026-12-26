(() => {
  if (window.rabbitHoleGuard) return;
  const VOLUME = /volume|\bvol\b|mute/i;
  const LOUDNESS = /volume|\bvol\b|mute|gain|loudness|^adaptive$/i;
  const LOCKED_CALLS = /\/(undo|restartcap|restore|speakers|profile\/load)$/;
  const CONTROLS = "input, select, button, [role=slider], [role=spinbutton]";
  const FIELDS = "input, select, textarea, [role=slider], [role=spinbutton]";

  const viewport = document.querySelector("meta[name=viewport]") || document.head.appendChild(Object.assign(document.createElement("meta"), { name: "viewport" }));
  viewport.content = "width=1280";

  function volumeAreas(doc) {
    return [...doc.querySelectorAll(CONTROLS)]
      .filter((control) => VOLUME.test(["name", "id", "aria-label", "title"].map((name) => control.getAttribute(name) || "").join(" ")))
      .map((control) => (control.parentElement.querySelectorAll(FIELDS).length === 1 ? control.parentElement : control));
  }

  function dim() {
    for (const area of volumeAreas(document)) area.style.opacity = "0.35";
  }

  function target(fx, fy) {
    let doc = document, x = fx * innerWidth, y = fy * innerHeight, element = doc.elementFromPoint(x, y);
    while (element?.tagName === "IFRAME") {
      const box = element.getBoundingClientRect();
      doc = element.contentDocument;
      if (!doc) return null;
      x -= box.left;
      y -= box.top;
      element = doc.elementFromPoint(x, y);
    }
    return element;
  }

  function press(fx, fy) {
    const element = target(fx, fy);
    if (!element) return "loading";
    return volumeAreas(element.ownerDocument).some((area) => area.contains(element)) ? "volume" : "open";
  }

  function scroll(fx, fy, distance) {
    let element = target(fx, fy);
    while (element) {
      const before = element.scrollTop;
      element.scrollTop = before + distance;
      if (element.scrollTop !== before) return;
      element = element.parentElement;
    }
    scrollBy(0, distance);
  }

  function namesLoudness(value) {
    if (Array.isArray(value)) return value.some(namesLoudness);
    if (!value || typeof value !== "object") return false;
    return Object.entries(value).some(([key, inner]) => {
      if (key === "includeVolume") return inner !== false;
      if (key === "switch_to") return !!inner;
      if (key === "volume" && (inner === "hqplayer" || inner === "fixed")) return false;
      if (LOUDNESS.test(key)) return inner !== null;
      return (/^(action|command|cmd)$/i.test(key) && VOLUME.test(String(inner))) || namesLoudness(inner);
    });
  }

  function bodyNamesLoudness(body) {
    if (body === undefined || body === null) return false;
    if (body instanceof URLSearchParams || body instanceof FormData) return [...body.keys()].some((key) => LOUDNESS.test(key));
    if (typeof body !== "string") return true;
    try { return namesLoudness(JSON.parse(body)); } catch { return LOUDNESS.test(body); }
  }

  const realFetch = window.fetch.bind(window);

  async function savedNamesLoudness(path, pick) {
    try {
      const answer = await realFetch(path);
      const saved = answer.ok ? pick(await answer.json()) : null;
      return !saved || namesLoudness(saved);
    } catch { return true; }
  }

  function savedList(answer) {
    return Array.isArray(answer) ? answer : answer.presets;
  }

  async function changesLoudness(method, url, body) {
    if (method === "GET" || method === "HEAD") return false;
    const path = url.pathname;
    if (VOLUME.test(path) || LOCKED_CALLS.test(path) || bodyNamesLoudness(body)) return true;
    const preset = path.match(/^(.*\/(?:live)?presets)\/([^/]+)\/apply$/);
    if (preset) return savedNamesLoudness(preset[1], (answer) => savedList(answer).find((item) => [item.id, item.name].map(String).includes(decodeURIComponent(preset[2]))));
    if (path.endsWith("/config/apply")) return savedNamesLoudness(path.replace(/apply$/, "pending"), (answer) => answer);
    return false;
  }

  window.fetch = async (input, init = {}) => {
    const request = input instanceof Request ? input : null;
    const method = String(init.method || request?.method || "GET").toUpperCase();
    const body = init.body ?? (request && method !== "GET" && method !== "HEAD" ? await request.clone().text() : undefined);
    if (await changesLoudness(method, new URL(request?.url || input, location.href), body)) {
      const message = "Locked on the TV because it can change the volume";
      return new Response(JSON.stringify({ error: message, detail: message }), { status: 423, headers: { "content-type": "application/json" } });
    }
    return realFetch(input, init);
  };

  const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.rabbitHoleCall = { method: String(method).toUpperCase(), url: new URL(url, location.href) };
    return open.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (body) {
    const { method, url } = this.rabbitHoleCall;
    changesLoudness(method, url, body).then((locked) => (locked ? this.abort() : send.call(this, body)));
  };

  dim();
  setInterval(dim, 1000);
  window.rabbitHoleGuard = { press, scroll };
})();
