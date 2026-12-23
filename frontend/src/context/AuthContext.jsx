import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import authService from "../services/authService";
import userService from "../services/userService";
import { setRefreshHandler } from "../services/api";
import tokenStorage from "../services/tokenStorage";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const saveSession = useCallback((data, remember) => {
    tokenStorage.save(data, remember);
    if (data.user) setUser(data.user);
  }, []);

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  const login = async (credentials, remember = true) => {
    const response = await authService.login(credentials);
    saveSession(response.data, remember);
    return response.data.user;
  };

  const register = async (userData) => {
    const response = await authService.register(userData);
    saveSession(response.data, true);
    return response.data.user;
  };

  // beforeSession runs after the server replies but before the session is
  // saved, so the caller can mark a new signup before any redirect happens.
  const loginWithGoogle = async (
    credential,
    { remember = true, beforeSession } = {}
  ) => {
    const response = await authService.googleAuth(credential);
    beforeSession?.(response.data);
    saveSession(response.data, remember);
    return response.data;
  };

  // After a password change the server returns fresh tokens for this device.
  // Saving without "remember" keeps the existing local/session storage choice.
  const applySessionTokens = (data) => {
    saveSession(data);
    return data.user;
  };

  // Replace the stored user with fresher data from the server (no token change).
  const syncUser = useCallback((nextUser) => {
    if (nextUser) setUser(nextUser);
  }, []);

  // Update the authenticated user's name and/or phone number. The server
  // returns the full updated user, which replaces the one held here, so the
  // sidebar, header and every page show the new details immediately.
  const updateProfile = async (changes) => {
    const response = await authService.updateMyProfile(changes);
    const updatedUser = response.data.user;

    if (updatedUser) {
      setUser(updatedUser);
    }

    return updatedUser;
  };

  // Update the authenticated user's phone number (used by onboarding).
  const updateMyPhone = async (phone) => {
    const response = await authService.updateMyPhone(phone);
    const updatedUser = response.data.user;

    if (updatedUser) {
      setUser(updatedUser);
    }

    return updatedUser;
  };

  // Profile picture changes replace the user held here, so every header and
  // sidebar updates at once. Ignored if that account has since signed out.
  const applyPictureChange = (response) => {
    const updatedUser = response.data.user;

    setUser((current) =>
      current && updatedUser && current.id === updatedUser.id
        ? updatedUser
        : current
    );

    return updatedUser;
  };

  const uploadProfilePicture = async (file) =>
    applyPictureChange(await userService.uploadProfilePicture(file));

  const removeProfilePicture = async () =>
    applyPictureChange(await userService.removeProfilePicture());

  const logout = async () => {
    try {
      if (tokenStorage.get("accessToken")) {
        await authService.logout();
      }
    } catch (error) {
      console.error("Logout request failed:", error.message);
    } finally {
      clearSession();
    }
  };

  const refreshSession = useCallback(async () => {
    const refreshToken = tokenStorage.get("refreshToken");

    if (!refreshToken) {
      clearSession();
      return false;
    }

    try {
      const response = await authService.refreshToken(refreshToken);
      saveSession(response.data);
      return true;
    } catch (error) {
      // Keep the session if the failure is only a network or server problem.
      if ([400, 401, 403].includes(error.response?.status)) {
        clearSession();
      }
      return false;
    }
  }, [saveSession, clearSession]);

  useEffect(() => {
    setRefreshHandler(refreshSession);
    return () => setRefreshHandler(null);
  }, [refreshSession]);

  useEffect(() => {
    const initializeAuth = async () => {
      if (
        !tokenStorage.get("accessToken") &&
        !tokenStorage.get("refreshToken")
      ) {
        setLoading(false);
        return;
      }

      try {
        const response = await authService.getCurrentUser();
        setUser(response.data.user);
      } catch (error) {
        if ([401, 403].includes(error.response?.status)) {
          clearSession();
        }
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        loginWithGoogle,
        applySessionTokens,
        syncUser,
        updateProfile,
        updateMyPhone,
        uploadProfilePicture,
        removeProfilePicture,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}