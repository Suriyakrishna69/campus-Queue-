import { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { AdminRecord, TokenRecord, UserRole } from '../types';
import { getDateKeyDaysAgo, timestampToMillis } from '../utils/queueLogic';

export function useAdminData(
  authReady: boolean,
  uid: string | undefined,
  role: UserRole
) {
  const [allTokens, setAllTokens] = useState<TokenRecord[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  useEffect(() => {
    if (!authReady || !uid || role !== 'admin') {
      setAllTokens([]);
      setAdmins([]);
      return;
    }

    const startDateKey = getDateKeyDaysAgo(13);
    const unsubAllTokens = onSnapshot(
      query(
        collection(db, 'tokens'),
        where('dateKey', '>=', startDateKey),
        orderBy('dateKey', 'desc'),
        limit(2000)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as TokenRecord)
          .sort((a, b) => {
            const dateCmp = b.dateKey.localeCompare(a.dateKey);
            if (dateCmp !== 0) return dateCmp;
            return (timestampToMillis(b.createdAt) ?? 0) - (timestampToMillis(a.createdAt) ?? 0);
          });
        setAllTokens(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST);
      }
    );

    const unsubAdmins = onSnapshot(
      query(collection(db, 'admins'), limit(100)),
      (snap) => {
        setAdmins(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdminRecord, 'id'>),
          }))
        );
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST);
      }
    );

    return () => {
      unsubAllTokens();
      unsubAdmins();
    };
  }, [authReady, uid, role]);

  return {
    allTokens,
    admins,
  };
}
