import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiRequest } from '../lib/api.ts';
import { LibrarySettings, UserProfile } from '../types/librix.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  settings: LibrarySettings | null;
  hasDemoData: boolean;
  loading: boolean;
  authError: string | null;
  viewMode: 'admin' | 'student';
  setViewMode: (mode: 'admin' | 'student') => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<LibrarySettings | null>(null);
  const [hasDemoData, setHasDemoData] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [viewMode, setViewModeState] = useState<'admin' | 'student'>('student');

  const fetchMe = useCallback(async () => {
    try {
      setAuthError(null);
      const data = await apiRequest<{
        profile: UserProfile;
        settings: LibrarySettings;
        hasDemoData: boolean;
      }>('/api/auth/me');
      setProfile(data.profile);
      setSettings(data.settings);
      setHasDemoData(data.hasDemoData);
      setViewModeState(data.profile.role === 'admin' ? 'admin' : 'student');
    } catch (error: unknown) {
      console.error('Session sync failed:', error);
      setAuthError(error instanceof Error ? error.message : 'Unable to verify library session.');
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setLoading(true);
        await fetchMe();
        setLoading(false);
      } else {
        setProfile(null);
        setSettings(null);
        setHasDemoData(false);
        setViewModeState('student');
        setLoading(false);
      }
    });
    return unsubscribe;
  }, [fetchMe]);

  const signInWithGoogle = useCallback(async () => {
    try {
      setAuthError(null);
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Google sign-in could not be completed.';
      setAuthError(message);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setSettings(null);
  }, []);

  const setViewMode = useCallback(
    (mode: 'admin' | 'student') => {
      if (profile?.role !== 'admin') {
        setViewModeState('student');
        return;
      }
      setViewModeState(mode);
    },
    [profile?.role]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        settings,
        hasDemoData,
        loading,
        authError,
        viewMode,
        setViewMode,
        signInWithGoogle,
        logout,
        refreshSession: fetchMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
