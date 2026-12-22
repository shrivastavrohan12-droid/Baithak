import { apiClient } from "./client";

export const registerUser = async (name, username, password) => {
  const response = await apiClient.post("/register", { name, username, password });
  return response.data?.message;
};

export const loginUser = async (username, password) => {
  const response = await apiClient.post("/login", { username, password });
  return response.data;
};

export const fetchUserHistory = async (token) => {
  try {
    const response = await apiClient.get("/get_all_activity", {
      params: { token },
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.error("Fetch history API error:", error.message);
    return [];
  }
};

export const addUserHistory = async (token, meetingCode) => {
  const response = await apiClient.post("/add_to_activity", {
    token,
    meeting_code: meetingCode,
  });
  return response.data;
};
