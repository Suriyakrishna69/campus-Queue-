import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  extractFriendlyErrorMessage,
  googleProvider,
  testConnection,
} from '../lib/firebase';
import { resolveUserRole, upsertUserProfile } from '../services/authService';
import type { UserRole } from '../types';

export function useAuth() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('student');
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const resolvedRole = await resolveUserRole(currentUser);
          setRole(resolvedRole);
          await upsertUserProfile(currentUser, resolvedRole);
        } catch (err) {
          setAuthError(extractFriendlyErrorMessage(err));
          setRole('student');
        }
      } else {
        setRole('student');
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(extractFriendlyErrorMessage(err));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async (onSignedOut?: () => void) => {
    await signOut(auth);
    onSignedOut?.();
  }, []);

  return {
    authReady,
    user,
    role,
    signingIn,
    authError,
    handleSignIn,
    handleSignOut,
  };
}
