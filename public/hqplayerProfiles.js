"use strict";
(() => {
  const model = window.hqplayerProfileModel;
  const row = document.getElementById("hqplayerLinks"), links = document.getElementById("hqplayerLinkList");
  if (!model || !row || !links) return;
  const make = (tag, className, text = "") => { const node = document.createElement(tag); if (className) node.className = className; node.textContent = text; return node; };
  const listeners = new Set();
  const view = { data: null, confirm: "", busy: "", message: "", failed: false };
  let zoneName = "", shownTarget = "", request = 0;

  function target() {
    if (document.body.dataset.playbackSystem === "lyrion") {
      const playerId = document.getElementById("lyrionPlayer")?.value || "";
      return playerId ? { playerId } : null;
    }
    return zoneName ? { zone: zoneName } : null;
  }

  function changed() { for (const listener of listeners) listener(); }

  async function refresh() {
    const asked = ++request, at = target(), key = JSON.stringify(at);
    if (key !== shownTarget) {
      shownTarget = key;
      view.data = null; view.confirm = ""; view.message = ""; view.failed = false;
      changed();
    }
    if (!at) return;
    let data = null;
    try {
      const response = await fetch(`/api/hqplayer/profiles?${new URLSearchParams(at)}`, { cache: "no-store" });
      if (response.ok) data = await response.json();
    } catch {}
    if (asked !== request) return;
    if (!data?.available && view.busy) return;
    view.data = data?.available ? data : null;
    changed();
  }

  async function choose(name, stopPlayback = false) {
    const at = target(), key = JSON.stringify(at);
    if (!at || view.busy) return;
    view.busy = name; view.confirm = ""; view.message = ""; view.failed = false;
    changed();
    let answer = {}, failed = false;
    try {
      const response = await fetch("/api/hqplayer/profile", { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...at, name, stopPlayback }) });
      answer = await response.json();
      failed = !response.ok;
    } catch {
      answer = { error: "Rabbit Hole did not answer." };
      failed = true;
    }
    view.busy = "";
    if (key === JSON.stringify(target())) {
      if (failed && answer.code === "playing") view.confirm = name;
      else { view.failed = failed; view.message = failed ? answer.error || "That did not work." : model.result(answer); }
    }
    changed();
    void refresh();
  }

  function render(panel) {
    const button = (className, text, act) => { const node = make("button", className, text); node.type = "button"; node.addEventListener("click", (event) => { event.stopPropagation(); act(); }); return node; };
    const nodes = [];
    if (view.confirm) {
      const name = view.confirm;
      nodes.push(make("p", "hqpProfileNote", "Music is playing. Switching profiles stops it."),
        button("hqpProfileChoice", "Keep Playing", () => { view.confirm = ""; changed(); }),
        button("hqpProfileChoice", `Switch To ${name}`, () => void choose(name, true)));
    } else {
      for (const item of model.rows(view.data)) {
        const choice = button("hqpProfileChoice", "", () => void choose(item.name));
        choice.append(make("span", "hqpProfileName", item.name), make("span", "hqpProfileStatus", view.busy === item.name ? "Switching…" : item.status));
        choice.setAttribute("aria-pressed", String(item.active));
        choice.disabled = item.disabled || !!view.busy;
        nodes.push(choice);
      }
      const text = make("p", "hqpProfileNote", view.message || model.note(view.data));
      text.setAttribute("role", "status");
      if (view.failed) text.dataset.level = "bad";
      nodes.push(text);
    }
    const signature = nodes.map((node) => `${node.disabled}|${node.getAttribute("aria-pressed")}|${node.dataset.level}|${node.innerHTML}`).join("\n");
    if (panel.dataset.signature === signature) return;
    const focused = [...panel.children].indexOf(document.activeElement);
    panel.dataset.signature = signature;
    panel.replaceChildren(...nodes);
    if (focused >= 0) (panel.children[focused]?.disabled === false ? panel.children[focused] : panel.querySelector("button:not(:disabled)"))?.focus();
  }

  const label = () => view.busy ? "Switching…" : view.data?.active || "None";
  window.hqplayerProfiles = {
    available: () => !!view.data, label, render,
    opened() { view.message = ""; view.failed = false; view.confirm = ""; changed(); void refresh(); },
    subscribe(listener) { listeners.add(listener); listener(); }
  };

  const slot = make("div", "hqpProfileSlot"), opener = make("button", "hqpProfileButton"), panel = make("div", "hqpProfilePanel");
  opener.type = "button";
  opener.setAttribute("aria-expanded", "false");
  opener.setAttribute("aria-controls", "hqpProfilePanel");
  panel.id = "hqpProfilePanel";
  slot.hidden = true; panel.hidden = true;
  const name = make("b", ""), caret = make("span", "", "▾");
  caret.setAttribute("aria-hidden", "true");
  opener.append(make("span", "", "Profile:"), name, caret);
  const choices = make("span", "lyrionChoices");
  choices.append(opener);
  slot.append(choices, panel);
  links.after(slot);

  function showRow() {
    const hide = slot.hidden && !links.childElementCount;
    if (row.hidden !== hide) row.hidden = hide;
  }

  function setOpen(open) {
    panel.hidden = !open;
    opener.setAttribute("aria-expanded", String(open));
    if (open) window.hqplayerProfiles.opened();
  }
  opener.addEventListener("click", () => setOpen(panel.hidden));
  document.addEventListener("click", (event) => { if (!panel.hidden && !slot.contains(event.target)) setOpen(false); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !panel.hidden) { setOpen(false); opener.focus(); } });

  window.hqplayerProfiles.subscribe(() => {
    slot.hidden = !view.data;
    if (slot.hidden) { panel.hidden = true; opener.setAttribute("aria-expanded", "false"); }
    name.textContent = label();
    render(panel);
    showRow();
  });
  new MutationObserver(showRow).observe(row, { attributes: true, attributeFilter: ["hidden"] });

  document.querySelector("#playerView .player")?.addEventListener("roon-playback", ({ detail }) => {
    if (detail.zoneName === zoneName) return;
    zoneName = detail.zoneName || "";
    void refresh();
  });
  document.getElementById("lyrionNow")?.addEventListener("lyrion-signal", () => { if (JSON.stringify(target()) !== shownTarget) void refresh(); });
  for (const id of ["lyrionPlayer", "playbackSystem"]) document.getElementById(id)?.addEventListener("change", () => void refresh());
  new MutationObserver(() => void refresh()).observe(document.body, { attributes: true, attributeFilter: ["data-playback-system"] });
  setInterval(() => { if (!document.hidden) void refresh(); }, 10000);
  void refresh();
})();
