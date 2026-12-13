
const mongoose = require("mongoose");

const readingSchema = new mongoose.Schema(
  {
    householdId: {
      type: String,
      required: true,
      index: true
    },
    householdName: {
      type: String,
      required: true
    },
    generationKwh: {
      type: Number,
      required: true,
      min: 0
    },
    consumptionKwh: {
      type: Number,
      required: true,
      min: 0
    },
    timestamp: {
      type: Date,
      required: true,
      index: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Reading", readingSchema);
