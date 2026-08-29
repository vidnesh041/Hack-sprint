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
    // If Firebase is configured with API key, authenticate through Firebase Auth as well
    if (isFirebaseConfigured) {
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (fbErr) {
        console.warn('Firebase direct sign-in fallback:', fbErr);
      }
    }

    const res = await api.login({ email, password });
    localStorage.setItem('queuesense_token', res.token);
    setToken(res.token);
    setUser(res.user);
  };

  const register = async (payload: {
    email: string;
    password: string;
    name: string;
    role: UserRole;
    departmentId?: string;
    specialty?: string;
  }) => {
    if (isFirebaseConfigured) {
      try {
        await createUserWithEmailAndPassword(auth, payload.email, payload.password);
      } catch (fbErr) {
        console.warn('Firebase registration sync note:', fbErr);
      }
    }

    const res = await api.register(payload);
    localStorage.setItem('queuesense_token', res.token);
    setToken(res.token);
    setUser(res.user);
  };

  const loginWithGoogle = async (role: UserRole = UserRole.DOCTOR) => {
    if (!isFirebaseConfigured) {
      throw new Error(
        'Firebase API Key is not yet configured. Please set VITE_FIREBASE_API_KEY in apps/web/.env'
      );
    }

    const result = await signInWithPopup(auth, googleProvider);
    const fbUser = result.user;

    const res = await api.firebaseSync({
      email: fbUser.email || `google_${fbUser.uid}@queuesense.com`,
      name: fbUser.displayName || 'Google User',
      role,
    });

    localStorage.setItem('queuesense_token', res.token);
    setToken(res.token);
    setUser(res.user);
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
