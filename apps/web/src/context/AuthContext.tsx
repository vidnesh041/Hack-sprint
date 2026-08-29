import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserDto, UserRole } from '@queuesense/shared-types';
import { api } from '../lib/api';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  fbSignOut,
  isFirebaseConfigured
} from '../lib/firebase';

interface AuthContextType {
  user: UserDto | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    name: string;
    role: UserRole;
    departmentId?: string;
    specialty?: string;
  }) => Promise<void>;
  loginWithGoogle: (role?: UserRole) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
  isFirebaseReady: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserDto | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('queuesense_token'));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadUser() {
      if (token) {
        try {
          const res = await api.getMe();
          setUser(res.user);
        } catch {
          localStorage.removeItem('queuesense_token');
          setToken(null);
          setUser(null);
        }
      }
      setIsLoading(false);
    }
    loadUser();
  }, [token]);

  const login = async (email: string, password: string) => {
    // 1. Primary clinical backend authentication
    const res = await api.login({ email, password });
    localStorage.setItem('queuesense_token', res.token);
    setToken(res.token);
    setUser(res.user);

    // 2. Silent Firebase session sync (if available and valid)
    if (isFirebaseConfigured) {
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (fbErr) {
        console.info('Firebase auth session note (backend auth active):', fbErr);
      }
    }
  };

  const register = async (payload: {
    email: string;
    password: string;
    name: string;
    role: UserRole;
    departmentId?: string;
    specialty?: string;
  }) => {
    // 1. Primary backend registration in database
    const res = await api.register(payload);
    localStorage.setItem('queuesense_token', res.token);
    setToken(res.token);
    setUser(res.user);

    // 2. Silent Firebase user creation (if available)
    if (isFirebaseConfigured) {
      try {
        await createUserWithEmailAndPassword(auth, payload.email, payload.password);
      } catch (fbErr) {
        console.info('Firebase user creation note (backend registered):', fbErr);
      }
    }
  };

  const loginWithGoogle = async (role: UserRole = UserRole.DOCTOR) => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;

      const userEmail = fbUser.email || `google_${fbUser.uid}@queuesense.com`;
      const userName = fbUser.displayName || userEmail.split('@')[0] || 'Google User';

      const res = await api.firebaseSync({
        email: userEmail,
        name: userName,
        role,
      });

      localStorage.setItem('queuesense_token', res.token);
      setToken(res.token);
      setUser(res.user);
    } catch (err: any) {
      console.error('Google Auth Error:', err);
      if (err?.code === 'auth/api-key-not-valid') {
        throw new Error(
          'Firebase API Key is initializing or restricted in Google Cloud. Please ensure Identity Toolkit API is enabled in your Google Cloud / Firebase console, or use Email/Password sign in below.'
        );
      }
      if (err?.code === 'auth/popup-closed-by-user') {
        throw new Error('Google sign-in popup was closed before completing authentication.');
      }
      if (err?.code === 'auth/popup-blocked') {
        throw new Error('Google sign-in popup was blocked by your browser. Please allow popups for localhost.');
      }
      if (err?.code === 'auth/unauthorized-domain') {
        throw new Error('Domain localhost is not authorized. Go to Firebase Console -> Authentication -> Settings -> Authorized domains.');
      }
      throw new Error(err?.message || 'Google authentication failed.');
    }
  };

  const logout = () => {
    try {
      fbSignOut(auth);
    } catch {}
    localStorage.removeItem('queuesense_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        register,
        loginWithGoogle,
        logout,
        isLoading,
        isFirebaseReady: isFirebaseConfigured,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
