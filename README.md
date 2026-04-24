# TrackWise Pro

TrackWise Pro is a field activity tracker for sales teams, delivery staff, and automobile test drives.

## Tech Stack

- React + Vite
- Node.js + Express
- MongoDB + Mongoose
- Leaflet + OpenStreetMap
- Browser Geolocation API

## Setup

1. Install dependencies:

   ```bash
   npm run install:all
   ```

2. Create `backend/.env` from `backend/.env.example` and update values if needed.

3. Start the backend:

   ```bash
   cd backend
   npm start
   ```

4. Start the frontend in another terminal:

   ```bash
   cd frontend
   npm run dev
   ```

The backend defaults to `http://localhost:5000` and the frontend defaults to `http://127.0.0.1:5173`.

If login/register shows an API connection message, start the backend first and refresh the frontend.
