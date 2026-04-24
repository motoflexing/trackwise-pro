const express = require("express");
const Trip = require("../models/Trip");
const protect = require("../middleware/auth");

const router = express.Router();

const allowedModes = ["Field Sales Visit", "Vehicle Test Drive", "Delivery Route", "Fitness Walk/Run"];

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const cleanPoint = (point) => ({
  lat: toNumber(point.lat, NaN),
  lng: toNumber(point.lng, NaN),
  timestamp: point.timestamp ? new Date(point.timestamp) : new Date()
});

const cleanCheckIn = (checkIn) => ({
  lat: toNumber(checkIn.lat, NaN),
  lng: toNumber(checkIn.lng, NaN),
  timestamp: checkIn.timestamp ? new Date(checkIn.timestamp) : new Date(),
  note: checkIn.note || "",
  clientName: checkIn.clientName || ""
});

const normalizeTripPayload = (body) => {
  const points = Array.isArray(body.points)
    ? body.points
    : Array.isArray(body.route)
      ? body.route
      : [];

  const targetLocation =
    body.targetLocation &&
    Number.isFinite(Number(body.targetLocation.lat)) &&
    Number.isFinite(Number(body.targetLocation.lng)) &&
    Number.isFinite(Number(body.targetLocation.radius)) &&
    Number(body.targetLocation.radius) > 0
      ? {
          lat: Number(body.targetLocation.lat),
          lng: Number(body.targetLocation.lng),
          radius: Number(body.targetLocation.radius)
        }
      : null;

  return {
    mode: allowedModes.includes(body.mode) ? body.mode : "Field Sales Visit",
    clientName: body.clientName || body.customerName || "",
    purpose: body.purpose || "",
    vehicleOrCustomerId: body.vehicleOrCustomerId || body.customerId || "",
    notes: body.notes || "",
    startTime: body.startTime ? new Date(body.startTime) : new Date(),
    endTime: body.endTime ? new Date(body.endTime) : new Date(),
    duration: toNumber(body.duration),
    distance: toNumber(body.distance),
    averageSpeed: toNumber(body.averageSpeed),
    points: points.map(cleanPoint).filter((point) => Number.isFinite(point.lat) && Number.isFinite(point.lng)),
    checkIns: Array.isArray(body.checkIns)
      ? body.checkIns
          .map(cleanCheckIn)
          .filter((checkIn) => Number.isFinite(checkIn.lat) && Number.isFinite(checkIn.lng))
      : [],
    targetLocation,
    smartInsight: body.smartInsight || ""
  };
};

router.post("/", protect, async (req, res, next) => {
  try {
    const trip = await Trip.create({
      user: req.user._id,
      ...normalizeTripPayload(req.body)
    });

    res.status(201).json(trip);
  } catch (error) {
    next(error);
  }
});

router.get("/my", protect, async (req, res, next) => {
  try {
    const trips = await Trip.find({ user: req.user._id }).sort({ startTime: -1 });
    res.json(trips);
  } catch (error) {
    next(error);
  }
});

router.get("/:id", protect, async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });

    if (!trip) {
      return res.status(404).json({ message: "Trip not found." });
    }

    res.json(trip);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
