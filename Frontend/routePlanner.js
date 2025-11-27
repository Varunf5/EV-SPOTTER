// Minimal routePlanner helper for EV-Spotter (plain JS)
// Usage: include <script src="/routePlanner.js"></script> in your HTML and call the functions from UI handlers.

const RP = (() => {
  const api = {
    geocode: (query) => `/api/tomtom/geocode?query=${encodeURIComponent(query)}`,
    route: (from, to) => `/api/tomtom/route?from=${from.lat},${from.lon}&to=${to.lat},${to.lon}`,
    cityRouteStations: (fromCity, toCity, corridorMeters) => `/api/tomtom/city-route-stations?fromCity=${encodeURIComponent(fromCity)}&toCity=${encodeURIComponent(toCity)}&corridorMeters=${corridorMeters}`
  };

  // Basic debounce
  function debounce(fn, wait) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), wait);
    };
  }

  // Use high accuracy geolocation with watchPosition and debounce reports
  function startWatchPosition(onUpdate, onError, opts = {}) {
    if (!navigator.geolocation) {
      onError && onError(new Error('Geolocation not supported'));
      return null;
    }
    const options = Object.assign({ enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }, opts);
    const debouncedUpdate = debounce(onUpdate, 800);
    const id = navigator.geolocation.watchPosition(pos => {
      const { latitude, longitude, accuracy } = pos.coords;
      debouncedUpdate({ lat: latitude, lon: longitude, accuracy });
    }, onError, options);
    return id;
  }

  function stopWatch(id) {
    if (id && navigator.geolocation) navigator.geolocation.clearWatch(id);
  }

  async function fetchJson(url, options = {}) {
    const res = await fetch(url, options);
    if (!res.ok) throw new Error(`Request failed: ${res.status}`);
    return res.json();
  }

  async function geocodeCity(query) {
    if (!query) throw new Error('query required');
    // This endpoint is proxied server-side to protect keys
    const url = api.geocode(query);
    return fetchJson(url);
  }

  async function getRouteBetweenCoords(from, to) {
    const url = api.route(from, to);
    return fetchJson(url);
  }

  async function findStationsAlongRoute(fromCity, toCity, corridorMeters = 1000) {
    const url = api.cityRouteStations(fromCity, toCity, corridorMeters);
    return fetchJson(url);
  }

  // Poll availability for a station id every intervalMs (returns a stop function)
  function pollAvailability(stationId, onData, intervalMs = 15000) {
    let stopped = false;
    async function tick() {
      if (stopped) return;
      try {
        const res = await fetch(`/api/tomtom/availability/${encodeURIComponent(stationId)}`);
        if (res.ok) {
          const json = await res.json();
          onData(null, json);
        } else {
          onData(new Error('Failed to fetch availability'));
        }
      } catch (err) {
        onData(err);
      }
      setTimeout(tick, intervalMs);
    }
    tick();
    return () => { stopped = true; };
  }

  return {
    debounce,
    startWatchPosition,
    stopWatch,
    geocodeCity,
    getRouteBetweenCoords,
    findStationsAlongRoute,
    pollAvailability
  };
})();

window.routePlanner = RP;