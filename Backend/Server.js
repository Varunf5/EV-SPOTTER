const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const connectDB = require('./config/db');
const User = require('./models/User');
const Station = require('./models/Station');
const Booking = require('./models/Booking');

// Initialize express app
const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Configuration
const config = {
    frontendPath: path.join(__dirname, '../Frontend'),
    port: PORT,
    jwtSecret: JWT_SECRET
};

// Middleware
const setupMiddleware = (app) => {
    app.use(cors());
    app.use(express.json());
    
    // Serve static files from the Frontend directory
    app.use(express.static(config.frontendPath));
    
    // Serve the main HTML file for all other routes
    app.get('*', (req, res) => {
        res.sendFile(path.join(config.frontendPath, 'index.html'));
    });
};

// Authentication middleware
const authenticateToken = (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        if (!authHeader) {
            return res.status(401).json({ error: 'No authorization header provided' });
        }

        const token = authHeader.split(' ')[1];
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
    // Health check
    app.get('/health', (req, res) => {
        res.json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            uptime: process.uptime()
        });
    });

    // Login route
    app.post('/login', async (req, res) => {
        try {
            const { email, password } = req.body;
            
            if (!email || !password) {
                return res.status(400).json({ error: 'Email and password are required' });
            }
            
            const user = await User.findOne({ email });
            
            if (!user) {
                return res.status(401).json({ error: 'Invalid email or password' });
            }
            
            const isMatch = await bcrypt.compare(password, user.password);
            
            if (!isMatch) {
                return res.status(401).json({ error: 'Invalid email or password' });
            }
            
            const token = jwt.sign(
                { userId: user._id, email: user.email },
                config.jwtSecret,
                { expiresIn: '24h' }
            );
            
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
            const { name, email, password, phone, location, vehicleType } = req.body;

            // Validate required fields
            if (!name || !email || !password || !phone) {
                return res.status(400).json({ 
                    error: 'Missing required fields',
                    details: {
                        name: !name ? 'Name is required' : null,
                        email: !email ? 'Email is required' : null,
                        password: !password ? 'Password is required' : null,
                        phone: !phone ? 'Phone number is required' : null
                    }
                });
            }

            // Check if user already exists
            const existingUser = await User.findOne({ email });
            if (existingUser) {
                return res.status(400).json({ error: 'User already exists' });
            }

            // Create new user
            const user = await User.create({
                name,
                email,
                password,
                phone,
                location: location || '',
                vehicleType: vehicleType || 'Not Specified'
            });

            // Generate JWT token
            const token = jwt.sign(
                { id: user._id, email: user.email },
                config.jwtSecret,
                { expiresIn: '24h' }
            );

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
                return res.status(400).json({ 
                    error: 'Validation failed',
                    details: Object.keys(error.errors).reduce((acc, key) => {
                        acc[key] = error.errors[key].message;
                        return acc;
                    }, {})
                });
            }
            res.status(500).json({ error: 'Registration failed' });
        }
    });

    app.post('/refresh-token', authenticateToken, async (req, res) => {
        try {
            const user = await User.findById(req.user.id);
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

            // Generate new token with 1 hour expiration
            const token = jwt.sign(
                { id: user._id, email: user.email },
                config.jwtSecret,
                { expiresIn: '1h' }
            );

            res.json({ token });
        } catch (error) {
            console.error('Token refresh error:', error);
            res.status(500).json({ error: 'Failed to refresh token' });
        }
    });

    // Protected routes
    app.get('/profile', authenticateToken, async (req, res) => {
        try {
            const user = await User.findById(req.user.id).select('-password');
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

            const userBookings = await Booking.find({ userId: user._id })
                .sort({ createdAt: -1 });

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
            res.status(500).json({ 
                error: 'Failed to fetch profile',
                message: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
            });
        }
    });

    app.post('/car-details', authenticateToken, async (req, res) => {
        try {
            const carDetails = req.body;
            const user = await User.findById(req.user.id);
            
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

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
            
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

            user.location = location;
            await user.save();
            res.json({ message: 'Location updated successfully', location });
        } catch (error) {
            console.error('Location update error:', error);
            res.status(500).json({ error: 'Failed to update location' });
        }
    });

    // Station routes
    app.get('/stations', async (req, res) => {
        try {
            const { location, latitude, longitude, radius, vehicleType, powerOutput, priceRange } = req.query;
            console.log('Station search params:', { location, latitude, longitude, radius, vehicleType, powerOutput, priceRange });
            
            let query = {};
            
            if (location) {
                // Search by location name (case-insensitive)
                query.location = { 
                    $regex: new RegExp(location, 'i') 
                };
            }
            
            if (latitude && longitude && radius) {
                // Convert radius from km to degrees (approximate)
                const radiusInDegrees = radius / 111.32;
                const lat = parseFloat(latitude);
                const lng = parseFloat(longitude);
                
                console.log('Location search:', { lat, lng, radiusInDegrees });
                
                // Add geospatial query
                query.$or = [
                    {
                        latitude: {
                            $gte: lat - radiusInDegrees,
                            $lte: lat + radiusInDegrees
                        },
                        longitude: {
                            $gte: lng - radiusInDegrees,
                            $lte: lng + radiusInDegrees
                        }
                    }
                ];

                // Add additional filters if provided
                if (powerOutput) {
                    query.powerOutput = { $gte: parseInt(powerOutput) };
                }

                if (priceRange) {
                    const [minPrice, maxPrice] = priceRange.split('-').map(Number);
                    if (!isNaN(minPrice) && !isNaN(maxPrice)) {
                        query.pricePerKWh = {
                            $gte: minPrice,
                            $lte: maxPrice
                        };
                    }
                }

                if (vehicleType) {
                    query.chargingSpeeds = { $exists: true };
                }
            }

            // Only show stations with available ports
            query.availablePorts = { $gt: 0 };

            console.log('MongoDB query:', JSON.stringify(query, null, 2));
            
            const stations = await Station.find(query);
            console.log(`Found ${stations.length} stations`);
            
            // If location-based search, calculate distances
            if (latitude && longitude) {
                const lat = parseFloat(latitude);
                const lng = parseFloat(longitude);
                
                stations.forEach(station => {
                    const distance = calculateDistance(
                        lat,
                        lng,
                        station.latitude,
                        station.longitude
                    );
                    station.distance = distance;
                });
                
                // Sort by distance
                stations.sort((a, b) => a.distance - b.distance);
            }
            
            // Add additional station information
            const enhancedStations = stations.map(station => ({
                ...station.toObject(),
                isAvailable: station.availablePorts > 0,
                estimatedChargingTime: station.estimatedChargingTime || {},
                amenities: station.amenities || [],
                rating: station.rating || 0,
                reviews: station.reviews || 0
            }));
            
            res.json(enhancedStations);
        } catch (error) {
            console.error('Error fetching stations:', error);
            res.status(500).json({ 
                error: 'Failed to fetch stations',
                details: error.message 
            });
        }
    });

    // Helper function to calculate distance between two points
    function calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371; // Radius of the earth in km
        const dLat = deg2rad(lat2 - lat1);
        const dLon = deg2rad(lon2 - lon1);
        const a = 
            Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) * 
            Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        return R * c; // Distance in km
    }

    function deg2rad(deg) {
        return deg * (Math.PI/180);
    }

    app.get('/stations/:id', async (req, res) => {
        try {
            const station = await Station.findById(req.params.id);
            if (!station) {
                return res.status(404).json({ error: 'Station not found' });
            }
            res.json(station);
        } catch (error) {
            console.error('Error fetching station:', error);
            res.status(500).json({ error: 'Failed to fetch station' });
        }
    });

    // Booking routes
    app.post('/bookings', authenticateToken, async (req, res) => {
        try {
            const { stationId, date, startTime, endTime } = req.body;
            const station = await Station.findById(stationId);
            
            if (!station) {
                return res.status(404).json({ error: 'Station not found' });
            }

            if (station.availablePorts <= 0) {
                return res.status(400).json({ error: 'No available ports at this station' });
            }

            const newBooking = await Booking.create({
                userId: req.user.id,
                stationId,
                stationName: station.name,
                location: station.location,
                date,
                startTime,
                endTime,
                powerOutput: station.powerOutput,
                pricePerKWh: station.pricePerKWh,
                status: 'Booked',
                createdAt: new Date().toISOString()
            });

            station.availablePorts--;
            await station.save();

            res.status(201).json(newBooking);
        } catch (error) {
            console.error('Booking error:', error);
            res.status(500).json({ error: 'Failed to create booking' });
        }
    });

    app.get('/bookings/:id', authenticateToken, async (req, res) => {
        try {
            const booking = await Booking.findById(req.params.id);
            if (!booking) {
                return res.status(404).json({ error: 'Booking not found' });
            }

            if (booking.userId.toString() !== req.user.id) {
                return res.status(403).json({ error: 'Not authorized to view this booking' });
            }

            res.json(booking);
        } catch (error) {
            console.error('Error fetching booking:', error);
            res.status(500).json({ error: 'Failed to fetch booking' });
        }
    });

    app.put('/bookings/:id', authenticateToken, async (req, res) => {
        try {
            const { id } = req.params;
            const { status } = req.body;
            const booking = await Booking.findById(id);

            if (!booking) {
                return res.status(404).json({ error: 'Booking not found' });
            }

            if (booking.userId.toString() !== req.user.id) {
                return res.status(403).json({ error: 'Not authorized to update this booking' });
            }

            booking.status = status;

            if (status === 'Completed' || status === 'Cancelled') {
                const station = await Station.findById(booking.stationId);
                if (station) {
                    station.availablePorts++;
                    await station.save();
                }
            }

            await booking.save();

            res.json(booking);
        } catch (error) {
            console.error('Update booking error:', error);
            res.status(500).json({ error: 'Failed to update booking' });
        }
    });
};

