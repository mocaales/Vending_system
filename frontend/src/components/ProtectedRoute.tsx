import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ReactNode } from "react";

export const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, status } = useAuth();
  if (status === "loading") return <p role="status">Nalagam …</p>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
};
