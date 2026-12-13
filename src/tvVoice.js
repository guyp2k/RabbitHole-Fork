"use strict";

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

function clientAddress(address) {
  const text = String(address || "");
  return text.startsWith("::ffff:") ? text.slice(7) : text;
}

function cleanQuery(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
}

function createTvVoice({ clients }) {
  function watch(res, req, url) {
    res.tvPage = url.searchParams.get("tv") === "1";
    res.tvAddress = clientAddress(req.socket?.remoteAddress);
  }

  function deliver(body = {}) {
    const query = cleanQuery(body.query);
    const tv = String(body.tv || "").trim();
    const action = body.action === "play" ? "play" : "search";
    if (!query) return { status: 400, body: { error: "Say what to search for." } };
    if (!IPV4.test(tv)) return { status: 400, body: { error: "tv must be the TV's IPv4 address." } };
    const message = `event: voice\ndata: ${JSON.stringify({ query, action })}\n\n`;
    let delivered = 0;
    for (const client of clients) {
      if (!client.tvPage || client.tvAddress !== tv || client.destroyed || client.writableEnded) continue;
      try { client.write(message); delivered += 1; } catch { clients.delete(client); }
    }
    if (!delivered) return { status: 404, body: { error: `No Rabbit Hole TV page is open on ${tv}.`, query, tv, action, delivered } };
    return { status: 200, body: { query, tv, action, delivered } };
  }

  return { watch, deliver };
}

module.exports = { createTvVoice, clientAddress };
