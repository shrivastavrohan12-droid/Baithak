import React, { createContext, useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  registerUser,
  loginUser,
  fetchUserHistory,
  addUserHistory,
  logoutUser,
} from "../api/userApi";

export const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [userData, setUserData] = useState({});
  const navigate = useNavigate();

  const handleRegister = async (name, username, password) => {
    return await registerUser(name, username, password);
  };

  const handleLogin = async (username, password) => {
    const data = await loginUser(username, password);
    if (data?.token) {
      localStorage.setItem("token", data.token);
      navigate("/home");
    }
    return data;
  };

  const getHistoryOfUser = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return [];
    return await fetchUserHistory(token);
  }, []);

  const addToUserHistory = async (meetingCode) => {
    const token = localStorage.getItem("token");
    return await addUserHistory(token, meetingCode);
  };

  const logout = async () => {
    const token = localStorage.getItem("token");
    if (token) {
      try { await logoutUser(token); } catch (error) { console.error("Logout API error:", error.message); }
    }
    localStorage.removeItem("token");
    navigate("/auth");
  };

  const value = {
    userData,
    setUserData,
    handleRegister,
    handleLogin,
    getHistoryOfUser,
    addToUserHistory,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
