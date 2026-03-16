const API_KEY = "b60a94933ef94a2888721253261603";
const QUERY = "Hanoi";
const DAYS = 7;
const ICON_PATH = "weather-2-svgrepo-com.svg";

const locationOverrides = {
  "Hanoi, Vietnam": "Hà Nội, Vietnam",
};

const el = {
  location: document.getElementById("location"),
  subtitle: document.getElementById("subtitle"),
  tempValue: document.getElementById("temp-value"),
  tempUnit: document.getElementById("temp-unit"),
  precip: document.getElementById("precip"),
  humidity: document.getElementById("humidity"),
  wind: document.getElementById("wind"),
  uv: document.getElementById("uv"),
  currentIcon: document.getElementById("current-icon"),
  hourlyRow: document.getElementById("hourly-row"),
  weekly: document.getElementById("weekly"),
  error: document.getElementById("error"),
};

const tabs = Array.from(document.querySelectorAll(".tab"));
let cachedData = null;
let currentMetric = document.querySelector(".tab.active")?.dataset.metric || "temp";

function formatLocalTime(localtime) {
  const date = new Date(localtime.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return localtime;
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatHourLabel(epochSeconds) {
  const date = new Date(epochSeconds * 1000);
  const raw = date.toLocaleTimeString([], { hour: "numeric" });
  return raw.replace(" ", "").toLowerCase();
}

function iconImg(altText) {
  return `<img src="${ICON_PATH}" alt="${altText}" class="icon-img" />`;
}

function getCurrentForecastHour(data) {
  const hours = data.forecast.forecastday.flatMap((d) => d.hour);
  if (!hours.length) return null;
  const nowEpoch = data.location.localtime_epoch;
  return hours.find((h) => h.time_epoch >= nowEpoch) || hours[hours.length - 1];
}

function renderCurrent(metric) {
  if (!cachedData) return;
  const data = cachedData;
  const hour = getCurrentForecastHour(data);

  let value = "--";
  let unit = "";

  switch (metric) {
    case "temp":
      value = Math.round(data.current.temp_f);
      unit = "°F";
      break;
    case "precip": {
      const chance =
        hour?.chance_of_rain ?? data.forecast.forecastday[0]?.day?.daily_chance_of_rain;
      if (chance !== undefined) {
        value = Math.round(chance);
        unit = "%";
      }
      break;
    }
    case "wind":
      value = Math.round(data.current.wind_mph);
      unit = "mph";
      break;
    case "air": {
      const aqi = data.current.air_quality?.["us-epa-index"];
      if (aqi !== undefined) {
        value = aqi;
        unit = "AQI";
      }
      break;
    }
    case "uv":
      if (data.current.uv !== undefined) {
        value = Math.round(data.current.uv);
      }
      break;
    case "sun": {
      const today = data.forecast.forecastday[0];
      if (today?.astro?.sunrise && today?.astro?.sunset) {
        value = today.astro.sunrise;
        unit = `/ ${today.astro.sunset}`;
      }
      break;
    }
    default:
      value = Math.round(data.current.temp_f);
      unit = "°F";
  }

  el.tempValue.textContent = value;
  el.tempUnit.textContent = unit;
}

function renderCurrentStats() {
  if (!cachedData) return;
  const data = cachedData;
  const hour = getCurrentForecastHour(data);
  const precipChance =
    hour?.chance_of_rain ?? data.forecast.forecastday[0]?.day?.daily_chance_of_rain;

  el.precip.textContent = precipChance !== undefined ? `${Math.round(precipChance)}%` : "--";
  el.humidity.textContent =
    data.current.humidity !== undefined ? `${data.current.humidity}%` : "--";
  el.wind.textContent =
    data.current.wind_mph !== undefined ? `${Math.round(data.current.wind_mph)} mph` : "--";
  el.uv.textContent = data.current.uv !== undefined ? Math.round(data.current.uv) : "--";
}

function getMetricValue(hour, metric) {
  switch (metric) {
    case "temp":
      return `${Math.round(hour.temp_f)}°`;
    case "precip": {
      const chance = hour.chance_of_rain ?? hour.daily_chance_of_rain;
      if (chance !== undefined) return `${Math.round(chance)}%`;
      return `${hour.precip_in?.toFixed?.(2) ?? 0} in`;
    }
    case "wind":
      return `${Math.round(hour.wind_mph)} mph`;
    case "air": {
      const aqi = hour.air_quality?.["us-epa-index"];
      return aqi ? `AQI ${aqi}` : "--";
    }
    case "uv":
      return `${Math.round(hour.uv)}`;
    default:
      return `${Math.round(hour.temp_f)}°`;
  }
}

function buildHourItem(hour, metric) {
  const div = document.createElement("div");
  div.className = "hour";
  const value = getMetricValue(hour, metric);
  div.innerHTML = `
    <span class="hour__time">${formatHourLabel(hour.time_epoch)}</span>
    <span class="hour__value">${value}</span>
    <span class="hour__icon">${iconImg(hour.condition.text)}</span>
  `;
  return div;
}

function buildDayItem(day, index) {
  const div = document.createElement("div");
  div.className = "day";

  const date = new Date(day.date);
  const label = index === 0 ? "Today" : date.toLocaleDateString([], { weekday: "short" });

  div.innerHTML = `
    <div class="day__label">${label}</div>
    <div class="day__icon">${iconImg(day.day.condition.text)}</div>
    <div class="day__temp">${Math.round(day.day.maxtemp_f)}° / ${Math.round(day.day.mintemp_f)}°</div>
  `;
  return div;
}

function buildSunItem(day, index) {
  const div = document.createElement("div");
  div.className = "hour hour--sun";
  const date = new Date(day.date);
  const label = index === 0 ? "Today" : date.toLocaleDateString([], { weekday: "short" });
  div.innerHTML = `
    <span class="hour__time">${label}</span>
    <span class="hour__value">${day.astro.sunrise} / ${day.astro.sunset}</span>
    <span class="hour__icon">${iconImg("Sunrise and sunset")}</span>
  `;
  return div;
}

function renderHourly(metric) {
  if (!cachedData) return;
  const { forecast, location } = cachedData;
  const allHours = forecast.forecastday.flatMap((d) => d.hour);
  const nowEpoch = location.localtime_epoch;
  el.hourlyRow.innerHTML = "";

  if (metric === "sun") {
    el.hourlyRow.classList.add("is-sun");
    forecast.forecastday.slice(0, 7).forEach((day, index) => {
      el.hourlyRow.appendChild(buildSunItem(day, index));
    });
    return;
  }

  el.hourlyRow.classList.remove("is-sun");
  const upcoming = allHours.filter((h) => h.time_epoch >= nowEpoch).slice(0, 8);
  upcoming.forEach((hour) => el.hourlyRow.appendChild(buildHourItem(hour, metric)));
}

function setActiveTab(metric) {
  currentMetric = metric;
  tabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.metric === metric);
  });
  renderCurrent(metric);
  renderCurrentStats();
  renderHourly(metric);
}

async function loadWeather() {
  try {
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${API_KEY}&q=${encodeURIComponent(QUERY)}&days=${DAYS}&aqi=yes&alerts=no`;
    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok || data.error) {
      throw new Error(data?.error?.message || "Request failed");
    }

    const locationKey = `${data.location.name}, ${data.location.country}`;
    el.location.textContent = locationOverrides[locationKey] || locationKey;

    const timeLabel = formatLocalTime(data.location.localtime);
    el.subtitle.textContent = `${data.current.condition.text}, ${timeLabel}`;
    el.currentIcon.innerHTML = iconImg(data.current.condition.text);

    cachedData = data;
    renderCurrent(currentMetric);
    renderCurrentStats();
    renderHourly(currentMetric);

    el.weekly.innerHTML = "";
    data.forecast.forecastday.slice(0, 7).forEach((day, index) => {
      el.weekly.appendChild(buildDayItem(day, index));
    });
  } catch (err) {
    el.error.hidden = false;
    console.error(err);
  }
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => setActiveTab(tab.dataset.metric));
});

loadWeather();
