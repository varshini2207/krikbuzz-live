const mongoose = require("mongoose");

const predictionSchema = new mongoose.Schema({
    matchId: {
        type: String,
        required: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    innings: {
        type: Number,
        default: 1
    },
    over: {
        type: Number,
        required: true
    },
    bucket: {
        type: String,
        enum: ["0-5", "6-10", "11+"],
        required: true
    },
    actualBucket: {
        type: String,
        default: null
    },
    points: {
        type: Number,
        default: 0
    }
});

predictionSchema.index(
    { matchId: 1, userId: 1, innings: 1, over: 1 },
    { unique: true }
);

module.exports = mongoose.model("Prediction", predictionSchema);
