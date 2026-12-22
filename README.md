# Zoom Video Conferencing

A full-stack, real-time video conferencing web application built with **React**, **Node.js/Express**, **Socket.IO**, **WebRTC**, and **MongoDB**.

---

## Features

- **Guest Access & Authentication**: Join meetings instantly as a guest or sign in/register for personal account history.
- **Real-Time Video & Audio**: Multi-party WebRTC peer-to-peer conferencing using public STUN servers.
- **Screen Sharing**: Seamlessly share screen with automatic return to camera stream on stop.
- **In-Call Real-Time Chat**: Live room-based text messaging with unread message badges.
- **Meeting History**: Track recent meetings and dates for authenticated users.

---

## Prerequisites

- **Node.js** (v18 or higher recommended)
- **MongoDB** (Local instance `mongodb://127.0.0.1:27017/zoom` or MongoDB Atlas URI)

---

## Project Structure

```
Zoom/
├── README.md
├── .gitignore
├── backend/
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── app.js               # Express & Socket.IO server bootstrap
│       ├── config/              # Environment config and database connection
│       ├── controllers/         # User auth & meeting history controllers
│       ├── middleware/          # Centralized error handling
│       ├── models/              # Mongoose User and Meeting schemas
│       ├── routes/              # Express API routes
│       └── sockets/             # Socket.IO WebRTC signaling & chat manager
└── frontend/
    ├── package.json
    ├── .env.example
    ├── public/                  # Static assets and index.html
    └── src/
        ├── index.js
        ├── App.js               # Route definitions
        ├── api/                 # Axios client and API services
        ├── components/          # Lobby, ControlBar, ChatPanel, VideoTile
        ├── config/              # Client environment configuration
        ├── contexts/            # Authentication context provider
        ├── hooks/               # useWebRTC, useMediaControls, useChat
        ├── pages/               # Landing, Authentication, Home, History, VideoMeet
        ├── styles/              # CSS modules and styles
        └── utils/               # withAuth route guard
```

---

## Getting Started

### 1. Environment Configuration

#### Backend
Copy the example environment file:
```bash
cp backend/.env.example backend/.env
```
Default configuration (`backend/.env`):
```env
PORT=8000
MONGO_URI=mongodb://127.0.0.1:27017/zoom
CORS_ORIGIN=http://localhost:3000
```
*(If using MongoDB Atlas, replace `MONGO_URI` with your connection string).*

#### Frontend
Copy the example environment file:
```bash
cp frontend/.env.example frontend/.env
```
Default configuration (`frontend/.env`):
```env
REACT_APP_SERVER_URL=http://localhost:8000
REACT_APP_TURN_URL=
REACT_APP_TURN_USERNAME=
REACT_APP_TURN_CREDENTIAL=
```

TURN credentials are bundled into the browser application and are therefore visible to users. Use short-lived, restricted credentials only.

---

### 2. Install Dependencies

In the **backend** directory:
```bash
cd backend
npm install
```

In the **frontend** directory:
```bash
cd frontend
npm install
```

---

### 3. Run Locally

Open two terminal windows:

**Terminal 1 (Backend Server):**
```bash
cd backend
npm run dev
```
*The backend server runs at `http://localhost:8000` (Health check: `http://localhost:8000/health`).*

**Terminal 2 (Frontend Client):**
```bash
cd frontend
npm start
```
*The client app opens in your browser at `http://localhost:3000`.*

### Tests

```bash
cd backend
npm test
```

Tests use a temporary local MongoDB instance through `mongodb-memory-server`; they do not connect to a real database.

---

## Testing with Two Browser Windows

1. Open `http://localhost:3000` in your standard browser.
2. Click **Join as Guest** or log in and create a meeting code from the home dashboard.
3. In the Lobby, allow camera & mic access, enter your name, and click **Connect**.
4. Copy the meeting URL (e.g. `http://localhost:3000/my-room-code`).
5. Open an **Incognito / Private Window** (or a second browser profile).
6. Paste the URL, enter a second participant name in the Lobby, and click **Connect**.
7. Both windows will connect via WebRTC:
   - Verify video feeds appear for both users.
   - Test toggling camera and microphone.
   - Send chat messages and verify real-time delivery and badge count.
   - Test starting and stopping screen share.
   - Click **End Call** to leave and verify media tracks are stopped and peer connections closed.
