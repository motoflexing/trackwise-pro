import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  Circle,
  useMap
} from "react-leaflet";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  CarFront,
  CheckCircle2,
  ClipboardList,
  Footprints,
  Gauge,
  Info,
  ListChecks,
  LogOut,
  MapPin,
  Navigation,
  PackageCheck,
  Play,
  Plus,
  Route,
  Square,
  Timer,
  Users
} from "lucide-react";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { api } from "./api";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow
});

const modes = [
  {
    label: "Field Sales Visit",
    description: "Client visit reporting with route proof and check-ins.",
    icon: Users
  },
  {
    label: "Vehicle Test Drive",
    description: "Record test-drive path, timing, and customer context.",
    icon: CarFront
  },
  {
    label: "Delivery Route",
    description: "Track dispatch movement and delivery route coverage.",
    icon: PackageCheck
  },
  {
    label: "Fitness Walk/Run",
    description: "Keep the original personal GPS tracking use case.",
    icon: Footprints
  }
];

const defaultCenter = [20.5937, 78.9629];

const emptySessionForm = {
  clientName: "",
  purpose: "",
  vehicleOrCustomerId: "",
  notes: "",
  targetLat: "",
  targetLng: "",
  targetRadius: ""
};

const formatDuration = (seconds = 0) => {
  const safeSeconds = Math.max(0, Math.round(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${secs}s`;
  }

  if (minutes > 0) {
    return `${minutes}m ${secs}s`;
  }

  return `${secs}s`;
};

const formatDateTime = (date) => {
  if (!date) {
    return "Not recorded";
  }

  return new Date(date).toLocaleString();
};

const toRad = (value) => (value * Math.PI) / 180;

const getDistanceMeters = (pointA, pointB) => {
  if (!pointA || !pointB) {
    return 0;
  }

  const earthRadius = 6371000;
  const dLat = toRad(pointB.lat - pointA.lat);
  const dLng = toRad(pointB.lng - pointA.lng);
  const lat1 = toRad(pointA.lat);
  const lat2 = toRad(pointB.lat);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadius * c;
};

const getRouteDistanceKm = (points) => {
  if (points.length < 2) {
    return 0;
  }

  const meters = points.reduce((total, point, index) => {
    if (index === 0) {
      return total;
    }

    return total + getDistanceMeters(points[index - 1], point);
  }, 0);

  return meters / 1000;
};

const getAverageSpeedKmh = (distanceKm, durationSeconds) => {
  if (!durationSeconds) {
    return 0;
  }

  return distanceKm / (durationSeconds / 3600);
};

const buildInsight = (mode, checkInsCount) => {
  if (checkInsCount > 0) {
    return `You completed ${checkInsCount} client check-in${checkInsCount === 1 ? "" : "s"} during this session.`;
  }

  if (mode === "Vehicle Test Drive") {
    return "This can be used as a test-drive tracking record.";
  }

  if (mode === "Delivery Route") {
    return "This route is suitable for delivery activity reporting.";
  }

  if (mode === "Fitness Walk/Run") {
    return "This session keeps a clean GPS record for personal movement tracking.";
  }

  return "This route is suitable for field sales reporting.";
};

const getTargetLocation = (form) => {
  const lat = Number(form.targetLat);
  const lng = Number(form.targetLng);
  const radius = Number(form.targetRadius);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radius) || radius <= 0) {
    return null;
  }

  return { lat, lng, radius };
};

function MapAutoFit({ points, currentPosition, selectedTrip }) {
  const map = useMap();

  useEffect(() => {
    const routePoints = selectedTrip ? selectedTrip.points || [] : points;
    const positions = routePoints.map((point) => [point.lat, point.lng]);

    if (selectedTrip?.checkIns?.length) {
      selectedTrip.checkIns.forEach((checkIn) => positions.push([checkIn.lat, checkIn.lng]));
    }

    if (positions.length > 1) {
      map.fitBounds(positions, { padding: [32, 32] });
      return;
    }

    if (positions.length === 1) {
      map.setView(positions[0], 16);
      return;
    }

    if (currentPosition) {
      map.setView([currentPosition.lat, currentPosition.lng], 16);
    }
  }, [currentPosition, map, points, selectedTrip]);

  return null;
}

function App() {
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: ""
  });
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [user, setUser] = useState(null);
  const [tokenReady, setTokenReady] = useState(false);

  const [activeTab, setActiveTab] = useState("tracking");
  const [selectedMode, setSelectedMode] = useState("Field Sales Visit");
  const [sessionForm, setSessionForm] = useState(emptySessionForm);
  const [checkInNote, setCheckInNote] = useState("");
  const [checkIns, setCheckIns] = useState([]);
  const [points, setPoints] = useState([]);
  const [currentPosition, setCurrentPosition] = useState(null);
  const [isTracking, setIsTracking] = useState(false);
  const [startTime, setStartTime] = useState(null);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [geoError, setGeoError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [sessionSummary, setSessionSummary] = useState(null);
  const [trips, setTrips] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [selectedTrip, setSelectedTrip] = useState(null);

  const watchIdRef = useRef(null);
  const timerRef = useRef(null);

  const targetLocation = useMemo(() => getTargetLocation(sessionForm), [sessionForm]);
  const distanceKm = useMemo(() => getRouteDistanceKm(points), [points]);
  const averageSpeed = useMemo(
    () => getAverageSpeedKmh(distanceKm, durationSeconds),
    [distanceKm, durationSeconds]
  );

  const visiblePoints = selectedTrip ? selectedTrip.points || [] : points;
  const visibleCheckIns = selectedTrip ? selectedTrip.checkIns || [] : checkIns;
  const visibleTargetLocation = selectedTrip ? selectedTrip.targetLocation : targetLocation;
  const visibleDistance = selectedTrip ? Number(selectedTrip.distance || 0) : distanceKm;
  const visibleDuration = selectedTrip ? Number(selectedTrip.duration || 0) : durationSeconds;
  const visibleAverageSpeed = selectedTrip ? Number(selectedTrip.averageSpeed || 0) : averageSpeed;
  const visiblePosition =
    selectedTrip && visiblePoints.length
      ? visiblePoints[visiblePoints.length - 1]
      : currentPosition;

  const geofenceStatus = useMemo(() => {
    if (!visibleTargetLocation || !visiblePosition) {
      return null;
    }

    const metersFromTarget = getDistanceMeters(visiblePosition, visibleTargetLocation);

    return {
      inside: metersFromTarget <= visibleTargetLocation.radius,
      metersFromTarget
    };
  }, [visiblePosition, visibleTargetLocation]);

  const routePositions = visiblePoints.map((point) => [point.lat, point.lng]);
  const mapCenter = visiblePoints[0]
    ? [visiblePoints[0].lat, visiblePoints[0].lng]
    : visiblePosition
      ? [visiblePosition.lat, visiblePosition.lng]
      : defaultCenter;

  useEffect(() => {
    const storedToken = localStorage.getItem("trackwise_token");
    const storedUser = localStorage.getItem("trackwise_user");

    if (storedToken && storedUser) {
      setUser(JSON.parse(storedUser));
    }

    setTokenReady(true);
  }, []);

  useEffect(() => {
    if (tokenReady && user) {
      loadTrips();
    }
  }, [tokenReady, user]);

  useEffect(() => {
    if (!isTracking || !startTime) {
      return undefined;
    }

    timerRef.current = window.setInterval(() => {
      setDurationSeconds(Math.floor((Date.now() - new Date(startTime).getTime()) / 1000));
    }, 1000);

    return () => window.clearInterval(timerRef.current);
  }, [isTracking, startTime]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const loadTrips = async () => {
    try {
      setHistoryError("");
      const data = await api.getTrips();
      setTrips(data);
    } catch (error) {
      setHistoryError(error.message || "Could not load trip history.");
    }
  };

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      const payload =
        authMode === "register"
          ? authForm
          : {
              email: authForm.email,
              password: authForm.password
            };
      const data = authMode === "register" ? await api.register(payload) : await api.login(payload);

      localStorage.setItem("trackwise_token", data.token);
      localStorage.setItem("trackwise_user", JSON.stringify(data.user));
      setUser(data.user);
      setAuthForm({ name: "", email: "", password: "" });
    } catch (error) {
      setAuthError(error.message || "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    localStorage.removeItem("trackwise_token");
    localStorage.removeItem("trackwise_user");
    setUser(null);
    setIsTracking(false);
    setPoints([]);
    setCheckIns([]);
    setCurrentPosition(null);
    setSelectedTrip(null);
  };

  const handlePosition = (position) => {
    const nextPoint = {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      timestamp: new Date(position.timestamp || Date.now()).toISOString()
    };

    setCurrentPosition(nextPoint);
    setGeoError("");
    setPoints((existingPoints) => {
      const lastPoint = existingPoints[existingPoints.length - 1];

      if (lastPoint && getDistanceMeters(lastPoint, nextPoint) < 2) {
        return existingPoints;
      }

      return [...existingPoints, nextPoint];
    });
  };

  const handleGeolocationError = (error) => {
    let message = "GPS is not available right now. Please check location services and try again.";

    if (error.code === error.PERMISSION_DENIED) {
      message = "Location permission was denied. Enable location access to start tracking.";
    }

    if (error.code === error.POSITION_UNAVAILABLE) {
      message = "GPS signal is unavailable. Move to an open area or check device location settings.";
    }

    if (error.code === error.TIMEOUT) {
      message = "GPS request timed out. Please try again.";
    }

    setGeoError(message);
    setIsTracking(false);
  };

  const startTracking = () => {
    setSaveError("");
    setSessionSummary(null);
    setSelectedTrip(null);

    if (!sessionForm.clientName.trim() || !sessionForm.purpose.trim()) {
      setGeoError("Client/customer name and purpose are required before starting tracking.");
      return;
    }

    if (!navigator.geolocation) {
      setGeoError("GPS is not available in this browser. Please use a device with location support.");
      return;
    }

    setGeoError("");
    setPoints([]);
    setCheckIns([]);
    setDurationSeconds(0);
    const startedAt = new Date().toISOString();
    setStartTime(startedAt);
    setIsTracking(true);

    watchIdRef.current = navigator.geolocation.watchPosition(handlePosition, handleGeolocationError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000
    });
  };

  const addCheckIn = () => {
    setGeoError("");

    if (!isTracking) {
      setGeoError("Start tracking before adding a check-in.");
      return;
    }

    if (!currentPosition) {
      setGeoError("Waiting for current GPS location. Try check-in again in a moment.");
      return;
    }

    setCheckIns((existingCheckIns) => [
      ...existingCheckIns,
      {
        lat: currentPosition.lat,
        lng: currentPosition.lng,
        timestamp: new Date().toISOString(),
        note: checkInNote.trim() || "On-site check-in",
        clientName: sessionForm.clientName
      }
    ]);
    setCheckInNote("");
  };

  const stopTracking = async () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    window.clearInterval(timerRef.current);
    setIsTracking(false);

    const endedAt = new Date().toISOString();
    const finalDuration = startTime
      ? Math.max(0, Math.floor((new Date(endedAt).getTime() - new Date(startTime).getTime()) / 1000))
      : durationSeconds;
    const finalDistance = getRouteDistanceKm(points);
    const finalAverageSpeed = getAverageSpeedKmh(finalDistance, finalDuration);
    const smartInsight = buildInsight(selectedMode, checkIns.length);

    const tripPayload = {
      mode: selectedMode,
      clientName: sessionForm.clientName,
      purpose: sessionForm.purpose,
      vehicleOrCustomerId: sessionForm.vehicleOrCustomerId,
      notes: sessionForm.notes,
      startTime,
      endTime: endedAt,
      duration: finalDuration,
      distance: Number(finalDistance.toFixed(3)),
      averageSpeed: Number(finalAverageSpeed.toFixed(2)),
      points,
      checkIns,
      targetLocation,
      smartInsight
    };

    setSessionSummary(tripPayload);

    try {
      setSaveError("");
      const savedTrip = await api.createTrip(tripPayload);
      setSessionSummary(savedTrip);
      setTrips((existingTrips) => [savedTrip, ...existingTrips]);
    } catch (error) {
      setSaveError(error.message || "Backend save failed. Your local session summary is still visible.");
    }
  };

  const openTripDetails = async (trip) => {
    try {
      setHistoryError("");
      const fullTrip = await api.getTrip(trip._id);
      setSelectedTrip(fullTrip);
      setActiveTab("tracking");
    } catch (error) {
      setHistoryError(error.message || "Could not load trip details.");
    }
  };

  if (!tokenReady) {
    return (
      <div className="app-loading">
        <Activity size={24} />
        <span>Loading TrackWise Pro...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <main className="auth-page">
        <section className="auth-hero">
          <div className="brand-lockup">
            <div className="brand-icon">
              <Navigation size={26} />
            </div>
            <div>
              <p>TrackWise Pro</p>
              <span>Field activity and test-drive tracking</span>
            </div>
          </div>
          <h1>Professional GPS sessions for real field work.</h1>
          <p>
            Track sales visits, delivery routes, automobile test drives, and personal movement
            with live route capture, check-ins, session summaries, and clean trip history.
          </p>
          <div className="auth-feature-grid">
            <div>
              <MapPin size={20} />
              <span>Leaflet + OpenStreetMap</span>
            </div>
            <div>
              <ListChecks size={20} />
              <span>Client check-ins</span>
            </div>
            <div>
              <Gauge size={20} />
              <span>Speed and distance metrics</span>
            </div>
          </div>
        </section>

        <section className="auth-card">
          <div className="auth-tabs">
            <button
              type="button"
              className={authMode === "login" ? "active" : ""}
              onClick={() => setAuthMode("login")}
            >
              Login
            </button>
            <button
              type="button"
              className={authMode === "register" ? "active" : ""}
              onClick={() => setAuthMode("register")}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleAuthSubmit}>
            {authMode === "register" && (
              <label>
                Name
                <input
                  value={authForm.name}
                  onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })}
                  placeholder="Ankit Sharma"
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                value={authForm.email}
                onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })}
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={authForm.password}
                onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })}
                placeholder="Minimum 6 characters"
              />
            </label>
            {authError && <div className="alert error">{authError}</div>}
            <button className="primary-button full-width" type="submit" disabled={authLoading}>
              {authLoading ? "Please wait..." : authMode === "login" ? "Login" : "Create account"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <nav className="navbar">
        <div className="brand-lockup compact">
          <div className="brand-icon">
            <Navigation size={24} />
          </div>
          <div>
            <p>TrackWise Pro</p>
            <span>Field activity tracker</span>
          </div>
        </div>
        <div className="nav-actions">
          <button
            className={activeTab === "tracking" ? "nav-tab active" : "nav-tab"}
            onClick={() => setActiveTab("tracking")}
            type="button"
          >
            <MapPin size={18} />
            Tracking
          </button>
          <button
            className={activeTab === "history" ? "nav-tab active" : "nav-tab"}
            onClick={() => setActiveTab("history")}
            type="button"
          >
            <ClipboardList size={18} />
            History
          </button>
          <button
            className={activeTab === "about" ? "nav-tab active" : "nav-tab"}
            onClick={() => setActiveTab("about")}
            type="button"
          >
            <Info size={18} />
            About
          </button>
          <button className="ghost-button" onClick={handleLogout} type="button">
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </nav>

      <main className="dashboard">
        <section className="page-heading">
          <div>
            <p>Welcome, {user.name}</p>
            <h1>Field activity control center</h1>
          </div>
          <div className={isTracking ? "status-pill live" : "status-pill"}>
            <span />
            {isTracking ? "Live tracking" : "Ready"}
          </div>
        </section>

        {activeTab === "tracking" && (
          <section className="tracking-grid">
            <div className="left-panel">
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <p>Mode Selection</p>
                    <h2>Choose tracking mode</h2>
                  </div>
                </div>
                <div className="mode-grid">
                  {modes.map((mode) => {
                    const Icon = mode.icon;
                    const isActive = selectedMode === mode.label;

                    return (
                      <button
                        key={mode.label}
                        type="button"
                        className={isActive ? "mode-card active" : "mode-card"}
                        onClick={() => setSelectedMode(mode.label)}
                        disabled={isTracking}
                      >
                        <Icon size={24} />
                        <strong>{mode.label}</strong>
                        <span>{mode.description}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <div>
                    <p>Start Session Form</p>
                    <h2>Session details</h2>
                  </div>
                </div>
                <div className="form-grid">
                  <label>
                    Client/customer name
                    <input
                      value={sessionForm.clientName}
                      onChange={(event) =>
                        setSessionForm({ ...sessionForm, clientName: event.target.value })
                      }
                      disabled={isTracking}
                      placeholder="Client or customer name"
                    />
                  </label>
                  <label>
                    Purpose of visit
                    <input
                      value={sessionForm.purpose}
                      onChange={(event) =>
                        setSessionForm({ ...sessionForm, purpose: event.target.value })
                      }
                      disabled={isTracking}
                      placeholder="Demo, delivery, test drive"
                    />
                  </label>
                  <label>
                    Vehicle/customer ID optional
                    <input
                      value={sessionForm.vehicleOrCustomerId}
                      onChange={(event) =>
                        setSessionForm({ ...sessionForm, vehicleOrCustomerId: event.target.value })
                      }
                      disabled={isTracking}
                      placeholder="CAR-204, CUST-108"
                    />
                  </label>
                  <label>
                    Notes optional
                    <input
                      value={sessionForm.notes}
                      onChange={(event) =>
                        setSessionForm({ ...sessionForm, notes: event.target.value })
                      }
                      disabled={isTracking}
                      placeholder="Any session context"
                    />
                  </label>
                </div>

                <div className="geo-fields">
                  <div>
                    <p>Optional Geofence</p>
                    <span>Target latitude, longitude, and radius in meters</span>
                  </div>
                  <div className="form-grid three">
                    <label>
                      Target latitude
                      <input
                        value={sessionForm.targetLat}
                        onChange={(event) =>
                          setSessionForm({ ...sessionForm, targetLat: event.target.value })
                        }
                        disabled={isTracking}
                        placeholder="12.9716"
                      />
                    </label>
                    <label>
                      Target longitude
                      <input
                        value={sessionForm.targetLng}
                        onChange={(event) =>
                          setSessionForm({ ...sessionForm, targetLng: event.target.value })
                        }
                        disabled={isTracking}
                        placeholder="77.5946"
                      />
                    </label>
                    <label>
                      Radius in meters
                      <input
                        value={sessionForm.targetRadius}
                        onChange={(event) =>
                          setSessionForm({ ...sessionForm, targetRadius: event.target.value })
                        }
                        disabled={isTracking}
                        placeholder="200"
                      />
                    </label>
                  </div>
                </div>

                <div className="button-row">
                  {!isTracking ? (
                    <button className="primary-button" onClick={startTracking} type="button">
                      <Play size={18} />
                      Start Tracking
                    </button>
                  ) : (
                    <button className="danger-button" onClick={stopTracking} type="button">
                      <Square size={18} />
                      Stop Tracking
                    </button>
                  )}
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <div>
                    <p>Client Check-in</p>
                    <h2>On-site proof point</h2>
                  </div>
                  <BadgeCheck size={22} />
                </div>
                <label>
                  Check-in note
                  <input
                    value={checkInNote}
                    onChange={(event) => setCheckInNote(event.target.value)}
                    placeholder="Met decision maker, demo completed"
                    disabled={!isTracking}
                  />
                </label>
                <button className="secondary-button full-width" onClick={addCheckIn} type="button">
                  <Plus size={18} />
                  Add Check-in
                </button>
              </section>
            </div>

            <div className="main-panel">
              {(geoError || saveError) && (
                <div className="alert error">
                  <AlertTriangle size={18} />
                  <span>{geoError || saveError}</span>
                </div>
              )}

              {selectedTrip && (
                <div className="alert neutral">
                  <Info size={18} />
                  <span>Viewing saved session for {selectedTrip.clientName || "client"}.</span>
                  <button type="button" onClick={() => setSelectedTrip(null)}>
                    Back to live
                  </button>
                </div>
              )}

              <section className="stats-grid">
                <StatCard
                  icon={MapPin}
                  label="Current location"
                  value={
                    visiblePosition
                      ? `${visiblePosition.lat.toFixed(5)}, ${visiblePosition.lng.toFixed(5)}`
                      : "Waiting for GPS"
                  }
                />
                <StatCard icon={Route} label="Distance covered" value={`${visibleDistance.toFixed(2)} km`} />
                <StatCard icon={Timer} label="Duration" value={formatDuration(visibleDuration)} />
                <StatCard icon={Activity} label="Tracking mode" value={selectedTrip?.mode || selectedMode} />
                <StatCard icon={ListChecks} label="Route points" value={String(visiblePoints.length)} />
                <StatCard icon={Gauge} label="Average speed" value={`${visibleAverageSpeed.toFixed(2)} km/h`} />
              </section>

              {visibleTargetLocation && (
                <section className={geofenceStatus?.inside ? "geofence inside" : "geofence outside"}>
                  <div>
                    <strong>{geofenceStatus?.inside ? "Inside target area" : "Outside target area"}</strong>
                    <span>
                      {geofenceStatus
                        ? `${Math.round(geofenceStatus.metersFromTarget)}m from target, radius ${visibleTargetLocation.radius}m`
                        : "Waiting for GPS to calculate geofence status"}
                    </span>
                  </div>
                  {geofenceStatus?.inside ? <CheckCircle2 size={22} /> : <AlertTriangle size={22} />}
                </section>
              )}

              <section className="map-panel">
                <MapContainer center={mapCenter} zoom={5} scrollWheelZoom className="map">
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <MapAutoFit
                    points={points}
                    currentPosition={currentPosition}
                    selectedTrip={selectedTrip}
                  />
                  {routePositions.length > 1 && <Polyline positions={routePositions} color="#2563eb" />}
                  {visiblePosition && (
                    <Marker position={[visiblePosition.lat, visiblePosition.lng]}>
                      <Popup>{selectedTrip ? "Saved session location" : "Current location"}</Popup>
                    </Marker>
                  )}
                  {visibleCheckIns.map((checkIn, index) => (
                    <Marker key={`${checkIn.timestamp}-${index}`} position={[checkIn.lat, checkIn.lng]}>
                      <Popup>
                        <strong>{checkIn.clientName || "Check-in"}</strong>
                        <br />
                        {checkIn.note}
                        <br />
                        {formatDateTime(checkIn.timestamp)}
                      </Popup>
                    </Marker>
                  ))}
                  {visibleTargetLocation && (
                    <Circle
                      center={[visibleTargetLocation.lat, visibleTargetLocation.lng]}
                      radius={visibleTargetLocation.radius}
                      pathOptions={{ color: "#16a34a", fillColor: "#86efac", fillOpacity: 0.16 }}
                    />
                  )}
                </MapContainer>
              </section>

              {(selectedTrip || sessionSummary) && <SessionSummary summary={selectedTrip || sessionSummary} />}
            </div>
          </section>
        )}

        {activeTab === "history" && (
          <section className="panel history-panel">
            <div className="panel-header">
              <div>
                <p>Trip History Upgrade</p>
                <h2>Previous sessions</h2>
              </div>
              <button className="secondary-button" onClick={loadTrips} type="button">
                Refresh
              </button>
            </div>
            {historyError && <div className="alert error">{historyError}</div>}
            {trips.length === 0 ? (
              <div className="empty-state">
                <Route size={36} />
                <h3>No sessions saved yet</h3>
                <p>Start tracking to create the first TrackWise Pro activity record.</p>
              </div>
            ) : (
              <div className="trip-list">
                {trips.map((trip) => (
                  <article className="trip-card" key={trip._id}>
                    <div>
                      <span className="trip-mode">{trip.mode}</span>
                      <h3>{trip.clientName || "Unnamed client"}</h3>
                      <p>{formatDateTime(trip.startTime)}</p>
                    </div>
                    <div className="trip-metrics">
                      <span>{Number(trip.distance || 0).toFixed(2)} km</span>
                      <span>{formatDuration(trip.duration)}</span>
                      <span>{trip.checkIns?.length || 0} check-ins</span>
                    </div>
                    <button className="secondary-button" onClick={() => openTripDetails(trip)} type="button">
                      View details
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "about" && (
          <section className="about-section">
            <div className="about-copy">
              <p>About This Project</p>
              <h2>Built for real field activity reporting</h2>
              <p>
                TrackWise Pro is built using React, Node, Express, MongoDB, Leaflet,
                OpenStreetMap, and the browser Geolocation API. It is useful for sales teams,
                delivery tracking, automobile test-drive tracking, and personal GPS route records.
              </p>
            </div>
            <div className="about-grid">
              <div>
                <Users size={24} />
                <strong>Sales teams</strong>
                <span>Client visits, check-ins, session purpose, and professional reporting.</span>
              </div>
              <div>
                <PackageCheck size={24} />
                <strong>Delivery staff</strong>
                <span>Route proof, duration, distance, and saved delivery activity records.</span>
              </div>
              <div>
                <CarFront size={24} />
                <strong>Test drives</strong>
                <span>Customer context, vehicle IDs, route history, and smart summaries.</span>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">
        <Icon size={20} />
      </div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function SessionSummary({ summary }) {
  return (
    <section className="summary-panel">
      <div className="panel-header">
        <div>
          <p>Session Summary</p>
          <h2>{summary.clientName || "Completed session"}</h2>
        </div>
        <CheckCircle2 size={24} />
      </div>
      <div className="summary-grid">
        <SummaryItem label="Mode" value={summary.mode} />
        <SummaryItem label="Purpose" value={summary.purpose || "Not provided"} />
        <SummaryItem label="Total distance" value={`${Number(summary.distance || 0).toFixed(2)} km`} />
        <SummaryItem label="Duration" value={formatDuration(summary.duration)} />
        <SummaryItem label="Average speed" value={`${Number(summary.averageSpeed || 0).toFixed(2)} km/h`} />
        <SummaryItem label="Check-ins" value={String(summary.checkIns?.length || 0)} />
        <SummaryItem label="Start time" value={formatDateTime(summary.startTime)} />
        <SummaryItem label="End time" value={formatDateTime(summary.endTime)} />
      </div>
      <div className="insight-box">
        <Info size={18} />
        <span>{summary.smartInsight}</span>
      </div>
    </section>
  );
}

function SummaryItem({ label, value }) {
  return (
    <div className="summary-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default App;
