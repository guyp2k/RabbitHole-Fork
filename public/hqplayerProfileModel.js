"use strict";
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.hqplayerProfileModel = api;
})(typeof self !== "undefined" ? self : this, () => {
  function rows(data) {
    if (!data?.available) return [];
    return data.profiles.map((profile) => ({
      name: profile.name,
      active: !!profile.active,
      status: profile.active ? "✓ Active" : profile.dac === "off" ? "DAC Off" : "",
      disabled: !data.canSwitch || !!data.switching || (!profile.active && profile.dac === "off")
    }));
  }

  function note(data) {
    if (!data?.available) return "";
    if (!data.canSwitch) return "Add HQPlayer's login to Rabbit Hole's settings to switch.";
    if (data.switching) return "HQPlayer is switching profiles.";
    return "Switching stops the music.";
  }

  function result(answer) {
    if (!answer.changed) return `${answer.active} is already active.`;
    return answer.lowered ? `Switched to ${answer.active}. It loaded too loud, so volume is now ${answer.volume} dB.` : `Switched to ${answer.active}.`;
  }

  function menu(data) {
    const list = rows(data);
    return {
      title: "HQPlayer Profile", subtitle: "", note: note(data),
      actions: list.map((row) => ({ id: row.name, label: row.name, status: row.status, active: row.active, disabled: row.disabled, call: { kind: "hqplayer-profile", name: row.name } })),
      focus: Math.max(0, list.findIndex((row) => row.active))
    };
  }

  function confirmMenu(name) {
    return {
      title: "Stop The Music?", subtitle: "", note: "Switching profiles stops what is playing.",
      actions: [
        { id: "cancel", label: "Keep Playing", call: { kind: "hqplayer-cancel" } },
        { id: "switch", label: `Switch To ${name}`, call: { kind: "hqplayer-profile", name, stopPlayback: true } }
      ],
      focus: 0
    };
  }

  return { rows, note, result, menu, confirmMenu };
});
