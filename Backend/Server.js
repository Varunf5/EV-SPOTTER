// Server.js (updated)
// Load environment variables first
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Station = require('./models/Station');
const Booking = require('./models/Booking');

// Use global fetch if available (Node 18+), otherwise fallback to node-fetch v2
let fetchFn = null;
if (typeof fetch !== 'undefined') {
  fetchFn = fetch;
} else {
  try {
    // require node-fetch@2 (commonjs)
    // Make sure you have installed: npm i node-fetch@2
    fetchFn = require('node-fetch');
  } catch (err) {
    console.warn('Warning: fetch not available and node-fetch not installed — TomTom/OpenChargeMap requests will fail.');
    fetchFn = null;
  }
}

// Initialize Redis client (optional - will gracefully degrade if Redis is not available)
let redisClient = null;
let redisErrorLogged = false;
try {
    const redis = require('redis');
    redisClient = redis.createClient({
        socket: {
            host: process.env.REDIS_HOST || 'localhost',
            port: process.env.REDIS_PORT ? parseInt(process.env.REDIS_PORT, 10) : 6379,
            reconnectStrategy: false
        }
    });

    redisClient.on('error', (err) => {
        if (!redisErrorLogged) {
            console.log('Redis not available (continuing without cache):', err.message || err);
            redisErrorLogged = true;
        }
        redisClient = null;
    });

    // connect (async) and ignore failure (we already handle by setting redisClient=null)
    (async () => {
      try {
        await redisClient.connect();
      } catch (e) {
        if (!redisErrorLogged) {
          console.log('Redis connect failed (continuing without cache):', e.message || e);
          redisErrorLogged = true;
        }
        redisClient = null;
      }
    })();
} catch (err) {
    if (!redisErrorLogged) {
        console.log('Redis client not installed or not available (continuing without cache).');
        redisErrorLogged = true;
    }
    redisClient = null;
}

// Initialize express app
const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
const TOMTOM_API_KEY = process.env.TOMTOM_API_KEY || '';

// Configuration
const config = {
    frontendPath: path.join(__dirname, '../Frontend'),
    port: PORT,
    jwtSecret: JWT_SECRET
};

const TOMTOM_SEARCH_BASE = 'https://api.tomtom.com/search/2';
const TOMTOM_ROUTING_BASE = 'https://api.tomtom.com/routing/1';
const TOMTOM_AVAILABILITY_BASE = 'https://api.tomtom.com/chargingAvailability/v2';
const DEFAULT_RADIUS_KM = 25;
const MAX_RADIUS_KM = 150;
const EV_CATEGORY_SET = '7309';

const isValidObjectId = (value) => mongoose.Types.ObjectId.isValid(value);

const toNumber = (value, fallback = null) => {
    if (value === undefined || value === null) return fallback;
    const num = Number(value);
    return Number.isFinite(num) ? num : fallback;
};

const fetchJson = async (url, options = {}) => {
    if (!fetchFn) {
        throw new Error('Fetch API is not available in this environment');
    }
    const response = await fetchFn(url, options);
    if (!response.ok) {
        let details = '';
        try {
            details = await response.text();
        } catch (_) {
            // ignore
        }
        const error = new Error(`Request failed with status ${response.status}`);
        error.status = response.status;
        error.details = details;
        throw error;
    }
    return response.json();
};

const geocodeLocation = async (query) => {
    if (!query) return null;
    try {
        const url = `${TOMTOM_SEARCH_BASE}/geocode/${encodeURIComponent(query)}.JSON?key=${TOMTOM_API_KEY}&limit=1&countrySet=IN`;
        const data = await fetchJson(url);
        const result = data.results && data.results[0];
        if (!result || !result.position) return null;
        return {
            lat: result.position.lat,
            lon: result.position.lon,
            address: result.address
        };
    } catch (error) {
        console.warn('[TomTom] Geocoding failed:', error.message || error);
        return null;
    }
};

const deriveAmenitiesFromPoi = (poi = {}) => {
    const amenities = new Set();
    const categories = poi.categories || [];
    const classifications = poi.classifications || [];

    const amenityKeywords = {
        Parking: ['parking', 'garage'],
        Restroom: ['restroom', 'toilet', 'wc'],
        Food: ['restaurant', 'cafe', 'food', 'snack', 'diner'],
        Wifi: ['wifi', 'internet'],
        Shopping: ['shop', 'store', 'mall'],
        Hotel: ['hotel', 'lodging'],
        Service: ['service station', 'car wash', 'repair', 'maintenance'],
        Accessibility: ['accessible', 'wheelchair']
    };

    categories.forEach(cat => {
        const lower = (cat || '').toLowerCase();
        Object.entries(amenityKeywords).forEach(([label, keywords]) => {
            if (keywords.some(keyword => lower.includes(keyword))) {
                amenities.add(label);
            }
        });
    });

    classifications.forEach(cls => {
        (cls.names || []).forEach(nameObj => {
            const lower = (nameObj.name || '').toLowerCase();
            Object.entries(amenityKeywords).forEach(([label, keywords]) => {
                if (keywords.some(keyword => lower.includes(keyword))) {
                    amenities.add(label);
                }
            });
        });
    });

    if (Array.isArray(poi.services)) {
        poi.services.forEach(service => amenities.add(service));
    }

    return Array.from(amenities);
};

