const mongoose = require("mongoose");

const ballSchema = new mongoose.Schema({
    matchId: {
        type: String,
        required: true
    },
    seq: {
        type: Number,
        required: true,
        unique: true
    },
    innings: Number,
    over: Number,
    ball: Number,
    runs: Number,
    wicket: Boolean,
    commentary: String,
    timestamp: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model("Ball", ballSchema);
