"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createWeather, weatherSettings, forecastUrl, normalizeForecast, condition } = require("../src/weather");

const body = (code = 61, isDay = 1, temperature = 71.6) => ({
  current: { time: "2026-01-15T14:00", temperature_2m: temperature, weather_code: code, is_day: isDay },
  daily: { temperature_2m_max: [77.4], temperature_2m_min: [58.1] }
});
const ok = (payload) => async () => ({ response: { ok: true, status: 200 }, body: payload });

test("weather is off unless both coordinates are set and in range", () => {
  assert.equal(weatherSettings({}), null);
  assert.equal(weatherSettings({ latitude: "45.5", longitude: "" }), null);
  assert.equal(weatherSettings({ latitude: "91", longitude: "10" }), null);
  assert.equal(weatherSettings({ latitude: "north", longitude: "10" }), null);
  assert.deepEqual(weatherSettings({ latitude: " 45.5 ", longitude: "-122.6", units: "Fahrenheit" }), { latitude: 45.5, longitude: -122.6, units: "fahrenheit" });
  assert.equal(weatherSettings({ latitude: "0", longitude: "0", units: "kelvin" }).units, "celsius");
});

test("the forecast request asks Open-Meteo for current conditions and today's range in the chosen unit", () => {
  const url = new URL(forecastUrl({ latitude: 45.5, longitude: -122.6, units: "fahrenheit" }));
  assert.equal(url.origin + url.pathname, "https://api.open-meteo.com/v1/forecast");
  assert.equal(url.searchParams.get("current"), "temperature_2m,weather_code,is_day");
  assert.equal(url.searchParams.get("temperature_unit"), "fahrenheit");
  assert.equal(url.searchParams.get("latitude"), "45.5");
});

test("WMO weather codes map to an animation and a label, and an unknown code is no reading", () => {
  assert.deepEqual(condition(0), { condition: "clear", label: "Clear" });
  assert.deepEqual(condition(2), { condition: "partly-cloudy", label: "Partly Cloudy" });
  assert.deepEqual(condition(45), { condition: "fog", label: "Fog" });
  assert.deepEqual(condition(81), { condition: "rain", label: "Showers" });
  assert.deepEqual(condition(75), { condition: "snow", label: "Snow" });
  assert.deepEqual(condition(99), { condition: "thunder", label: "Thunderstorm With Hail" });
  assert.equal(condition(42), null);
  assert.equal(normalizeForecast(body(42), "celsius"), null);
});

test("a forecast becomes a rounded reading with the unit, day or night and today's high and low", () => {
  assert.deepEqual(normalizeForecast(body(61, 0), "fahrenheit"), { temperature: 72, unit: "F", condition: "rain", label: "Rain", isDay: false, high: 77, low: 58, observedAt: "2026-01-15T14:00" });
  assert.equal(normalizeForecast({ current: { weather_code: 0, temperature_2m: null, is_day: 1 } }, "celsius"), null);
  assert.equal(normalizeForecast({ current: { weather_code: 0, temperature_2m: 3, is_day: 1 } }, "celsius").high, null);
});

test("an unconfigured server reports weather off and never calls the weather service", async () => {
  let calls = 0;
  const weather = createWeather({ config: { weather: {} }, fetchJsonWithTimeout: async () => { calls += 1; } });
  assert.deepEqual(await weather.snapshot(), { enabled: false, available: false });
  assert.equal(calls, 0);
});

test("a reading is reused until the refresh interval passes, then fetched again", async () => {
  let clock = 0, calls = 0;
  const weather = createWeather({ config: { weather: { latitude: "1", longitude: "2", refreshMs: 600000 } }, now: () => clock,
    fetchJsonWithTimeout: async (...args) => { calls += 1; return ok(body(calls === 1 ? 0 : 3))(...args); } });
  assert.equal((await weather.snapshot()).condition, "clear");
  clock = 599999;
  assert.equal((await weather.snapshot()).condition, "clear");
  assert.equal(calls, 1);
  clock = 600000;
  assert.equal((await weather.snapshot()).condition, "cloudy");
  assert.equal(calls, 2);
});

test("a failed refresh keeps the last reading for up to an hour, then reports weather unavailable", async () => {
  let clock = 0, fail = false;
  const weather = createWeather({ config: { weather: { latitude: "1", longitude: "2", refreshMs: 600000 } }, now: () => clock,
    fetchJsonWithTimeout: async () => (fail ? { response: { ok: false, status: 503 }, body: {} } : { response: { ok: true, status: 200 }, body: body(95) }) });
  await weather.snapshot();
  fail = true;
  clock = 59 * 60000;
  assert.equal((await weather.snapshot()).condition, "thunder");
  clock = 60 * 60000;
  assert.deepEqual(await weather.snapshot(), { enabled: true, available: false, error: "Weather service answered HTTP 503" });
});