const transformTomTomResult = (result = {}) => {
    const poi = result.poi || {};
    const address = result.address || {};
    const position = result.position || {};
    const connectors = Array.isArray(poi.chargingPark?.connectors)
        ? poi.chargingPark.connectors.map((connector = {}, idx) => ({
            id: connector.connectorId || connector.id || `${result.id || 'station'}-c${idx}`,
            type: connector.connectorType || connector.connectorStandard || connector.type || 'AC',
            powerKW: connector.powerKW || connector.power || connector.maximumPower,
            currentType: connector.currentType || connector.current,
            voltage: connector.voltage || null,
            status: connector.availability?.currentStatus || connector.availability || connector.status || 'unknown'
        }))
        : [];

    const connectorTypes = Array.from(new Set(connectors.map(c => c.type))).filter(Boolean);
    const totalPorts = connectors.length || null;
    const locationText = address.freeformAddress || [address.municipality, address.countrySubdivision].filter(Boolean).join(', ');

    const station = {
        id: result.id || result.entityId,
        tomtomId: result.id || result.entityId,
        name: poi.name || 'EV Charging Station',
        latitude: position.lat,
        longitude: position.lon,
        address: {
            street: address.streetName || address.streetNumber ? `${address.streetNumber || ''} ${address.streetName || ''}`.trim() : address.freeformAddress,
            city: address.municipality || address.municipalitySubdivision,
            state: address.countrySubdivision,
            postalCode: address.postalCode,
            country: address.countryCode || address.country
        },
        location: locationText || 'Unknown location',
        distance: typeof result.dist === 'number' ? result.dist / 1000 : null,
        connectors,
        connectorTypes,
        fastCharging: connectors.some(c => (c.powerKW || 0) >= 50),
        totalPorts,
        availablePorts: null,
        markerColor: '#9E9E9E',
        amenities: deriveAmenitiesFromPoi(poi),
        rating: poi.rating || null,
        phone: poi.phone,
        website: poi.url,
        lastUpdated: new Date().toISOString()
    };

    return station;
};

const estimateAvailability = (station = {}) => {
    const total = station.totalPorts || (Array.isArray(station.connectors) ? station.connectors.length : 4) || 4;
    const available = Math.max(1, Math.floor(total * 0.4));
    const busy = Math.max(0, total - available);
    const connectors = (station.connectors || []).map((connector, idx) => ({
        id: connector.id || `${station.id || 'station'}-c${idx}`,
        type: connector.type || 'AC',
        status: idx < available ? 'available' : 'busy',
        powerKW: connector.powerKW || null
    }));

    return {
        stationId: station.tomtomId || station.id,
        totalConnectors: total,
        availablePorts: available,
        busyPorts: busy,
        connectors: connectors.length ? connectors : undefined,
        status: available > 0 ? 'available' : 'busy',
        lastUpdated: new Date().toISOString()
    };
};

const combineStationWithAvailability = (station, availability) => {
    if (!availability) return station;
    const available = availability.availablePorts ?? availability.freeConnectors ?? 0;
    const total = availability.totalConnectors ?? station.totalPorts ?? available;
    let markerColor = '#9E9E9E';
    if (total > 0) {
        const ratio = available / total;
        if (available === 0) markerColor = '#F44336';
        else if (ratio < 0.3) markerColor = '#FF9800';
        else markerColor = '#4CAF50';
    }
    return {
        ...station,
        availablePorts: available,
        totalPorts: total,
        markerColor,
        availabilityStatus: availability.status || (available > 0 ? 'available' : 'busy'),
        connectors: availability.connectors || station.connectors,
        lastUpdated: availability.lastUpdated || station.lastUpdated
    };
};

const fetchStationsWithContext = async ({ lat, lon, radiusKm = DEFAULT_RADIUS_KM, city, pincode, boundingBox, limit = 40 }) => {
    let searchLat = toNumber(lat);
    let searchLon = toNumber(lon);

    if ((!searchLat || !searchLon) && (city || pincode)) {
        const geo = await geocodeLocation(city || pincode);
        if (geo) {
            searchLat = geo.lat;
            searchLon = geo.lon;
        }
    }

    if (!boundingBox && (!searchLat || !searchLon)) {
        throw new Error('Latitude/longitude or city/pincode is required');
    }

    const url = new URL(`${TOMTOM_SEARCH_BASE}/poiSearch/EV%20charging%20station.json`);
    url.searchParams.set('key', TOMTOM_API_KEY);
    url.searchParams.set('categorySet', EV_CATEGORY_SET);
    url.searchParams.set('limit', Math.min(Math.max(limit, 1), 100).toString());
    url.searchParams.set('language', 'en-US');
    url.searchParams.set('view', 'IN');

    if (boundingBox) {
        url.searchParams.set('boundingBox', boundingBox);
        } else {
        url.searchParams.set('lat', searchLat);
        url.searchParams.set('lon', searchLon);
        const radiusMeters = Math.min(Math.max(radiusKm, 1), MAX_RADIUS_KM) * 1000;
        url.searchParams.set('radius', radiusMeters.toString());
    }

    const data = await fetchJson(url.toString());
    const stations = Array.isArray(data.results) ? data.results.map(transformTomTomResult) : [];
    return { stations, context: { lat: searchLat, lon: searchLon } };
};

const getTomTomRoute = async (fromLat, fromLon, toLat, toLon) => {
    if (!fromLat || !fromLon || !toLat || !toLon) {
        throw new Error('Route requires from and to coordinates');
    }
    const url = `${TOMTOM_ROUTING_BASE}/calculateRoute/${fromLat},${fromLon}:${toLat},${toLon}/json?key=${TOMTOM_API_KEY}&traffic=true&travelMode=car&instructionsType=text&language=en-US`;
    return fetchJson(url);
};