// Initialize server
const initializeServer = async () => {
    try {
        // Connect to MongoDB
        console.log('Attempting to connect to MongoDB...');
        await connectDB();
        console.log('MongoDB connection successful!');

        setupMiddleware(app);
        setupRoutes(app);

        // Add error handling middleware after all routes
        app.use((err, req, res, next) => {
            console.error('Error:', {
                message: err.message,
                stack: err.stack,
                path: req.path,
                method: req.method,
                body: req.body
            });
            res.status(500).json({ 
                error: 'Internal Server Error',
                message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
            });
        });

        // Add error handling for 404 routes
        app.use((req, res) => {
            console.log('404 - Route not found:', req.path);
            res.status(404).sendFile(path.join(__dirname, '../Frontend/404.html'));
        });

        const server = app.listen(config.port, () => {
            console.log('Server started successfully');
            console.log(`Server is running on http://localhost:${config.port}`);
            console.log('Serving static files from:', config.frontendPath);
            console.log('Available endpoints:');
            console.log('- POST /register - User registration');
            console.log('- POST /login - User login');
            console.log('- GET /profile - Get user profile (protected)');
            console.log('- POST /car-details - Update car details (protected)');
            console.log('- GET /stations - Get all charging stations');
            console.log('- GET /stations/:id - Get specific station');
        });

        // Handle server errors
        server.on('error', (error) => {
            console.error('Server error:', {
                code: error.code,
                message: error.message,
                stack: error.stack
            });
            if (error.code === 'EADDRINUSE') {
                console.error(`Port ${config.port} is already in use. Please try a different port.`);
            }
            process.exit(1);
        });

        // Handle unhandled promise rejections
        process.on('unhandledRejection', (reason, promise) => {
            console.error('Unhandled Rejection at:', promise, 'reason:', reason);
        });

        // Handle process termination
        process.on('SIGTERM', () => {
            console.log('SIGTERM received. Shutting down gracefully...');
            server.close(() => {
                console.log('Server closed');
                process.exit(0);
            });
        });

    } catch (error) {
        console.error('Failed to initialize server:', {
            message: error.message,
            stack: error.stack
        });
        process.exit(1);
    }
};

// Start the server
initializeServer();
