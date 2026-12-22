import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, IconButton, TextField } from "@mui/material";
import RestoreIcon from "@mui/icons-material/Restore";
import withAuth from "../utils/withAuth";
import { AuthContext } from "../contexts/AuthContext";
import "../App.css";

function HomeComponent() {
  const navigate = useNavigate();
  const [meetingCode, setMeetingCode] = useState("");
  const [error, setError] = useState("");
  const { addToUserHistory, logout } = useContext(AuthContext);

  const handleJoinVideoCall = async () => {
    const code = meetingCode.trim();
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(code) || ["home", "auth", "history"].includes(code.toLowerCase())) return;
    if (!code) {
      setError("Please enter a meeting code to join.");
      return;
    }

    try {
      await addToUserHistory(code);
      navigate(`/${encodeURIComponent(code)}`);
    } catch (err) {
      // Even if saving history fails, proceed to call or notify user
      setError(err.response?.data?.message || "Unable to save meeting history.");
      navigate(`/${encodeURIComponent(code)}`);
    }
  };

  return (
    <>
      <nav className="navBar">
        <div className="homeNavActions">
          <h2>Zoom Video Call</h2>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <IconButton
            onClick={() => navigate("/history")}
            title="Meeting History"
            color="primary"
          >
            <RestoreIcon />
          </IconButton>
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/history")}>
            History
          </span>

          <Button variant="outlined" color="error" size="small" onClick={logout} sx={{ ml: 2 }}>
            Logout
          </Button>
        </div>
      </nav>

      <main className="meetContainer">
        <div className="leftPanel">
          <div>
            <h2>Providing Quality Video Call Just Like Quality Education</h2>

            <div className="meetingJoinForm">
              <TextField
                value={meetingCode}
                onChange={(e) => {
                  setMeetingCode(e.target.value);
                  setError("");
                }}
                label="Meeting Code"
                variant="outlined"
                placeholder="Enter meeting code"
                size="small"
                onKeyDown={(e) => e.key === "Enter" && handleJoinVideoCall()}
              />
              <Button onClick={handleJoinVideoCall} variant="contained" color="primary">
                Join
              </Button>
            </div>

            {error && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {error}
              </Alert>
            )}
          </div>
        </div>

        <div className="rightPanel">
          <img src="/logo3.png" alt="Video meeting illustration" />
        </div>
      </main>
    </>
  );
}

export default withAuth(HomeComponent);
