const SERVER_URL =
  process.env.REACT_APP_SERVER_URL ||
  process.env.REACT_APP_API_URL ||
  "http://localhost:8000";

export default SERVER_URL;
