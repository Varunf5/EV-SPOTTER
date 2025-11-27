const mongoose = require('mongoose');

const stationSchema = new mongoose.Schema({
    tomtomId: {
        type: String,
        unique: true,
        sparse: true, // Allows multiple null values
        trim: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    location: {
        type: String,
        required: true,
        trim: true
    },
    latitude: {
        type: Number,
        required: true
    },
    longitude: {
        type: Number,
        required: true
    },
    availablePorts: {
        type: Number,
        required: true,
        min: 0
    },
    totalPorts: {
        type: Number,
        required: true,
        min: 1
    },
    powerOutput: {
        type: String,
        required: true
    },
    pricePerKWh: {
        type: Number,
        required: true,
        min: 0
    },
    rating: {
        type: Number,
        min: 0,
        max: 5,
        default: 0
    },
    reviews: {
        type: Number,
        default: 0
    },
    amenities: [{
        type: String
    }],
    operatingHours: {
        monday: { open: String, close: String },
        tuesday: { open: String, close: String },
        wednesday: { open: String, close: String },
        thursday: { open: String, close: String },
        friday: { open: String, close: String },
        saturday: { open: String, close: String },
        sunday: { open: String, close: String }
    },
    realTimeAvailability: {
        type: Boolean,
        default: true
    },
    chargingSpeeds: [{
        type: String
    }],
    estimatedChargingTime: {
        type: Map,
        of: String
    },
    nearbyAmenities: {
        restaurants: [String],
        shopping: [String],
        entertainment: [String]
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Station', stationSchema); 