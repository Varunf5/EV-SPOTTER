const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'User'
    },
    station: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Station'
    },
    startTime: {
        type: Date,
        required: true
    },
    endTime: {
        type: Date,
        required: true
    },
    status: {
        type: String,
        required: true,
        enum: ['pending', 'confirmed', 'completed', 'cancelled'],
        default: 'pending'
    },
    chargingSpeed: {
        type: String,
        required: true
    },
    estimatedDuration: {
        type: String,
        required: true
    },
    totalCost: {
        type: Number,
        required: true,
        min: 0
    },
    paymentStatus: {
        type: String,
        required: true,
        enum: ['pending', 'completed', 'failed'],
        default: 'pending'
    }
}, {
    timestamps: true
});

// Add index for efficient querying
bookingSchema.index({ user: 1, startTime: 1 });
bookingSchema.index({ station: 1, startTime: 1 });

module.exports = mongoose.model('Booking', bookingSchema); 