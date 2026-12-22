import React from "react";
import { Link, useNavigate } from "react-router-dom";
import "../App.css";

export default function LandingPage() {
  const navigate = useNavigate();

  const handleJoinAsGuest = () => {
    const guestCode = Math.random().toString(36).substring(2, 10);
    navigate(`/${guestCode}`);
  };

  return (
    <div
      className="landingPageContainer"
      style={{ backgroundImage: "url('/background.png')" }}
    >
      <nav>
        <div className="navHeader">
          <h2>Zoom Video Call</h2>
        </div>
        <div className="navlist">
          <p onClick={handleJoinAsGuest} style={{ cursor: "pointer" }}>
            Join as Guest
          </p>
          <p onClick={() => navigate("/auth")} style={{ cursor: "pointer" }}>
            Register
          </p>
          <div role="button" onClick={() => navigate("/auth")} style={{ cursor: "pointer" }}>
            <p>Login</p>
          </div>
        </div>
      </nav>

      <main className="landingMainContainer">
        <div>
          <h1>
            <span style={{ color: "#FF9839" }}>Connect</span> with your loved ones
          </h1>
          <p>Cover the distance with Zoom Video Call</p>
          <div role="button">
            <Link to="/auth">Get Started</Link>
          </div>
        </div>
        <div>
          <img src="/mobile.png" alt="Video meeting on mobile" />
        </div>
      </main>
    </div>
  );
}
