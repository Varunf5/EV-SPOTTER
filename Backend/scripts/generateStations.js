const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Station = require('../models/Station');

// Major cities in India with their coordinates
const cities = [
    { name: 'Delhi', lat: 28.6139, lng: 77.2090 },
    { name: 'Mumbai', lat: 19.0760, lng: 72.8777 },
    { name: 'Bangalore', lat: 12.9716, lng: 77.5946 },
    { name: 'Hyderabad', lat: 17.3850, lng: 78.4867 },
    { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
    { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
    { name: 'Pune', lat: 18.5204, lng: 73.8567 },
    { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
    { name: 'Lucknow', lat: 26.8467, lng: 80.9462 },
    { name: 'Kanpur', lat: 26.4499, lng: 80.3319 },
    { name: 'Nagpur', lat: 21.1458, lng: 79.0882 },
    { name: 'Indore', lat: 22.7196, lng: 75.8577 },
    { name: 'Thane', lat: 19.2183, lng: 72.9781 },
    { name: 'Bhopal', lat: 23.2599, lng: 77.4126 }
];

// Common amenities
const amenities = [
    ['Restrooms', 'WiFi', 'Parking'],
    ['Restrooms', 'Cafe', 'WiFi', 'Parking'],
    ['Restrooms', 'Food Court', 'WiFi', 'Security'],
    ['Restrooms', 'Coffee Shop', 'WiFi', 'Valet Parking'],
    ['Restrooms', 'Beach View', 'WiFi', 'Parking'],
    ['Restrooms', 'Cafe', 'WiFi', 'Security']
];

// Common charging speeds
const chargingSpeeds = [
    ['50kW', '100kW', '150kW'],
    ['50kW', '100kW', '120kW'],
    ['50kW', '100kW', '200kW'],
    ['50kW', '100kW', '180kW'],
    ['50kW', '100kW', '160kW']
];

// Generate random number between min and max
const random = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

// Generate random decimal between min and max
const randomDecimal = (min, max) => Math.random() * (max - min) + min;

// Generate random location near a city
const generateLocation = (city) => {
    const latVariation = randomDecimal(-0.1, 0.1);
    const lngVariation = randomDecimal(-0.1, 0.1);
    return {
        latitude: city.lat + latVariation,
        longitude: city.lng + lngVariation
    };
};

// Generate random operating hours
const generateOperatingHours = () => {
    const hours = {
        monday: { open: "06:00", close: "22:00" },
        tuesday: { open: "06:00", close: "22:00" },
        wednesday: { open: "06:00", close: "22:00" },
        thursday: { open: "06:00", close: "22:00" },
        friday: { open: "06:00", close: "22:00" },
        saturday: { open: "06:00", close: "22:00" },
        sunday: { open: "06:00", close: "22:00" }
    };

    // Randomly make some stations 24/7
    if (Math.random() < 0.3) {
        Object.keys(hours).forEach(day => {
            hours[day] = { open: "24/7", close: "24/7" };
        });
    }

    return hours;
};

// Generate random charging times
const generateChargingTimes = (speeds) => {
    const times = {};
    speeds.forEach(speed => {
        const power = parseInt(speed);
        if (power <= 50) {
            times[speed] = "45-60 minutes";
        } else if (power <= 100) {
            times[speed] = "20-30 minutes";
        } else if (power <= 150) {
            times[speed] = "15-20 minutes";
        } else {
            times[speed] = "10-15 minutes";
        }
    });
    return times;
};

// Generate random nearby amenities
const generateNearbyAmenities = (city) => {
    return {
        restaurants: [`${city} Food Court`, "Cafe Coffee Day", "Subway"],
        shopping: [`${city} Mall`, "Local Market", "Shopping Complex"],
        entertainment: ["Movie Theater", "Park", "Gaming Zone"]
    };
};

// Generate a single station
const generateStation = (city) => {
    const location = generateLocation(city);
    const speeds = chargingSpeeds[random(0, chargingSpeeds.length - 1)];
    const maxPower = Math.max(...speeds.map(s => parseInt(s)));
    
    return {
        name: `${city.name} EV Station - ${random(1, 100)}`,
        location: `${city.name} Area ${random(1, 100)}`,
        latitude: location.latitude,
        longitude: location.longitude,
        availablePorts: random(1, 4),
        totalPorts: random(4, 8),
        powerOutput: `${maxPower}kW`,
        pricePerKWh: randomDecimal(0.30, 0.45).toFixed(2),
        rating: randomDecimal(3.5, 5.0).toFixed(1),
        reviews: random(20, 200),
        amenities: amenities[random(0, amenities.length - 1)],
        operatingHours: generateOperatingHours(),
        chargingSpeeds: speeds,
        estimatedChargingTime: generateChargingTimes(speeds),
        nearbyAmenities: generateNearbyAmenities(city.name)
    };
};

// Generate 1000 stations
const generateStations = async () => {
    try {
        // Connect to MongoDB
        await connectDB();
        console.log('Connected to MongoDB');

        // Generate stations
        const stations = [];
        for (let i = 0; i < 1000; i++) {
            const city = cities[random(0, cities.length - 1)];
            stations.push(generateStation(city));
        }

        // Add stations to database
        const result = await Station.insertMany(stations);
        console.log(`Added ${result.length} stations successfully`);

        // Disconnect from MongoDB
        await mongoose.disconnect();
        console.log('Disconnected from MongoDB');
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
};

// Run the script
generateStations(); 