# EV-Spotter Route Planner - Integration & Manual Test Checklist

This document describes the backend endpoints, frontend helpers and a manual integration checklist for the City→City route planner and corridor station search.

## Backend endpoints (added / updated)
- `GET /api/tomtom/geocode?query=<text>`
  - Proxies TomTom Geocoding API.
- `GET /api/tomtom/route?from=<lat>,<lon>&to=<lat>,<lon>`
  - Returns TomTom routing response (proxied).
- `GET /api/tomtom/city-route-stations?fromCity=<>&toCity=<>[&corridorMeters=1000]`
  - Geocodes cities, requests route, fetches candidate stations in route bounding box, filters stations within corridor distance (meters), enriches with availability.
- `GET /api/tomtom/availability/:stationId`
  - Returns availability for a station (existing endpoint).
- `POST /bookings` (auth required)
  - Reserve a slot (existing booking implementation).

## Frontend helper
- `Frontend/routePlanner.js` provides plain-JS helpers:
  - `routePlanner.geocodeCity(query)`
  - `routePlanner.getRouteBetweenCoords(from, to)`
  - `routePlanner.findStationsAlongRoute(fromCity, toCity, corridorMeters)`
  - `routePlanner.startWatchPosition(onUpdate, onError)` — uses `watchPosition` with `enableHighAccuracy: true` and debounce.
  - `routePlanner.pollAvailability(stationId, onData, intervalMs)` — polling wrapper.

Include `routePlanner.js` in your HTML pages to use these helpers.

## Manual test checklist
1. Start server
   - `node Backend/server.js`
   - Verify `GET /health` responds.
2. Geocode test
   - `curl "http://localhost:5000/api/tomtom/geocode?query=Mumbai"`
   - Expect JSON with `lat` and `lon`.
3. Route test
   - `curl "http://localhost:5000/api/tomtom/route?from=19.0760,72.8777&to=18.5204,73.8567"`
   - Expect TomTom route JSON.
4. City route stations
   - `curl "http://localhost:5000/api/tomtom/city-route-stations?fromCity=Mumbai&toCity=Pune&corridorMeters=1500"`
   - Expect route + stations array `stations` with `_distanceToRouteMeters` and availability fields.
5. Poll availability
   - Use station id from previous step and call `/api/tomtom/availability/:id` repeatedly.
6. Reserve a slot (requires a registered user)
   - POST to `/bookings` with JSON body `{ "stationId": "<id>", "date": "2025-11-23", "startTime": "2025-11-23T10:00:00Z", "endTime": "2025-11-23T11:00:00Z" }` and `Authorization: Bearer <token>`.

## Notes & Next improvements
- The corridor calculation uses an equirectangular/local projection (accurate enough for corridor widths <= few km). For global accuracy you can convert coordinates to a geodesic projection.
- Consider adding a 2dsphere `location` field in the `Station` schema and a MongoDB `$geoNear` approach for faster queries.
- Add client-side UI: map integration (Leaflet / TomTom maps), clustering, filters, optimistic reserve UI and conflict handling.

