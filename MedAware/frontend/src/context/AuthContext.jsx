import React, { useCallback, useState } from "react";
import { AuthContext } from "./contexts";
import {
  clearStoredSession,
  getStoredSession,
  mockForgotPassword,
  mockLogin,
  mockRegister,
} from "../services/authService";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredSession());
  const [isSubmitting, setIsSubmitting] = useState(false);

  const login = useCallback(async ({ email, rememberMe }) => {
    setIsSubmitting(true);
    try {
      const sessionUser = await mockLogin({ email, rememberMe });
      setUser(sessionUser);
      return sessionUser;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const register = useCallback(async ({ fullName, email, phone }) => {
    setIsSubmitting(true);
    try {
      const sessionUser = await mockRegister({ fullName, email, phone });
      setUser(sessionUser);
      return sessionUser;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const forgotPassword = useCallback(async ({ email }) => {
    setIsSubmitting(true);
    try {
      return await mockForgotPassword({ email });
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const logout = useCallback(() => {
    clearStoredSession();
    setUser(null);
  }, []);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isInitializing: false,
    isSubmitting,
    login,
    register,
    forgotPassword,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
