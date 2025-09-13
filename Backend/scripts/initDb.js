const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Station = require('../models/Station');

const sampleStations = [
    {
        name: 'Vijayawada EV Hub',
        location: 'MG Road, Vijayawada',
        latitude: 16.5062,
        longitude: 80.6480,
        availablePorts: 4,
        totalPorts: 6,
        powerOutput: '150kW',
        pricePerKWh: 0.35,
        rating: 4,
        reviews: 25,
        amenities: ['Restroom', 'Cafe', 'WiFi'],
        operatingHours: '24/7',
        realTimeAvailability: true,
        chargingSpeeds: ['50kW', '100kW', '150kW'],
        estimatedChargingTime: {
            '50kW': '2-3 hours',
            '100kW': '1-1.5 hours',
            '150kW': '30-45 minutes'
        },
        nearbyAmenities: {
            restaurants: ['McDonalds', 'KFC', 'Pizza Hut'],
            shopping: ['PVP Mall', 'Trends', 'Reliance Digital'],
            entertainment: ['PVP Cinemas', 'Fun City']
        }
    },
    {
        name: 'Benz Circle Charging Station',
        location: 'Benz Circle, Vijayawada',
        latitude: 16.5085,
        longitude: 80.6423,
        availablePorts: 3,
        totalPorts: 5,
        powerOutput: '120kW',
        pricePerKWh: 0.30,
        rating: 3,
        reviews: 18,
        amenities: ['Restroom', 'Waiting Area'],
        operatingHours: '6:00 AM - 10:00 PM',
        realTimeAvailability: true,
        chargingSpeeds: ['50kW', '100kW', '120kW'],
        estimatedChargingTime: {
            '50kW': '2-3 hours',
            '100kW': '1-1.5 hours',
            '120kW': '45-60 minutes'
        },
        nearbyAmenities: {
            restaurants: ['Paradise', 'Bawarchi', 'Swagath'],
            shopping: ['Big Bazaar', 'More', 'D-Mart'],
            entertainment: ['PVP Square']
        }
    }
];

const initializeDatabase = async () => {
    try {
        // Connect to MongoDB
        await connectDB();
        console.log('Connected to MongoDB');

        // Clear existing stations
        await Station.deleteMany({});
        console.log('Cleared existing stations');

        // Insert sample stations
        const stations = await Station.insertMany(sampleStations);
        console.log(`Inserted ${stations.length} stations`);

        console.log('Database initialization completed successfully');
        process.exit(0);
    } catch (error) {
        console.error('Error initializing database:', error);
        process.exit(1);
    }
};

initializeDatabase(); 