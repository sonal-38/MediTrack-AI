import React, { useCallback, useEffect, useRef, useState } from "react";
import { AuthContext } from "./contexts";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { getMyProfile } from "../services/profileService";
import {
  clearUserCachedState,
  getCurrentSession,
  mapSupabaseUser,
  resendVerificationEmail,
  sendPasswordResetEmail,
  signInWithPassword,
  signOutSupabase,
  signUpWithPassword,
  updatePasswordWithSession,
} from "../services/authService";

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(isSupabaseConfigured);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const previousUserIdRef = useRef(null);

  const applySession = useCallback((nextSession) => {
    const nextUserId = nextSession?.user?.id || null;
    if (
      previousUserIdRef.current &&
      nextUserId !== previousUserIdRef.current
    ) {
      clearUserCachedState();
    }
    previousUserIdRef.current = nextUserId;
    setSession(nextSession || null);
    setUser(nextSession?.user ? mapSupabaseUser(nextSession.user) : null);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return undefined;
    }

    let active = true;

    const hydrateProfile = async (nextSession) => {
      if (!nextSession?.access_token) return;
      try {
        const profile = await getMyProfile();
        if (!active || !profile) return;
        setUser((prev) =>
          prev && prev.id === nextSession.user?.id
            ? mapSupabaseUser(nextSession.user, profile)
            : prev
        );
      } catch {
        // Non-fatal fallback to JWT metadata if Flask API is offline during preview
      }
    };

    getCurrentSession()
      .then((initialSession) => {
        if (!active) return;
        applySession(initialSession);
        if (initialSession) {
          hydrateProfile(initialSession);
        }
      })
      .catch(() => {
        if (!active) return;
        applySession(null);
      })
      .finally(() => {
        if (active) setIsInitializing(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") {
        setIsRecoveryMode(true);
      } else if (event === "SIGNED_OUT") {
        setIsRecoveryMode(false);
        clearUserCachedState();
      }
      applySession(nextSession);
      if (event === "SIGNED_IN" && nextSession) {
        hydrateProfile(nextSession);
      }
      setIsInitializing(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [applySession]);

  const login = useCallback(
    async ({ email, password }) => {
      setIsSubmitting(true);
      try {
        const result = await signInWithPassword({ email, password });
        applySession(result.session);
        return result.user;
      } finally {
        setIsSubmitting(false);
      }
    },
    [applySession]
  );

  const register = useCallback(
    async ({ fullName, email, phone, password }) => {
      setIsSubmitting(true);
      try {
        const result = await signUpWithPassword({
          fullName,
          email,
          phone,
          password,
        });
        if (result.session) {
          applySession(result.session);
        }
        return result;
      } finally {
        setIsSubmitting(false);
      }
    },
    [applySession]
  );

  const resendVerification = useCallback(async ({ email }) => {
    setIsSubmitting(true);
    try {
      await resendVerificationEmail({ email });
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const forgotPassword = useCallback(async ({ email }) => {
    setIsSubmitting(true);
    try {
      return await sendPasswordResetEmail({ email });
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const resetPassword = useCallback(async ({ password }) => {
    setIsSubmitting(true);
    try {
      const updatedUser = await updatePasswordWithSession({ password });
      setIsRecoveryMode(false);
      if (updatedUser) {
        setUser((prev) => (prev ? { ...prev, ...updatedUser } : updatedUser));
      }
      return updatedUser;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const updateUserProfileState = useCallback((profileData) => {
    if (!profileData) return;
    setUser((prev) => {
      if (!prev) return prev;
      const syntheticAuthUser = {
        id: prev.id,
        email: prev.email,
        email_confirmed_at: prev.emailVerified ? "verified" : null,
        role: prev.role,
        user_metadata: {
          full_name: profileData.full_name ?? prev.fullName,
          phone_number: profileData.phone_number ?? prev.phone,
          date_of_birth: profileData.date_of_birth ?? prev.dateOfBirth,
          timezone: profileData.timezone ?? prev.timezone,
          preferred_language:
            profileData.preferred_language ?? prev.preferredLanguage,
        },
      };
      return mapSupabaseUser(syntheticAuthUser, profileData);
    });
  }, []);

  const logout = useCallback(async () => {
    await signOutSupabase();
    previousUserIdRef.current = null;
    setSession(null);
    setUser(null);
    setIsRecoveryMode(false);
  }, []);

  const value = {
    user,
    session,
    isAuthenticated: Boolean(session?.access_token && user),
    isInitializing,
    isSubmitting,
    isRecoveryMode,
    isSupabaseConfigured,
    login,
    register,
    resendVerification,
    forgotPassword,
    resetPassword,
    updateUserProfileState,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
