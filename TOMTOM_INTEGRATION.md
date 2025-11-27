# TomTom API Integration Guide

This document explains how the TomTom Maps SDK and EV Charging Stations Availability API are integrated into the EV-WebApp.

## API Key Configuration

**Your TomTom API Key:** `Zssp7sybB4kOZd5Anwp8PufjQPT3ptYX`

### Backend Configuration

The API key is configured in `Backend/Server.js`:
```javascript
const TOMTOM_API_KEY = process.env.TOMTOM_API_KEY || 'Zssp7sybB4kOZd5Anwp8PufjQPT3ptYX';
```

To use environment variable, create a `.env` file in the `Backend` directory:
```
TOMTOM_API_KEY=Zssp7sybB4kOZd5Anwp8PufjQPT3ptYX
PORT=3000
```

### Frontend Configuration

The API key is configured in `Frontend/User.html`:
```javascript
const TOMTOM_API_KEY = 'Zssp7sybB4kOZd5Anwp8PufjQPT3ptYX';
```

## Backend API Endpoints

### 1. GET `/api/tomtom/stations`
Fetch nearby EV charging stations using TomTom Search API.

**Query Parameters:**
- `lat` (required): Latitude
- `lon` (required): Longitude
- `radius` (optional, default: 10): Search radius in kilometers
- `city` (optional): City name for geocoding
- `pincode` (optional): Pincode for geocoding

**Example:**
```
GET /api/tomtom/stations?lat=28.6139&lon=77.2090&radius=50
GET /api/tomtom/stations?city=Delhi&radius=50
```

**Response:**
```json
{
  "stations": [
    {
      "id": "station-id",
      "name": "EV Charging Station",
      "location": "Street, City, State",
      "latitude": 28.6139,
      "longitude": 77.2090,
      "address": {
        "street": "Street Name",
        "city": "City",
        "state": "State",
        "country": "India",
        "postalCode": "110001"
      },
      "distance": 2.5,
      "availablePorts": null,
      "totalPorts": null
    }
  ],
  "count": 1
}
```

### 2. GET `/api/tomtom/availability/:stationId`
Fetch real-time availability for a specific station.

**Query Parameters:**
- `lat` (required): Station latitude
- `lon` (required): Station longitude

**Example:**
```
GET /api/tomtom/availability/station-123?lat=28.6139&lon=77.2090
```

**Response:**
```json
{
  "stationId": "station-123",
  "available": true,
  "freeConnectors": 2,
  "busyConnectors": 1,
  "totalConnectors": 3,
  "connectors": [
    {
      "id": "connector-1",
      "type": "CCS2",
      "power": "50",
      "status": "available",
      "connectorStandard": "CCS2"
    }
  ],
  "lastUpdated": "2024-01-15T10:30:00.000Z"
}
```

### 3. GET `/api/tomtom/stations-with-availability`
Combined endpoint: Fetch stations with their real-time availability.

**Query Parameters:**
- `lat` (required): Latitude
- `lon` (required): Longitude
- `radius` (optional, default: 10): Search radius in kilometers
- `city` (optional): City name
- `pincode` (optional): Pincode
- `fastCharging` (optional): Filter for fast charging (50kW+), value: "true"
- `connectorType` (optional): Filter by connector type (CCS2, Type2, CHAdeMO, AC)
- `slotsAvailable` (optional): Filter for stations with available slots, value: "true"

**Example:**
```
GET /api/tomtom/stations-with-availability?lat=28.6139&lon=77.2090&radius=50&fastCharging=true&slotsAvailable=true
```

**Response:**
```json
{
  "stations": [
    {
      "id": "station-123",
      "name": "EV Charging Station",
      "latitude": 28.6139,
      "longitude": 77.2090,
      "availablePorts": 2,
      "totalPorts": 3,
      "markerColor": "green",
      "connectors": [...],
      "availabilityStatus": "available",
      "lastUpdated": "2024-01-15T10:30:00.000Z"
    }
  ],
  "count": 1,
  "filters": {
    "fastCharging": "true",
    "connectorType": "",
    "slotsAvailable": "true"
  }
}
```

## Frontend Features

### Map Integration
- **TomTom Maps SDK v6.25.0** is used for map rendering
- Map is initialized with TomTom vector tiles
- Custom colored markers based on availability:
  - 🟢 **Green**: Slots available (>30% capacity)
  - 🟡 **Yellow**: Limited slots (<30% capacity)
  - 🔴 **Red**: All slots occupied
  - ⚪ **Gray**: Availability unknown

### Auto-Refresh
- Stations are automatically refreshed every **30 seconds**
- Availability data is cached for 30 seconds (Redis if available)
- Station list and map markers update automatically

### Search Features
- **City Search**: Enter city name to find stations
- **Pincode Search**: Enter pincode to find stations
- **Current Location**: Use browser geolocation or IP-based fallback
- **Radius Slider**: Adjust search radius (1-50 km)

### Filters
- **Fast Charging**: Filter stations with 50kW+ charging
- **Connector Type**: Filter by CCS2, Type2, CHAdeMO, or AC
- **Slots Available**: Show only stations with available slots

### Station Information Display
- Station name and address
- Distance from user location
- Real-time availability (free/busy connectors)
- Connector types and power ratings
- Fast charging indicator
- Last updated timestamp

## Caching (Redis - Optional)

Redis caching is implemented but optional. If Redis is not available, the app continues without caching.

**Cache Keys:**
- Stations: `tomtom:stations:{lat}:{lon}:{radius}:{city}:{pincode}` (TTL: 5 minutes)
- Availability: `tomtom:availability:{stationId}:{lat}:{lon}` (TTL: 30 seconds)

**To enable Redis:**
1. Install Redis: `npm install redis`
2. Set environment variables:
   ```
   REDIS_HOST=localhost
   REDIS_PORT=6379
   ```
3. Start Redis server

## Error Handling

- **No Availability Data**: Returns default structure with `available: false`
- **Geocoding Failures**: Falls back to alternative geocoding methods
- **API Errors**: Gracefully handles and displays user-friendly error messages
- **Network Errors**: Shows retry options and error details

## Example Usage

### Search by City
1. Enter city name in "Search by city" field
2. Click "Search Stations"
3. Map centers on city and shows nearby stations

### Filter Fast Charging Stations
1. Select "Fast Charging Only" from filter dropdown
2. Stations list and map update automatically
3. Only stations with 50kW+ connectors are shown

### View Real-time Availability
1. Click on any station marker on map
2. Popup shows:
   - Available/busy connector count
   - Connector types and status
   - Last updated time
3. Data refreshes every 30 seconds

## Production Notes

- Replace hardcoded API key with environment variable
- Enable Redis for better performance
- Monitor API rate limits
- Implement request throttling if needed
- Add error logging and monitoring

## API Rate Limits

TomTom API has rate limits. Check your TomTom Developer Portal for:
- Requests per second
- Requests per day
- Caching helps reduce API calls

## Support

For TomTom API issues:
- TomTom Developer Portal: https://developer.tomtom.com/
- API Documentation: https://developer.tomtom.com/maps-sdk-web-js/documentation

