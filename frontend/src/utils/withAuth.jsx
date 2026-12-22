import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentUser } from "../api/userApi";

const withAuth = (WrappedComponent) => {
  return function AuthenticatedComponent(props) {
    const navigate = useNavigate();
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

    useEffect(() => {
      const verifySession = async () => {
        if (!token) {
          navigate("/auth", { replace: true });
          return;
        }
        try {
          await getCurrentUser(token);
        } catch {
          localStorage.removeItem("token");
          navigate("/auth", { replace: true });
        }
      };
      verifySession();
      if (!token) {
        navigate("/auth", { replace: true });
      }
    }, [token, navigate]);

    if (!token) {
      return null;
    }

    return <WrappedComponent {...props} />;
  };
};

export default withAuth;