const computeBoundingBox = (coordinates = []) => {
    const bbox = {
        minLat: Infinity,
        maxLat: -Infinity,
        minLon: Infinity,
        maxLon: -Infinity
    };
    coordinates.forEach(([lon, lat]) => {
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        bbox.minLat = Math.min(bbox.minLat, lat);
        bbox.maxLat = Math.max(bbox.maxLat, lat);
        bbox.minLon = Math.min(bbox.minLon, lon);
        bbox.maxLon = Math.max(bbox.maxLon, lon);
    });
    if (!Number.isFinite(bbox.minLat)) return null;
    // Expand slightly to ensure stations near edges are included
    const padding = 0.15;
    return {
        minLat: bbox.minLat - padding,
        maxLat: bbox.maxLat + padding,
        minLon: bbox.minLon - padding,
        maxLon: bbox.maxLon + padding
    };
};

const fetchTomTomPlaceById = async (id) => {
    if (!id) return null;
    try {
        const url = `${TOMTOM_SEARCH_BASE}/place.json?entityId=${encodeURIComponent(id)}&key=${TOMTOM_API_KEY}`;
        const data = await fetchJson(url);
        if (Array.isArray(data.results) && data.results.length) {
            return transformTomTomResult(data.results[0]);
        }
        return null;
    } catch (error) {
        console.warn('[TomTom] Place lookup failed:', error.message || error);
        return null;
    }
};

const getAvailabilityForStation = async (station) => {
    if (!station) return estimateAvailability();
    if (!TOMTOM_API_KEY) return estimateAvailability(station);
    try {
        const url = `${TOMTOM_AVAILABILITY_BASE}/availability?key=${TOMTOM_API_KEY}`;
        const payload = {
            chargingAvailabilityRequest: {
                poi: [{
                    id: station.tomtomId || station.id,
                    latitude: station.latitude,
                    longitude: station.longitude
                }]
            }
        };
        const data = await fetchJson(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const record = (data && (data.chargingAvailability || data.results)) ? (data.chargingAvailability || data.results)[0] : null;
        if (!record) throw new Error('No availability record');

        const connectors = Array.isArray(record.connectors)
            ? record.connectors.map((conn, idx) => ({
                id: conn.id || conn.connectorId || `${station.id}-c${idx}`,
                type: conn.connectorType || conn.connectorName || conn.connectorStandard || 'AC',
                status: conn.availability?.currentStatus || conn.availability || conn.status || 'unknown',
                powerKW: conn.powerKW || conn.power || null
            }))
            : [];

        const available = connectors.filter(c => (c.status || '').toLowerCase().includes('available')).length;
        const total = connectors.length || record.totalConnectors || record.connectorCount || station.totalPorts;

        return {
            stationId: station.tomtomId || station.id,
            availablePorts: available,
            busyPorts: Math.max(0, (total || 0) - available),
            totalConnectors: total,
            connectors: connectors.length ? connectors : undefined,
            status: available > 0 ? 'available' : 'busy',
            lastUpdated: new Date().toISOString()
        };
    } catch (error) {
        console.log('[TomTom] Availability API not available, using estimated data:', error.message || error);
        return estimateAvailability(station);
    }
};

const ensureStationDocument = async (stationId, stationData = {}) => {
    let stationDoc = null;
    if (stationId && isValidObjectId(stationId)) {
        stationDoc = await Station.findById(stationId);
    }
    if (!stationDoc && stationId) {
        stationDoc = await Station.findOne({ tomtomId: stationId });
    }
    if (!stationDoc && stationData && stationData.latitude && stationData.longitude) {
        stationDoc = await Station.create({
            tomtomId: stationId,
            name: stationData.name || 'EV Charging Station',
            location: stationData.location || stationData.address?.freeformAddress || 'Unknown location',
            latitude: stationData.latitude,
            longitude: stationData.longitude,
            availablePorts: stationData.availablePorts || stationData.totalPorts || 2,
            totalPorts: stationData.totalPorts || stationData.availablePorts || 2,
            powerOutput: stationData.powerOutput || '50 kW',
            pricePerKWh: stationData.pricePerKWh || 15,
            rating: stationData.rating || 4.5,
            reviews: stationData.reviews || 12,
            amenities: stationData.amenities || [],
            chargingSpeeds: stationData.connectors?.map(conn => conn.powerKW ? `${conn.powerKW} kW` : (conn.type || 'AC')) || ['Fast'],
            estimatedChargingTime: stationData.estimatedChargingTime || {},
            nearbyAmenities: stationData.nearbyAmenities || {}
        });
    }
    if (!stationDoc && stationId) {
        const tomtomStation = await fetchTomTomPlaceById(stationId);
        if (tomtomStation && tomtomStation.latitude && tomtomStation.longitude) {
            stationDoc = await Station.create({
                tomtomId: stationId,
                name: tomtomStation.name,
                location: tomtomStation.location,
                latitude: tomtomStation.latitude,
                longitude: tomtomStation.longitude,
                availablePorts: tomtomStation.availablePorts || tomtomStation.totalPorts || 2,
                totalPorts: tomtomStation.totalPorts || tomtomStation.availablePorts || 2,
                powerOutput: '50 kW',
                pricePerKWh: 15,
                amenities: tomtomStation.amenities || []
            });
        }
    }
    return stationDoc;
};

const formatTimeLabel = (date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit' }).format(date);
};

const formatBookingForResponse = (booking) => {
    if (!booking) return null;
    const station = booking.station || {};
    const start = booking.startTime instanceof Date ? booking.startTime : new Date(booking.startTime);
    const end = booking.endTime instanceof Date ? booking.endTime : new Date(booking.endTime);
    return {
        id: booking._id,
        bookingId: booking._id,
        stationId: station.tomtomId || station._id || booking.station,
        stationName: station.name || 'EV Charging Station',
        location: station.location || station.address || 'Unknown location',
        date: start ? start.toISOString() : null,
        startTime: formatTimeLabel(start),
        endTime: formatTimeLabel(end),
        startTimeIso: start ? start.toISOString() : null,
        endTimeIso: end ? end.toISOString() : null,
        powerOutput: station.powerOutput || 'Fast (50 kW)',
        pricePerKWh: station.pricePerKWh || 15,
        chargingSpeed: booking.chargingSpeed,
        estimatedDuration: booking.estimatedDuration,
        totalCost: booking.totalCost,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        amenities: station.amenities || [],
        latitude: station.latitude,
        longitude: station.longitude
    };
};

// Middleware
const setupMiddleware = (app) => {
    app.use(cors());
    app.use(express.json());
    // Request logger for debugging
    app.use((req, res, next) => {
        console.log(`[REQ] ${req.method} ${req.path}`);
            next();
    });
    // Handle CORS preflight for API routes
    app.options('/api/*', cors());
    app.use((req, res, next) => {
        if (req.path.toLowerCase().endsWith('.html')) {
            res.set('Cache-Control', 'no-store');
        }
        next();
    });
    
    // Serve static files from the Frontend directory
    app.use(express.static(config.frontendPath));
};

// Authentication middleware
const authenticateToken = (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        if (!authHeader) {
            return res.status(401).json({ error: 'No authorization header provided' });
        }

        const parts = authHeader.split(' ');
        const token = parts.length === 2 ? parts[1] : parts[0];
        if (!token) {
            return res.status(401).json({ error: 'No token provided' });
        }

        jwt.verify(token, config.jwtSecret, (err, decoded) => {
            if (err) {
                console.error('Token verification error:', err);
                return res.status(403).json({ error: 'Invalid or expired token' });
            }
            req.user = decoded;
            next();
        });
    } catch (error) {
        console.error('Authentication error:', error);
        res.status(500).json({ error: 'Authentication failed' });
    }
};

