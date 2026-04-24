const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const request = async (path, options = {}) => {
  const token = localStorage.getItem("trackwise_token");
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers
    });
  } catch (error) {
    throw new Error(
      `Cannot reach the TrackWise Pro backend at ${API_BASE_URL}. Start the backend server and refresh this page.`
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Request failed. Please try again.");
  }

  return data;
};

export const api = {
  login: (payload) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  register: (payload) =>
    request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  me: () => request("/api/auth/me"),
  createTrip: (payload) =>
    request("/api/trips", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  getTrips: () => request("/api/trips/my"),
  getTrip: (id) => request(`/api/trips/${id}`)
};
