const mongoose = require("mongoose");

const pointSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: false }
);

const checkInSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, trim: true, default: "" },
    clientName: { type: String, trim: true, default: "" }
  },
  { _id: false }
);

const targetLocationSchema = new mongoose.Schema(
  {
    lat: { type: Number },
    lng: { type: Number },
    radius: { type: Number }
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    mode: {
      type: String,
      enum: ["Field Sales Visit", "Vehicle Test Drive", "Delivery Route", "Fitness Walk/Run"],
      default: "Field Sales Visit"
    },
    clientName: {
      type: String,
      trim: true,
      default: ""
    },
    purpose: {
      type: String,
      trim: true,
      default: ""
    },
    vehicleOrCustomerId: {
      type: String,
      trim: true,
      default: ""
    },
    notes: {
      type: String,
      trim: true,
      default: ""
    },
    startTime: {
      type: Date,
      default: Date.now
    },
    endTime: {
      type: Date
    },
    duration: {
      type: Number,
      default: 0
    },
    distance: {
      type: Number,
      default: 0
    },
    averageSpeed: {
      type: Number,
      default: 0
    },
    points: {
      type: [pointSchema],
      default: []
    },
    checkIns: {
      type: [checkInSchema],
      default: []
    },
    targetLocation: {
      type: targetLocationSchema,
      default: null
    },
    smartInsight: {
      type: String,
      trim: true,
      default: ""
    }
  },
  { timestamps: true }
);

tripSchema.index({ user: 1, startTime: -1 });

module.exports = mongoose.model("Trip", tripSchema);
