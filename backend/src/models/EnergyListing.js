
const mongoose = require("mongoose");

const energyListingSchema = new mongoose.Schema(
  {
    householdId: {
      type: String,
      required: true,
      trim: true,
      index: true
    },

    householdName: {
      type: String,
      required: true,
      trim: true
    },

    type: {
      type: String,
      required: true,
      enum: ["offer", "request"],
      index: true
    },

    energyKwh: {
      type: Number,
      required: true,
      min: 0.01
    },

    pricePerKwh: {
      type: Number,
      required: true,
      min: 0
    },

    status: {
      type: String,
      enum: ["open", "partially-filled", "fulfilled", "cancelled"],
      default: "open",
      index: true
    },

  remainingKwh: {
   type: Number,
   required: true,
   min: 0
}
  },
  {
    timestamps: true,
    versionKey: false
  }
);

energyListingSchema.index({ type: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("EnergyListing", energyListingSchema);
