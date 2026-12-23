import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  db,
  extractFriendlyErrorMessage,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type { TokenRecord } from '../types';
import {
  getTodayDateKey,
  isTokenActiveToday,
  timestampToMillis,
} from '../utils/queueLogic';

export function useMyTokens(authReady: boolean, uid: string | undefined) {
  const [myTokens, setMyTokens] = useState<TokenRecord[]>([]);
  const [loadingMyTokens, setLoadingMyTokens] = useState(false);
  const [myTokensError, setMyTokensError] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || !uid) {
      setMyTokens([]);
      setLoadingMyTokens(false);
      setMyTokensError(null);
      return;
    }

    setLoadingMyTokens(true);
    setMyTokensError(null);
    const q = query(
      collection(db, 'tokens'),
      where('studentUid', '==', uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMyTokens(snap.docs.map((d) => d.data() as TokenRecord));
        setLoadingMyTokens(false);
      },
      (err) => {
        setMyTokensError(extractFriendlyErrorMessage(err));
        setLoadingMyTokens(false);
        handleFirestoreError(err, OperationType.LIST);
      }
    );
    return unsub;
  }, [authReady, uid]);

  const activeTokens = useMemo(() => {
    const today = getTodayDateKey();
    return myTokens
      .filter((t) => isTokenActiveToday(t, today))
      .sort((a, b) =>
        a.status === 'serving' ? -1 : b.status === 'serving' ? 1 : a.number - b.number
      );
  }, [myTokens]);

  const recentUnratedToken = useMemo(() => {
    const today = getTodayDateKey();
    return (
      myTokens
        .filter((t) => t.status === 'completed' && t.dateKey === today && typeof t.rating !== 'number')
        .sort(
          (a, b) => (timestampToMillis(b.completedAt) ?? 0) - (timestampToMillis(a.completedAt) ?? 0)
        )[0] ?? null
    );
  }, [myTokens]);

  return {
    myTokens,
    activeTokens,
    recentUnratedToken,
    loadingMyTokens,
    myTokensError,
  };
}
