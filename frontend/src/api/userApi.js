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
    const response = await apiClient.get("/get_all_activity", { headers: { Authorization: `Bearer ${token}` } });
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.error("Fetch history API error:", error.message);
    return [];
  }
};

export const addUserHistory = async (token, meetingCode) => {
  const response = await apiClient.post("/add_to_activity", { meeting_code: meetingCode }, { headers: { Authorization: `Bearer ${token}` } });
  return response.data;
};

export const getCurrentUser = async (token) => (await apiClient.get("/me", { headers: { Authorization: `Bearer ${token}` } })).data;
export const logoutUser = async (token) => apiClient.post("/logout", {}, { headers: { Authorization: `Bearer ${token}` } });