// Route handlers
const setupRoutes = (app) => {
    // Friendly routes for static pages
    app.get(['/','/home'], (req, res) => {
        res.sendFile(path.join(config.frontendPath, 'Login.html'));
    });
    app.get('/login', (req, res) => res.redirect('/Login.html'));
    app.get('/register', (req, res) => res.redirect('/Register.html'));
    app.get('/user', (req, res) => res.redirect('/User.html'));

    // OTP Auth routes
    app.post('/api/auth/send-otp', async (req, res) => {
        try {
            const { phone } = req.body;
            if (!phone || !/^[0-9]{10}$/.test(phone)) {
                return res.status(400).json({ error: 'Valid 10-digit phone is required' });
            }

            // Create or find user by phone
            let user = await User.findOne({ phone });
            if (!user) {
                user = await User.create({ name: 'EV User', phone });
            }

            // Generate 6-digit OTP
            const otp = Math.floor(100000 + Math.random() * 900000).toString();
            const salt = await bcrypt.genSalt(10);
            const otpHash = await bcrypt.hash(otp, salt);
            const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

            user.otpHash = otpHash;
            user.otpExpiresAt = otpExpiresAt;
            await user.save();

            // Send via provider if configured; otherwise log for development
            const provider = process.env.OTP_PROVIDER || 'console';
            if (provider === 'console') {
                console.log(`[DEV OTP] Phone: ${phone}, OTP: ${otp}`);
            }

            return res.json({ message: 'OTP sent successfully', dev: provider === 'console' });
        } catch (error) {
            console.error('send-otp error:', error);
            res.status(500).json({ error: 'Failed to send OTP' });
        }
    });

    app.post('/api/auth/verify-otp', async (req, res) => {
        try {
            const { phone, otp, carNumber, name } = req.body;
            if (!phone || !otp) {
                return res.status(400).json({ error: 'Phone and OTP are required' });
            }

            const user = await User.findOne({ phone });
            if (!user || !user.otpHash || !user.otpExpiresAt) {
                return res.status(400).json({ error: 'OTP not requested or expired' });
            }

            if (new Date() > new Date(user.otpExpiresAt)) {
                return res.status(400).json({ error: 'OTP expired. Please request a new one.' });
            }

            const valid = await bcrypt.compare(otp, user.otpHash);
            if (!valid) {
                return res.status(400).json({ error: 'Invalid OTP' });
            }

            if (carNumber) {
                const re = /^[A-Z]{2}\d{2}[A-Z]{2}\d{4}$/;
                if (!re.test(carNumber)) {
                    return res.status(400).json({ error: 'Invalid car number format' });
                }
                user.carNumber = carNumber;
            }

            if (name && !user.name) user.name = name;

            user.verified = true;
            user.otpHash = undefined;
            user.otpExpiresAt = undefined;
            await user.save();

            const token = jwt.sign({ id: user._id, phone: user.phone }, config.jwtSecret, { expiresIn: '24h' });

            res.json({
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    phone: user.phone,
                    carNumber: user.carNumber,
                    verified: user.verified
                }
            });
        } catch (error) {
            console.error('verify-otp error:', error);
            res.status(500).json({ error: 'Failed to verify OTP' });
        }
    });

    // Health check
    app.get('/health', (req, res) => {
        res.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            uptime: process.uptime()
        });
    });

    // Login & registration
    app.post('/login', async (req, res) => {
        try {
            const { email, password } = req.body;
            if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

            const user = await User.findOne({ email });
            if (!user) return res.status(401).json({ error: 'Invalid email or password' });

            const isMatch = await bcrypt.compare(password, user.password || '');
            if (!isMatch) return res.status(401).json({ error: 'Invalid email or password' });

            const token = jwt.sign({ id: user._id, email: user.email }, config.jwtSecret, { expiresIn: '24h' });

            res.status(200).json({
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    phone: user.phone,
                    location: user.location,
                    car: user.car,
                    profilePicture: user.profilePicture,
                    vehicleType: user.vehicleType
                }
            });
        } catch (error) {
            console.error('Login error:', error);
            res.status(500).json({ error: 'Server error during login' });
        }
    });

    app.post('/register', async (req, res) => {
        try {
            const { name, email, password, phone, location, vehicleType, carNumber, car } = req.body;
            if (!name || !email || !password || !phone) {
                return res.status(400).json({ error: 'Missing required fields' });
            }
            if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters long' });
            if (!/^[0-9]{10}$/.test(phone)) return res.status(400).json({ error: 'Phone number must be 10 digits' });
            if (carNumber && !/^[A-Z]{2}\d{2}[A-Z]{2}\d{4}$/.test(carNumber)) {
                return res.status(400).json({ error: 'Invalid car number format. Use format like AP09AB1234' });
            }

            const existingUser = await User.findOne({ email });
            if (existingUser) return res.status(400).json({ error: 'User already exists' });

            const userData = { name, email, password, phone, location: location || '', vehicleType: vehicleType || 'Not Specified' };
            if (carNumber) userData.carNumber = carNumber.toUpperCase();
            if (car && car.batteryCapacity) userData.car = { batteryCapacity: parseFloat(car.batteryCapacity) };

            const user = await User.create(userData);
            const token = jwt.sign({ id: user._id, email: user.email }, config.jwtSecret, { expiresIn: '24h' });

            res.status(201).json({
                message: 'User registered successfully',
                token,
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    phone: user.phone,
                    location: user.location,
                    vehicleType: user.vehicleType
                }
            });
        } catch (error) {
            console.error('Registration error:', error);
            if (error.name === 'ValidationError') {
                return res.status(400).json({ error: 'Validation failed', details: Object.keys(error.errors).reduce((acc, key) => {
                        acc[key] = error.errors[key].message;
                        return acc;
                }, {})});
            }
            res.status(500).json({ error: 'Registration failed' });
        }
    });

    app.post('/refresh-token', authenticateToken, async (req, res) => {
        try {
            const user = await User.findById(req.user.id);
            if (!user) return res.status(404).json({ error: 'User not found' });

            const token = jwt.sign({ id: user._id, email: user.email }, config.jwtSecret, { expiresIn: '1h' });
            res.json({ token });
        } catch (error) {
            console.error('Token refresh error:', error);
            res.status(500).json({ error: 'Failed to refresh token' });
        }
    });

    // Protected profile, car-details, update-location routes (same as you had)
    app.get('/profile', authenticateToken, async (req, res) => {
        try {
            const user = await User.findById(req.user.id).select('-password');
            if (!user) return res.status(404).json({ error: 'User not found' });

            const userBookings = await Booking.find({ user: user._id }).populate('station').sort({ startTime: -1 });
            res.json({
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    phone: user.phone || '',
                    location: user.location || '',
                    profilePicture: user.profilePicture || 'https://via.placeholder.com/150'
                },
                car: user.car || null,
                bookings: userBookings
            });
        } catch (error) {
            console.error('Profile error:', error);
            res.status(500).json({ error: 'Failed to fetch profile', message: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error' });
        }
    });

    app.post('/car-details', authenticateToken, async (req, res) => {
        try {
            const carDetails = req.body;
            const user = await User.findById(req.user.id);
            if (!user) return res.status(404).json({ error: 'User not found' });

            user.car = carDetails;
            await user.save();
            res.json({ message: 'Car details updated successfully', car: carDetails });
        } catch (error) {
            console.error('Car details error:', error);
            res.status(500).json({ error: 'Failed to update car details' });
        }
    });

    app.post('/update-location', authenticateToken, async (req, res) => {
        try {
            const { location } = req.body;
            const user = await User.findById(req.user.id);
            if (!user) return res.status(404).json({ error: 'User not found' });
            user.location = location;
            await user.save();
            res.json({ message: 'Location updated successfully', location });
        } catch (error) {
            console.error('Location update error:', error);
            res.status(500).json({ error: 'Failed to update location' });
        }
    });

    app.get('/api/tomtom/stations', async (req, res) => {
        try {
            const { lat, lon, radius = DEFAULT_RADIUS_KM, city, pincode, limit } = req.query;
            const result = await fetchStationsWithContext({
                lat,
                lon,
                radiusKm: toNumber(radius, DEFAULT_RADIUS_KM),
                city,
                pincode,
                limit: toNumber(limit, 40)
            });
            res.json({
                stations: result.stations,
                count: result.stations.length,
                center: result.context
            });
        } catch (error) {
            console.error('[TomTom] stations error:', error);
            res.status(500).json({ error: 'Failed to fetch stations', details: error.message || error });
        }
    });

    app.get('/api/tomtom/availability/:stationId', async (req, res) => {
        try {
            const { stationId } = req.params;
            const { lat, lon } = req.query;
            let station = null;

            if (stationId && isValidObjectId(stationId)) {
                station = await Station.findById(stationId).lean();
            }
            if (!station) {
                station = await Station.findOne({ tomtomId: stationId }).lean();
            }
            if (!station && lat && lon) {
                station = {
                    id: stationId,
                    tomtomId: stationId,
                    latitude: parseFloat(lat),
                    longitude: parseFloat(lon),
                    totalPorts: 4
                };
            }
            if (!station) {
                station = await fetchTomTomPlaceById(stationId);
            }
            if (!station) {
                return res.status(404).json({ error: 'Station not found' });
            }

            const availability = await getAvailabilityForStation(station);
            res.json(availability);
        } catch (error) {
            console.error('[TomTom] availability error:', error);
            res.status(500).json({ error: 'Failed to fetch availability', details: error.message || error });
        }
    });

    app.get('/api/tomtom/stations-with-availability', async (req, res) => {
        try {
            const { lat, lon, radius = DEFAULT_RADIUS_KM, city, pincode, fastCharging, connectorType, slotsAvailable } = req.query;
            const { stations } = await fetchStationsWithContext({
                lat,
                lon,
                radiusKm: toNumber(radius, DEFAULT_RADIUS_KM),
                city,
                pincode
            });

            const enrichedStations = await Promise.all(
                stations.map(async (station) => {
                    try {
                        const availability = await getAvailabilityForStation(station);
                        return combineStationWithAvailability(station, availability);
                    } catch (error) {
                        console.warn('[TomTom] availability combine error:', error.message || error);
                        return combineStationWithAvailability(station, estimateAvailability(station));
                    }
                })
            );

            let filtered = enrichedStations;
            if (fastCharging === 'true') {
                filtered = filtered.filter(station => station.fastCharging || (station.connectors || []).some(c => (c.powerKW || 0) >= 50));
            }
            if (connectorType) {
                const typeLower = connectorType.toLowerCase();
                filtered = filtered.filter(station => (station.connectorTypes || []).some(type => type.toLowerCase() === typeLower));
            }
            if (slotsAvailable === 'true') {
                filtered = filtered.filter(station => (station.availablePorts || 0) > 0);
            }

            res.json({
                stations: filtered,
                count: filtered.length,
                filters: {
                    fastCharging,
                    connectorType,
                    slotsAvailable
                }
            });
        } catch (error) {
            console.error('[TomTom] stations-with-availability error:', error);
            res.status(500).json({ error: 'Failed to fetch stations with availability', details: error.message || error });
        }
    });

    app.get('/api/tomtom/route', async (req, res) => {
        try {
            const { from, to } = req.query;
            if (!from || !to) {
                return res.status(400).json({ error: 'Query params "from" and "to" are required in lat,lon format' });
            }
            const [fromLat, fromLon] = from.split(',').map(Number);
            const [toLat, toLon] = to.split(',').map(Number);
            if (![fromLat, fromLon, toLat, toLon].every(Number.isFinite)) {
                return res.status(400).json({ error: 'Invalid coordinates supplied' });
            }
            const routeData = await getTomTomRoute(fromLat, fromLon, toLat, toLon);
            res.json(routeData);
        } catch (error) {
            console.error('[TomTom] route error:', error);
            res.status(500).json({ error: 'Failed to fetch route', details: error.message || error });
        }
    });

    app.get('/api/tomtom/geocode', async (req, res) => {
        try {
            const { query } = req.query;
            if (!query) return res.status(400).json({ error: 'query parameter is required' });
            const loc = await geocodeLocation(query);
            if (!loc) return res.status(404).json({ error: 'Location not found' });
            res.json(loc);
        } catch (error) {
            console.error('[TomTom] geocode error:', error);
            res.status(500).json({ error: 'Failed to geocode', details: error.message || error });
        }
    });

    // Mock demo endpoint (no API key required)
    app.get('/api/mock/city-route-stations', async (req, res) => {
        const { fromCity = 'Mumbai', toCity = 'Pune' } = req.query;
        // Mock route between cities
        const routes = {
            'Mumbai-Pune': {
                from: { city: 'Mumbai', lat: 19.0760, lon: 72.8777 },
                to: { city: 'Pune', lat: 18.5204, lon: 73.8567 },
                coordinates: [
                    [72.8777, 19.0760], [72.9, 18.95], [73.0, 18.85], [73.1, 18.75], [73.2, 18.65], [73.3, 18.57], [73.8567, 18.5204]
                ],
                distanceKm: '150',
                durationMin: 180
            },
            'Delhi-Agra': {
                from: { city: 'Delhi', lat: 28.7041, lon: 77.1025 },
                to: { city: 'Agra', lat: 27.1767, lon: 78.0081 },
                coordinates: [
                    [77.1025, 28.7041], [77.2, 28.5], [77.5, 28.2], [78.0081, 27.1767]
                ],
                distanceKm: '210',
                durationMin: 240
            }
        };
        
        const key = `${fromCity}-${toCity}`;
        const route = routes[key] || routes['Mumbai-Pune'];
        
        // Mock stations along corridor
        const allStations = [
            { name: 'FastCharge Station 1', location: 'Wakad, Pune', lat: 18.58, lon: 73.7, tomtomId: 's1', availablePorts: 3, totalPorts: 4, fastCharging: true },
            { name: 'EV Hub Lonavala', location: 'Lonavala', lat: 18.76, lon: 73.4, tomtomId: 's2', availablePorts: 1, totalPorts: 2, fastCharging: false },
            { name: 'Charge Point Khandala', location: 'Khandala', lat: 18.71, lon: 73.36, tomtomId: 's3', availablePorts: 0, totalPorts: 2, fastCharging: true },
            { name: 'Quick Charge Station', location: 'Kulhdgaon', lat: 18.9, lon: 73.2, tomtomId: 's4', availablePorts: 2, totalPorts: 3, fastCharging: false }
        ];
        
        const stations = allStations.map(s => ({
            ...s,
            latitude: s.lat,
            longitude: s.lon,
            powerOutput: s.fastCharging ? '100 kW' : '50 kW',
            pricePerKWh: 12,
            rating: 4.5,
            reviews: 25,
            amenities: ['WiFi', 'Café', 'Restroom'],
            chargingSpeeds: [s.fastCharging ? '100 kW' : '50 kW'],
            estimatedChargingTime: { '80-20%': '45 mins' },
            _distanceToRouteMeters: Math.floor(Math.random() * 500)
        }));
        
        res.json({
            from: route.from,
            to: route.to,
            route: {
                distanceKm: route.distanceKm,
                durationMin: route.durationMin,
                coordinates: route.coordinates
            },
            bounds: { minLat: 18.5, maxLat: 19.1, minLon: 72.8, maxLon: 73.9 },
            corridorMeters: 1500,
            stations,
            count: stations.length
        });
    });

    app.get('/api/tomtom/city-route-stations', async (req, res) => {
        try {
            const { fromCity, toCity, corridorMeters = 1000 } = req.query;
            const corridor = Math.max(0, parseInt(corridorMeters, 10) || 1000);
            if (!fromCity || !toCity) {
                return res.status(400).json({ error: 'fromCity and toCity are required' });
            }
            const fromLocation = await geocodeLocation(fromCity);
            const toLocation = await geocodeLocation(toCity);
            if (!fromLocation || !toLocation) {
                return res.status(404).json({ error: 'Unable to geocode supplied cities' });
            }

            const routeData = await getTomTomRoute(fromLocation.lat, fromLocation.lon, toLocation.lat, toLocation.lon);
            const mainRoute = routeData.routes && routeData.routes[0];
            if (!mainRoute) {
                return res.status(500).json({ error: 'Unable to build route between cities' });
            }

            // Extract coordinates from route legs/points (fallbacks handled)
            const coordinates = [];
            if (Array.isArray(mainRoute.legs) && mainRoute.legs.length) {
                mainRoute.legs.forEach(leg => {
                    (leg.points || []).forEach(pt => {
                        const lon = pt.longitude ?? pt.lon ?? pt[0];
                        const lat = pt.latitude ?? pt.lat ?? pt[1];
                        if (Number.isFinite(lat) && Number.isFinite(lon)) {
                            coordinates.push([lon, lat]);
                        }
                    });
                });
            } else if (Array.isArray(mainRoute.shape) && mainRoute.shape.length) {
                // Some TomTom responses include a simple shape
                mainRoute.shape.forEach(pt => {
                    if (Array.isArray(pt) && pt.length >= 2) coordinates.push([pt[1], pt[0]]);
                });
            }

            if (!coordinates.length) {
                return res.status(500).json({ error: 'No route coordinates available' });
            }

            const bbox = computeBoundingBox(coordinates.map(([lon, lat]) => [lon, lat]));
            const boundingBoxParam = bbox ? `${bbox.minLon},${bbox.minLat},${bbox.maxLon},${bbox.maxLat}` : null;

            // Fetch candidate stations within bounding box (limits search size)
            const { stations } = await fetchStationsWithContext({
                boundingBox: boundingBoxParam,
                lat: fromLocation.lat,
                lon: fromLocation.lon,
                limit: 200
            });

            // Helper: convert lat/lon to local meters (equirectangular approximation)
            const R = 6371000; // earth radius meters
            const deg2rad = Math.PI / 180;
            const meanLat = ((fromLocation.lat + toLocation.lat) / 2) * deg2rad;
            const cosMeanLat = Math.cos(meanLat);

            const latLonToXY = (lat, lon) => {
                const x = lon * deg2rad * R * cosMeanLat;
                const y = lat * deg2rad * R;
                return [x, y];
            };

            // Build polyline in XY
            const polyXY = coordinates.map(([lon, lat]) => latLonToXY(lat, lon));

            const pointToSegmentDist = (px, py, x1, y1, x2, y2) => {
                const dx = x2 - x1;
                const dy = y2 - y1;
                if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
                const t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
                if (t < 0) return Math.hypot(px - x1, py - y1);
                if (t > 1) return Math.hypot(px - x2, py - y2);
                const projx = x1 + t * dx;
                const projy = y1 + t * dy;
                return Math.hypot(px - projx, py - projy);
            };

            const pointToPolylineDistanceMeters = (plat, plon) => {
                const [px, py] = latLonToXY(plat, plon);
                let minD = Infinity;
                for (let i = 0; i < polyXY.length - 1; i++) {
                    const [x1, y1] = polyXY[i];
                    const [x2, y2] = polyXY[i + 1];
                    const d = pointToSegmentDist(px, py, x1, y1, x2, y2);
                    if (d < minD) minD = d;
                }
                return minD;
            };

            // Filter stations within corridor distance
            const stationsWithinCorridor = stations.filter(station => {
                if (typeof station.latitude !== 'number' || typeof station.longitude !== 'number') return false;
                const d = pointToPolylineDistanceMeters(station.latitude, station.longitude);
                station._distanceToRouteMeters = Math.round(d);
                return d <= corridor;
            });

            // Enrich with availability and combine
            const enrichedStations = await Promise.all(stationsWithinCorridor.map(async (station) => {
                try {
                    const availability = await getAvailabilityForStation(station);
                    return combineStationWithAvailability(station, availability);
                } catch (error) {
                    console.warn('[TomTom] availability combine error:', error.message || error);
                    return combineStationWithAvailability(station, estimateAvailability(station));
                }
            }));

            // Sort by distance to route then by distance from origin
            enrichedStations.sort((a, b) => (a._distanceToRouteMeters || 0) - (b._distanceToRouteMeters || 0));

            const routeSummary = mainRoute.summary || {};
            res.json({
                from: {
                    city: fromCity,
                    lat: fromLocation.lat,
                    lon: fromLocation.lon
                },
                to: {
                    city: toCity,
                    lat: toLocation.lat,
                    lon: toLocation.lon
                },
                route: {
                    distanceKm: routeSummary.lengthInMeters ? (routeSummary.lengthInMeters / 1000).toFixed(1) : null,
                    durationMin: routeSummary.travelTimeInSeconds ? Math.round(routeSummary.travelTimeInSeconds / 60) : null,
                    coordinates
                },
                bounds: bbox,
                corridorMeters: corridor,
                stations: enrichedStations,
                count: enrichedStations.length
            });
        } catch (error) {
            console.error('[TomTom] city-route-stations error:', error);
            res.status(500).json({ error: 'Failed to fetch city-route stations', details: error.message || error });
        }
    });

    app.get('/stations/:id', async (req, res) => {
        try {
            const { id } = req.params;
            let station = null;
            if (isValidObjectId(id)) {
                station = await Station.findById(id).lean();
            }
            if (!station) {
                station = await Station.findOne({ tomtomId: id }).lean();
            }
            if (!station) {
                station = await fetchTomTomPlaceById(id);
            }
            if (!station) {
                return res.status(404).json({ error: 'Station not found' });
            }
            res.json(station);
        } catch (error) {
            console.error('Fetch station error:', error);
            res.status(500).json({ error: 'Failed to fetch station', details: error.message || error });
        }
    });

    app.get('/bookings', authenticateToken, async (req, res) => {
        try {
            const bookings = await Booking.find({ user: req.user.id })
                .populate('station')
                .sort({ startTime: -1 });
            res.json(bookings.map(formatBookingForResponse));
        } catch (error) {
            console.error('Bookings fetch error:', error);
            res.status(500).json({ error: 'Failed to fetch bookings', details: error.message || error });
        }
    });

    app.get('/bookings/:id', authenticateToken, async (req, res) => {
        try {
            const booking = await Booking.findById(req.params.id).populate('station');
            if (!booking) {
                return res.status(404).json({ error: 'Booking not found' });
            }
            res.json(formatBookingForResponse(booking));
        } catch (error) {
            console.error('Booking detail error:', error);
            res.status(500).json({ error: 'Failed to fetch booking', details: error.message || error });
        }
    });

    app.post('/bookings', authenticateToken, async (req, res) => {
        try {
            const { stationId, date, startTime, endTime, stationData } = req.body;
            if (!stationId) {
                return res.status(400).json({ error: 'stationId is required' });
            }
            const start = startTime ? new Date(startTime) : (date ? new Date(date) : null);
            const end = endTime ? new Date(endTime) : start ? new Date(start.getTime() + 60 * 60000) : null;
            if (!start || Number.isNaN(start.getTime()) || !end || Number.isNaN(end.getTime())) {
                return res.status(400).json({ error: 'Valid startTime and endTime are required' });
            }
            if (end <= start) {
                return res.status(400).json({ error: 'endTime must be after startTime' });
            }

            const stationDoc = await ensureStationDocument(stationId, stationData);
            if (!stationDoc) {
                return res.status(404).json({ error: 'Station could not be located for booking' });
            }

            if (typeof stationDoc.availablePorts === 'number' && stationDoc.availablePorts <= 0) {
                return res.status(400).json({ error: 'No ports available at this station' });
            }

            if (typeof stationDoc.availablePorts === 'number') {
                stationDoc.availablePorts = Math.max(0, stationDoc.availablePorts - 1);
                await stationDoc.save();
            }

            const durationMinutes = Math.round((end - start) / 60000);
            const estimatedDuration = `${durationMinutes} mins`;
            const chargingSpeed = stationDoc.powerOutput || 'Fast (50 kW)';
            const pricePerKWh = stationDoc.pricePerKWh || 15;
            const totalCost = Number(((pricePerKWh * durationMinutes) / 60).toFixed(2));

            const booking = await Booking.create({
                user: req.user.id,
                station: stationDoc._id,
                startTime: start,
                endTime: end,
                status: 'confirmed',
                chargingSpeed,
                estimatedDuration,
                totalCost,
                paymentStatus: 'pending'
            });

            await booking.populate('station');
            res.status(201).json(formatBookingForResponse(booking));
        } catch (error) {
            console.error('Booking creation error:', error);
            res.status(500).json({ error: 'Failed to create booking', details: error.message || error });
        }
    });
};

