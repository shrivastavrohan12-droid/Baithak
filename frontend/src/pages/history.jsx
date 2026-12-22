import React, { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  Typography,
  IconButton,
  Alert,
  CircularProgress,
  Box,
} from "@mui/material";
import HomeIcon from "@mui/icons-material/Home";
import { AuthContext } from "../contexts/AuthContext";
import withAuth from "../utils/withAuth";

function History() {
  const { getHistoryOfUser } = useContext(AuthContext);
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    const fetchHistory = async () => {
      try {
        setLoading(true);
        const data = await getHistoryOfUser();
        if (isMounted) {
          setMeetings(Array.isArray(data) ? data : []);
          setError("");
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err.response?.data?.message || "Unable to load meeting history."
          );
          setMeetings([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchHistory();
    return () => {
      isMounted = false;
    };
  }, [getHistoryOfUser]);

  const formatDate = (dateString) => {
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return "Unknown Date";
      const day = d.getDate().toString().padStart(2, "0");
      const month = (d.getMonth() + 1).toString().padStart(2, "0");
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return "Unknown Date";
    }
  };

  return (
    <main className="historyPage" style={{ padding: "24px", maxWidth: "600px", margin: "0 auto" }}>
      <Box sx={{ display: "flex", alignItems: "center", mb: 3 }}>
        <IconButton onClick={() => navigate("/home")} color="primary" title="Back to Home">
          <HomeIcon />
        </IconButton>
        <Typography variant="h5" sx={{ ml: 1, fontWeight: 600 }}>
          Meeting History
        </Typography>
      </Box>

      {loading && (
        <Box sx={{ display: "flex", justifyContent: "center", my: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {!loading && !error && meetings.length === 0 && (
        <Typography variant="body1" color="text.secondary" sx={{ textAlign: "center", my: 4 }}>
          No meetings yet.
        </Typography>
      )}

      {!loading &&
        meetings.map((item, index) => (
          <Card key={item._id || index} variant="outlined" sx={{ mb: 2, borderRadius: 2 }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Code: {item.meetingCode}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Date: {formatDate(item.date)}
              </Typography>
            </CardContent>
          </Card>
        ))}
    </main>
  );
}

export default withAuth(History);
