import axios from "axios";
import SERVER_URL from "../config/env";

export const apiClient = axios.create({
  baseURL: `${SERVER_URL}/api/v1/users`,
  headers: {
    "Content-Type": "application/json",
  },
});
