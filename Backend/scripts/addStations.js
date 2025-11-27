const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Station = require('../models/Station');

const stations = [
    // Delhi
    {
        name: "Delhi EV Hub - Connaught Place",
        location: "Connaught Place, New Delhi",
        latitude: 28.6329,
        longitude: 77.2197,
        availablePorts: 4,
        totalPorts: 6,
        powerOutput: "150kW",
        pricePerKWh: 0.35,
        rating: 4.5,
        reviews: 128,
        amenities: ["Restrooms", "Cafe", "WiFi", "Parking"],
        operatingHours: {
            monday: { open: "06:00", close: "22:00" },
            tuesday: { open: "06:00", close: "22:00" },
            wednesday: { open: "06:00", close: "22:00" },
            thursday: { open: "06:00", close: "22:00" },
            friday: { open: "06:00", close: "22:00" },
            saturday: { open: "06:00", close: "22:00" },
            sunday: { open: "06:00", close: "22:00" }
        },
        chargingSpeeds: ["50kW", "100kW", "150kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "150kW": "15-20 minutes"
        },
        nearbyAmenities: {
            restaurants: ["Cafe Delhi Heights", "United Coffee House", "Rajdhani"],
            shopping: ["Central Park", "Janpath Market", "Palika Bazaar"],
            entertainment: ["Regal Cinema", "National Museum", "Jantar Mantar"]
        }
    },
    // Mumbai
    {
        name: "Mumbai Charging Station - Bandra Kurla Complex",
        location: "Bandra Kurla Complex, Mumbai",
        latitude: 19.0662,
        longitude: 72.8687,
        availablePorts: 3,
        totalPorts: 5,
        powerOutput: "120kW",
        pricePerKWh: 0.40,
        rating: 4.3,
        reviews: 95,
        amenities: ["Restrooms", "Food Court", "WiFi", "Security"],
        operatingHours: {
            monday: { open: "24/7", close: "24/7" },
            tuesday: { open: "24/7", close: "24/7" },
            wednesday: { open: "24/7", close: "24/7" },
            thursday: { open: "24/7", close: "24/7" },
            friday: { open: "24/7", close: "24/7" },
            saturday: { open: "24/7", close: "24/7" },
            sunday: { open: "24/7", close: "24/7" }
        },
        chargingSpeeds: ["50kW", "100kW", "120kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "120kW": "15-25 minutes"
        },
        nearbyAmenities: {
            restaurants: ["Trident", "The Leela", "Food Court"],
            shopping: ["Phoenix MarketCity", "The Capital", "BKC Mall"],
            entertainment: ["IMAX", "Gym", "Spa"]
        }
    },
    // Bangalore
    {
        name: "Bangalore EV Station - MG Road",
        location: "MG Road, Bangalore",
        latitude: 12.9757,
        longitude: 77.6011,
        availablePorts: 5,
        totalPorts: 8,
        powerOutput: "200kW",
        pricePerKWh: 0.38,
        rating: 4.7,
        reviews: 156,
        amenities: ["Restrooms", "Coffee Shop", "WiFi", "Valet Parking"],
        operatingHours: {
            monday: { open: "24/7", close: "24/7" },
            tuesday: { open: "24/7", close: "24/7" },
            wednesday: { open: "24/7", close: "24/7" },
            thursday: { open: "24/7", close: "24/7" },
            friday: { open: "24/7", close: "24/7" },
            saturday: { open: "24/7", close: "24/7" },
            sunday: { open: "24/7", close: "24/7" }
        },
        chargingSpeeds: ["50kW", "100kW", "200kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "200kW": "10-15 minutes"
        },
        nearbyAmenities: {
            restaurants: ["UB City", "The Leela", "Food Street"],
            shopping: ["UB City Mall", "Commercial Street", "Garuda Mall"],
            entertainment: ["VR Bengaluru", "IMAX", "Pubs"]
        }
    },
    // Chennai
    {
        name: "Chennai Charging Hub - Marina Beach",
        location: "Marina Beach Road, Chennai",
        latitude: 13.0674,
        longitude: 80.2837,
        availablePorts: 4,
        totalPorts: 6,
        powerOutput: "150kW",
        pricePerKWh: 0.35,
        rating: 4.4,
        reviews: 112,
        amenities: ["Restrooms", "Beach View", "WiFi", "Parking"],
        operatingHours: {
            monday: { open: "06:00", close: "22:00" },
            tuesday: { open: "06:00", close: "22:00" },
            wednesday: { open: "06:00", close: "22:00" },
            thursday: { open: "06:00", close: "22:00" },
            friday: { open: "06:00", close: "22:00" },
            saturday: { open: "06:00", close: "22:00" },
            sunday: { open: "06:00", close: "22:00" }
        },
        chargingSpeeds: ["50kW", "100kW", "150kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "150kW": "15-20 minutes"
        },
        nearbyAmenities: {
            restaurants: ["Marina Beach Food", "Spencer Plaza", "Express Avenue"],
            shopping: ["Spencer Plaza", "Express Avenue", "Phoenix MarketCity"],
            entertainment: ["Marina Beach", "Aquarium", "Museum"]
        }
    },
    // Hyderabad
    {
        name: "Hyderabad EV Station - Hitech City",
        location: "Hitech City, Hyderabad",
        latitude: 17.4454,
        longitude: 78.3772,
        availablePorts: 6,
        totalPorts: 8,
        powerOutput: "180kW",
        pricePerKWh: 0.37,
        rating: 4.6,
        reviews: 98,
        amenities: ["Restrooms", "Food Court", "WiFi", "Security"],
        operatingHours: {
            monday: { open: "24/7", close: "24/7" },
            tuesday: { open: "24/7", close: "24/7" },
            wednesday: { open: "24/7", close: "24/7" },
            thursday: { open: "24/7", close: "24/7" },
            friday: { open: "24/7", close: "24/7" },
            saturday: { open: "24/7", close: "24/7" },
            sunday: { open: "24/7", close: "24/7" }
        },
        chargingSpeeds: ["50kW", "100kW", "180kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "180kW": "12-18 minutes"
        },
        nearbyAmenities: {
            restaurants: ["Food Court", "Cafe Coffee Day", "Subway"],
            shopping: ["Cyber City Mall", "DLF Cybercity", "Tech Park"],
            entertainment: ["Gaming Zone", "Fitness Center", "Movie Theater"]
        }
    },
    // Kolkata
    {
        name: "Kolkata Charging Station - Park Street",
        location: "Park Street, Kolkata",
        latitude: 22.5519,
        longitude: 88.3519,
        availablePorts: 3,
        totalPorts: 5,
        powerOutput: "120kW",
        pricePerKWh: 0.36,
        rating: 4.2,
        reviews: 87,
        amenities: ["Restrooms", "Cafe", "WiFi", "Parking"],
        operatingHours: {
            monday: { open: "06:00", close: "22:00" },
            tuesday: { open: "06:00", close: "22:00" },
            wednesday: { open: "06:00", close: "22:00" },
            thursday: { open: "06:00", close: "22:00" },
            friday: { open: "06:00", close: "22:00" },
            saturday: { open: "06:00", close: "22:00" },
            sunday: { open: "06:00", close: "22:00" }
        },
        chargingSpeeds: ["50kW", "100kW", "120kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "120kW": "15-25 minutes"
        },
        nearbyAmenities: {
            restaurants: ["Flurys", "Peter Cat", "Mocambo"],
            shopping: ["South City Mall", "Quest Mall", "City Centre"],
            entertainment: ["Nandan", "Academy of Fine Arts", "Victoria Memorial"]
        }
    },
    // Pune
    {
        name: "Pune EV Hub - Koregaon Park",
        location: "Koregaon Park, Pune",
        latitude: 18.5204,
        longitude: 73.8567,
        availablePorts: 4,
        totalPorts: 6,
        powerOutput: "150kW",
        pricePerKWh: 0.34,
        rating: 4.5,
        reviews: 76,
        amenities: ["Restrooms", "Cafe", "WiFi", "Security"],
        operatingHours: {
            monday: { open: "24/7", close: "24/7" },
            tuesday: { open: "24/7", close: "24/7" },
            wednesday: { open: "24/7", close: "24/7" },
            thursday: { open: "24/7", close: "24/7" },
            friday: { open: "24/7", close: "24/7" },
            saturday: { open: "24/7", close: "24/7" },
            sunday: { open: "24/7", close: "24/7" }
        },
        chargingSpeeds: ["50kW", "100kW", "150kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "150kW": "15-20 minutes"
        },
        nearbyAmenities: {
            restaurants: ["German Bakery", "Cafe 1730", "Malaka Spice"],
            shopping: ["Phoenix MarketCity", "Koregaon Park Plaza", "ABC Farms"],
            entertainment: ["Osho Garden", "Pune Golf Club", "Bund Garden"]
        }
    },
    // Ahmedabad
    {
        name: "Ahmedabad Charging Station - SG Road",
        location: "SG Road, Ahmedabad",
        latitude: 23.0225,
        longitude: 72.5714,
        availablePorts: 5,
        totalPorts: 7,
        powerOutput: "160kW",
        pricePerKWh: 0.33,
        rating: 4.4,
        reviews: 92,
        amenities: ["Restrooms", "Food Court", "WiFi", "Parking"],
        operatingHours: {
            monday: { open: "24/7", close: "24/7" },
            tuesday: { open: "24/7", close: "24/7" },
            wednesday: { open: "24/7", close: "24/7" },
            thursday: { open: "24/7", close: "24/7" },
            friday: { open: "24/7", close: "24/7" },
            saturday: { open: "24/7", close: "24/7" },
            sunday: { open: "24/7", close: "24/7" }
        },
        chargingSpeeds: ["50kW", "100kW", "160kW"],
        estimatedChargingTime: {
            "50kW": "45-60 minutes",
            "100kW": "20-30 minutes",
            "160kW": "12-18 minutes"
        },
        nearbyAmenities: {
            restaurants: ["Food Court", "Cafe Coffee Day", "Subway"],
            shopping: ["Alpha One Mall", "Ahmedabad One", "Gulmohar Park"],
            entertainment: ["Science City", "Riverfront", "Kankaria Lake"]
        }
    },
    // Andhra Pradesh
    {
        name: "Vijayawada EV Point",
        location: "Benz Circle, Vijayawada",
        latitude: 16.5115,
        longitude: 80.6160,
        availablePorts: 5,
        totalPorts: 5,
        powerOutput: "150kW",
        pricePerKWh: 0.38,
        rating: 4.6,
        reviews: 80,
        amenities: ["Restrooms", "WiFi", "Parking"],
        operatingHours: {
            monday: { open: "24/7", close: "24/7" },
            tuesday: { open: "24/7", close: "24/7" },
            wednesday: { open: "24/7", close: "24/7" },
            thursday: { open: "24/7", close: "24/7" },
            friday: { open: "24/7", close: "24/7" },
            saturday: { open: "24/7", close: "24/7" },
            sunday: { open: "24/7", close: "24/7" }
        },
        chargingSpeeds: ["100kW", "150kW"],
        estimatedChargingTime: {
            "100kW": "25-35 minutes",
            "150kW": "15-20 minutes"
        },
        nearbyAmenities: {
            restaurants: ["PVR Ripples", "McDonald's"],
            shopping: ["LEPL Centro"],
            entertainment: ["Cinema"]
        }
    },
    {
        name: "Visakhapatnam Power Hub",
        location: "RK Beach Road, Visakhapatnam",
        latitude: 17.7042,
        longitude: 83.3148,
        availablePorts: 3,
        totalPorts: 4,
        powerOutput: "120kW",
        pricePerKWh: 0.42,
        rating: 4.3,
        reviews: 65,
        amenities: ["Restrooms", "Cafe", "Beach View"],
        operatingHours: {
            monday: { open: "06:00", close: "23:00" },
            tuesday: { open: "06:00", close: "23:00" },
            wednesday: { open: "06:00", close: "23:00" },
            thursday: { open: "06:00", close: "23:00" },
            friday: { open: "06:00", close: "23:00" },
            saturday: { open: "06:00", close: "23:00" },
            sunday: { open: "06:00", close: "23:00" }
        },
        chargingSpeeds: ["50kW", "120kW"],
        estimatedChargingTime: {
            "50kW": "50-60 minutes",
            "120kW": "20-30 minutes"
        },
        nearbyAmenities: {
            restaurants: ["Sea Inn", "The Eatery"],
            shopping: ["Jagadamba Centre"],
            entertainment: ["Submarine Museum"]
        }
    }
];

const addStations = async () => {
    try {
        // Connect to MongoDB
        await connectDB();
        console.log('Connected to MongoDB');

        // Clear existing stations
        await Station.deleteMany({});
        console.log('Cleared existing stations');

        // Add new stations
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
addStations(); 