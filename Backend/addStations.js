const mongoose = require('mongoose');
const Station = require('./models/Station');
const connectDB = require('./config/db');

// Sample station data for Andhra Pradesh and Telangana
const stations = [
    // Andhra Pradesh Stations
    {
        name: "Tata Power Charging Station",
        location: "Vijayawada",
        latitude: 16.5062,
        longitude: 80.6480,
        availablePorts: 4,
        totalPorts: 6,
        powerOutput: 150,
        pricePerKWh: 0.35,
        rating: 4.5,
        reviews: 120,
        amenities: ["Restroom", "Cafe", "Parking", "WiFi"],
        chargingSpeeds: ["50kW", "100kW", "150kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "25-35 minutes",
            "150kW": "15-25 minutes"
        }
    },
    {
        name: "EESL Charging Hub",
        location: "Visakhapatnam",
        latitude: 17.6868,
        longitude: 83.2185,
        availablePorts: 3,
        totalPorts: 4,
        powerOutput: 100,
        pricePerKWh: 0.30,
        rating: 4.2,
        reviews: 85,
        amenities: ["Restroom", "Parking"],
        chargingSpeeds: ["50kW", "100kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "25-35 minutes"
        }
    },
    {
        name: "Tirupati EV Station",
        location: "Tirupati",
        latitude: 13.6288,
        longitude: 79.4192,
        availablePorts: 2,
        totalPorts: 3,
        powerOutput: 50,
        pricePerKWh: 0.25,
        rating: 4.0,
        reviews: 65,
        amenities: ["Restroom", "Parking"],
        chargingSpeeds: ["50kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes"
        }
    },
    {
        name: "Guntur City Charging",
        location: "Guntur",
        latitude: 16.3008,
        longitude: 80.4428,
        availablePorts: 2,
        totalPorts: 3,
        powerOutput: 100,
        pricePerKWh: 0.32,
        rating: 4.3,
        reviews: 45,
        amenities: ["Restroom", "Parking", "Cafe"],
        chargingSpeeds: ["50kW", "100kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "25-35 minutes"
        }
    },
    {
        name: "Nellore EV Hub",
        location: "Nellore",
        latitude: 14.4426,
        longitude: 79.9865,
        availablePorts: 2,
        totalPorts: 2,
        powerOutput: 50,
        pricePerKWh: 0.28,
        rating: 4.1,
        reviews: 35,
        amenities: ["Restroom", "Parking"],
        chargingSpeeds: ["50kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes"
        }
    },
    // Telangana Stations
    {
        name: "Hyderabad Central Charging",
        location: "Hyderabad",
        latitude: 17.3850,
        longitude: 78.4867,
        availablePorts: 5,
        totalPorts: 8,
        powerOutput: 200,
        pricePerKWh: 0.40,
        rating: 4.7,
        reviews: 150,
        amenities: ["Restroom", "Cafe", "Parking", "WiFi", "Lounge"],
        chargingSpeeds: ["50kW", "100kW", "150kW", "200kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "25-35 minutes",
            "150kW": "15-25 minutes",
            "200kW": "10-20 minutes"
        }
    },
    {
        name: "Warangal EV Station",
        location: "Warangal",
        latitude: 17.9689,
        longitude: 79.5941,
        availablePorts: 3,
        totalPorts: 4,
        powerOutput: 100,
        pricePerKWh: 0.35,
        rating: 4.4,
        reviews: 75,
        amenities: ["Restroom", "Parking", "Cafe"],
        chargingSpeeds: ["50kW", "100kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "25-35 minutes"
        }
    },
    {
        name: "Karimnagar Charging Hub",
        location: "Karimnagar",
        latitude: 18.4386,
        longitude: 79.1288,
        availablePorts: 2,
        totalPorts: 3,
        powerOutput: 50,
        pricePerKWh: 0.30,
        rating: 4.2,
        reviews: 45,
        amenities: ["Restroom", "Parking"],
        chargingSpeeds: ["50kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes"
        }
    },
    {
        name: "Nizamabad EV Station",
        location: "Nizamabad",
        latitude: 18.6725,
        longitude: 78.0941,
        availablePorts: 2,
        totalPorts: 2,
        powerOutput: 50,
        pricePerKWh: 0.28,
        rating: 4.0,
        reviews: 30,
        amenities: ["Restroom", "Parking"],
        chargingSpeeds: ["50kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes"
        }
    },
    // Village Stations
    {
        name: "Punganur Village Charging",
        location: "Punganur, Chittoor",
        latitude: 13.3667,
        longitude: 78.5833,
        availablePorts: 1,
        totalPorts: 1,
        powerOutput: 25,
        pricePerKWh: 0.20,
        rating: 3.8,
        reviews: 15,
        amenities: ["Parking"],
        chargingSpeeds: ["25kW"],
        estimatedChargingTime: {
            "25kW": "90-120 minutes"
        }
    },
    {
        name: "Suryapet Rural Charging",
        location: "Suryapet",
        latitude: 17.1405,
        longitude: 79.6201,
        availablePorts: 1,
        totalPorts: 1,
        powerOutput: 25,
        pricePerKWh: 0.22,
        rating: 3.9,
        reviews: 20,
        amenities: ["Parking"],
        chargingSpeeds: ["25kW"],
        estimatedChargingTime: {
            "25kW": "90-120 minutes"
        }
    },
    {
        name: "Adilabad Village Station",
        location: "Adilabad",
        latitude: 19.6647,
        longitude: 78.5320,
        availablePorts: 1,
        totalPorts: 1,
        powerOutput: 25,
        pricePerKWh: 0.20,
        rating: 3.7,
        reviews: 12,
        amenities: ["Parking"],
        chargingSpeeds: ["25kW"],
        estimatedChargingTime: {
            "25kW": "90-120 minutes"
        }
    }
];

async function addStations() {
    try {
        // Connect to MongoDB
        await connectDB();
        console.log('Connected to MongoDB');

        // Clear existing stations
        await Station.deleteMany({});
        console.log('Cleared existing stations');

        // Add new stations
        await Station.insertMany(stations);
        console.log(`Added ${stations.length} new stations`);

        // Disconnect from MongoDB
        await mongoose.disconnect();
        console.log('Disconnected from MongoDB');
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

addStations(); 