// Initialize server
const initializeServer = async () => {
    try {
        console.log('Attempting to connect to MongoDB...');
        await connectDB();
        console.log('MongoDB connection successful!');

        setupMiddleware(app);
        setupRoutes(app);

        // Error handling middleware
        app.use((err, req, res, next) => {
            console.error('Error:', { message: err.message, stack: err.stack, path: req.path, method: req.method });
            res.status(500).json({ error: 'Internal Server Error', message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong' });
        });

        // 404 handler
        app.use((req, res) => {
            console.log('404 - Route not found:', req.path);
            res.status(404).sendFile(path.join(__dirname, '../Frontend/404.html'));
        });

        // debug print of ports
        console.log('process.env.PORT =', process.env.PORT);
        console.log('config.port =', config.port);

        const server = app.listen(config.port, () => {
            console.log('Server started successfully');
            console.log(`Server is running on http://localhost:${config.port}`);
            console.log('Serving static files from:', config.frontendPath);
        });

        server.on('error', (error) => {
            console.error('Server error:', error);
            if (error.code === 'EADDRINUSE') {
                console.error(`Port ${config.port} is already in use. Please try a different port or stop the process using it.`);
            }
            process.exit(1);
        });

        process.on('unhandledRejection', (reason, promise) => {
            console.error('Unhandled Rejection at:', promise, 'reason:', reason);
        });

        process.on('SIGTERM', () => {
            console.log('SIGTERM received. Shutting down gracefully...');
            server.close(() => {
                console.log('Server closed');
                process.exit(0);
            });
        });

    } catch (error) {
        console.error('Failed to initialize server:', { message: error.message, stack: error.stack });
        process.exit(1);
    }
};

initializeServer();

module.exports = app;
