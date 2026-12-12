"use strict";

const CONDITIONS = [
  [[0], "clear", "Clear"],
  [[1], "clear", "Mainly Clear"],
  [[2], "partly-cloudy", "Partly Cloudy"],
  [[3], "cloudy", "Overcast"],
  [[45, 48], "fog", "Fog"],
  [[51, 53, 55], "drizzle", "Drizzle"],
  [[56, 57], "drizzle", "Freezing Drizzle"],
  [[61, 63, 65], "rain", "Rain"],
  [[66, 67], "rain", "Freezing Rain"],
  [[80, 81, 82], "rain", "Showers"],
  [[71, 73, 75], "snow", "Snow"],
  [[77], "snow", "Snow Grains"],
  [[85, 86], "snow", "Snow Showers"],
  [[95], "thunder", "Thunderstorm"],
  [[96, 99], "thunder", "Thunderstorm With Hail"]
];

function condition(code) {
  const number = Number(code);
  const match = CONDITIONS.find(([codes]) => codes.includes(number));
  return match ? { condition: match[1], label: match[2] } : null;
}

function coordinate(value, limit) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

function weatherSettings(raw = {}) {
  const latitude = coordinate(raw.latitude, 90);
  const longitude = coordinate(raw.longitude, 180);
  const units = String(raw.units || "").trim().toLowerCase() === "fahrenheit" ? "fahrenheit" : "celsius";
  return latitude === null || longitude === null ? null : { latitude, longitude, units };
}

function forecastUrl({ latitude, longitude, units }) {
  const query = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,weather_code,is_day",
    daily: "temperature_2m_max,temperature_2m_min",
    temperature_unit: units,
    timezone: "auto",
    forecast_days: "1"
  });
  return `https://api.open-meteo.com/v1/forecast?${query}`;
}

function rounded(value) {
  const number = Number(value);
  return value !== null && value !== "" && Number.isFinite(number) ? Math.round(number) : null;
}

function normalizeForecast(body, units) {
  const current = body?.current;
  const sky = condition(current?.weather_code);
  const temperature = rounded(current?.temperature_2m);
  if (!sky || temperature === null) return null;
  return {
    temperature,
    unit: units === "fahrenheit" ? "F" : "C",
    ...sky,
    isDay: current.is_day === 1 || current.is_day === true,
    high: rounded(body.daily?.temperature_2m_max?.[0]),
    low: rounded(body.daily?.temperature_2m_min?.[0]),
    observedAt: typeof current.time === "string" ? current.time : null
  };
}

function createWeather({ config, fetchJsonWithTimeout, now = () => Date.now() }) {
  const settings = weatherSettings(config.weather);
  const refreshMs = Math.max(60_000, Number(config.weather?.refreshMs) || 600_000);
  const staleMs = 60 * 60_000;
  let last = null;
  let pending = null;

  async function read() {
    const { response, body } = await fetchJsonWithTimeout(forecastUrl(settings), { headers: { accept: "application/json" } }, 8000);
    if (!response.ok) throw new Error(`Weather service answered HTTP ${response.status}`);
    const reading = normalizeForecast(body, settings.units);
    if (!reading) throw new Error("Weather service sent no current conditions");
    return reading;
  }

  async function snapshot() {
    if (!settings) return { enabled: false, available: false };
    if (last && now() - last.at < refreshMs) return { enabled: true, available: true, ...last.reading };
    pending ||= read().finally(() => { pending = null; });
    try {
      const reading = await pending;
      last = { at: now(), reading };
      return { enabled: true, available: true, ...reading };
    } catch (error) {
      if (last && now() - last.at < staleMs) return { enabled: true, available: true, ...last.reading };
      return { enabled: true, available: false, error: error.message || "Weather is unavailable" };
    }
  }

  return { snapshot };
}

module.exports = { createWeather, weatherSettings, forecastUrl, normalizeForecast, condition };
