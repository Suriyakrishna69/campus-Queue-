import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { UserProfile, UserRole } from '../types';
import {
  emailToAdminDocId,
  isBootstrappedAdminEmail,
  isValidEmail,
} from '../utils/queueLogic';

export async function resolveUserRole(user: User): Promise<UserRole> {
  const email = user.email?.trim().toLowerCase();
  if (!email || !user.emailVerified) return 'student';
  if (isBootstrappedAdminEmail(email)) return 'admin';

  const adminId = emailToAdminDocId(email);
  try {
    const snap = await getDoc(doc(db, 'admins', adminId));
    if (snap.exists() && String(snap.data().email || '').toLowerCase() === email) {
      return 'admin';
    }
    return 'student';
  } catch {
    console.warn('Role check fell back to student permissions.');
    return 'student';
  }
}

export async function upsertUserProfile(user: User, role: UserRole): Promise<UserProfile> {
  const ref = doc(db, 'users', user.uid);
  const cleanName = (user.displayName || user.email?.split('@')[0] || 'Student').trim().slice(0, 100);
  const cleanEmail = (user.email || '').trim().toLowerCase().slice(0, 160);
  const cleanPhoto = user.photoURL ? user.photoURL.slice(0, 500) : null;

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const payload = {
        uid: user.uid,
        email: cleanEmail,
        displayName: cleanName,
        photoURL: cleanPhoto,
        role,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return payload as UserProfile;
    }

    const updatePayload =
      role === 'admin'
        ? {
            displayName: cleanName,
            photoURL: cleanPhoto,
            role,
            lastLoginAt: serverTimestamp(),
          }
        : {
            displayName: cleanName,
            photoURL: cleanPhoto,
            lastLoginAt: serverTimestamp(),
          };
    await updateDoc(ref, updatePayload);
    return {
      ...(existing.data() as UserProfile),
      ...updatePayload,
      role: existing.data().role === 'admin' || role === 'admin' ? 'admin' : 'student',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE);
  }
}

export async function addAdminEmail(
  emailInput: string,
  displayNameInput: string,
  addedByEmail: string
): Promise<void> {
  const email = emailInput.trim().toLowerCase();
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid email address.');
  }
  const adminId = emailToAdminDocId(email);
  try {
    const cleanDisplay = displayNameInput.trim().slice(0, 100);
    await setDoc(doc(db, 'admins', adminId), {
      email,
      ...(cleanDisplay ? { displayName: cleanDisplay } : {}),
      addedBy: addedByEmail.slice(0, 160),
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE);
  }
}

export async function removeAdminEmail(adminId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', adminId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE);
  }
}
