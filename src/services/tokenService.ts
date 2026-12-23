import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  HourlyStatsRecord,
  QueueStatsRecord,
  ServiceRecord,
  TokenRecord,
} from '../types';
import {
  buildTokenId,
  evaluateActiveLock,
  formatTokenCode,
  getIstHourOfDay,
  getNextTokenRolloverState,
  getTodayDateKey,
  hourToKey,
  isTokenStale,
  removeWaitingNumber,
  shouldMutateWaitingNumbersForToken,
} from '../utils/queueLogic';

export async function generateStudentToken(serviceId: string, user: User): Promise<TokenRecord> {
  const today = getTodayDateKey();
  const hourOfDay = getIstHourOfDay();
  const lockId = `${user.uid}_${serviceId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const serviceRef = doc(db, 'services', serviceId);
      const statsRef = doc(db, 'queueStats', serviceId);
      const hourlyRef = doc(db, 'hourlyStats', serviceId);
      const lockRef = doc(db, 'activeLocks', lockId);

      const [serviceSnap, statsSnap, hourlySnap, lockSnap] = await Promise.all([
        tx.get(serviceRef),
        tx.get(statsRef),
        tx.get(hourlyRef),
        tx.get(lockRef),
      ]);

      if (!serviceSnap.exists()) {
        throw new Error('This service is no longer available.');
      }
      const service = serviceSnap.data() as ServiceRecord;
      if (!service.isActive) {
        throw new Error('This service is currently paused.');
      }
      if (!statsSnap.exists()) {
        throw new Error('Queue counter is not initialized for this service.');
      }
      const stats = statsSnap.data() as QueueStatsRecord;
      if (stats.openCounterCount <= 0) {
        throw new Error('No counters are currently open for this service.');
      }
      let staleTokenRefToCancel: ReturnType<typeof doc> | null = null;
      if (lockSnap.exists()) {
        const lockTokenId = String(lockSnap.data().tokenId || '');
        const lockedTokenRef = lockTokenId ? doc(db, 'tokens', lockTokenId) : null;
        const lockedTokenSnap = lockedTokenRef ? await tx.get(lockedTokenRef) : null;
        const lockedToken = lockedTokenSnap?.exists()
          ? (lockedTokenSnap.data() as TokenRecord)
          : null;
        const decision = evaluateActiveLock(true, lockedToken, today);

        if (decision.action === 'block') {
          throw new Error(
            `You already have an active token (${decision.existingCode || lockSnap.data().tokenCode || ''}) for ${service.name}.`
          );
        }
        if (decision.action === 'cancel_and_replace' && lockedTokenRef) {
          staleTokenRefToCancel = lockedTokenRef;
        }
      }

      const rollover = getNextTokenRolloverState(stats, today);
      if (rollover.nextWaitingNumbers.length > 200) {
        throw new Error(
          'This queue is currently at full capacity (200 waiting). Please try again shortly.'
        );
      }

      const tokenNumber = rollover.nextNumber;
      const tokenCode = formatTokenCode(service.code, tokenNumber);
      const tokenId = buildTokenId(serviceId, today, tokenNumber);
      const tokenRef = doc(db, 'tokens', tokenId);
      const cleanName = (user.displayName || user.email?.split('@')[0] || 'Student')
        .trim()
        .slice(0, 100);

      const tokenPayload = {
        tokenId,
        serviceId,
        serviceName: service.name,
        serviceCode: service.code,
        dateKey: today,
        number: tokenNumber,
        code: tokenCode,
        studentUid: user.uid,
        studentName: cleanName,
        status: 'waiting' as const,
        counterId: null,
        counterName: null,
        counterNumber: null,
        waitingMinutes: null,
        hourOfDay,
        createdAt: serverTimestamp(),
        calledAt: null,
        completedAt: null,
      };

      if (staleTokenRefToCancel) {
        tx.update(staleTokenRefToCancel, {
          status: 'cancelled',
          completedAt: serverTimestamp(),
        });
      }

      tx.set(tokenRef, tokenPayload);

      if (rollover.isRollover) {
        tx.update(statsRef, {
          lastIssuedDate: today,
          lastIssuedNumber: 1,
          lastCalledNumber: 0,
          waitingCount: 1,
          waitingNumbers: [1],
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(statsRef, {
          lastIssuedDate: today,
          lastIssuedNumber: tokenNumber,
          waitingCount: rollover.nextWaitingNumbers.length,
          waitingNumbers: rollover.nextWaitingNumbers,
          updatedAt: serverTimestamp(),
        });
      }

      const hKey = hourToKey(hourOfDay);
      if (hourlySnap.exists()) {
        const hourly = hourlySnap.data() as HourlyStatsRecord;
        const nextCounts = { ...hourly.counts };
        nextCounts[hKey] = (Number(nextCounts[hKey]) || 0) + 1;
        tx.update(hourlyRef, {
          totalTokens: (Number(hourly.totalTokens) || 0) + 1,
          counts: nextCounts,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(hourlyRef, {
          serviceId,
          totalTokens: 1,
          counts: { [hKey]: 1 },
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(lockRef, {
        studentUid: user.uid,
        serviceId,
        tokenId,
        tokenCode,
        status: 'waiting',
        updatedAt: serverTimestamp(),
      });

      return tokenPayload as TokenRecord;
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already have an active token') ||
        error.message.includes('No counters are currently open') ||
        error.message.includes('currently paused') ||
        error.message.includes('full capacity') ||
        error.message.includes('no longer available'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE);
  }
}

export async function cancelStudentToken(token: TokenRecord, uid: string): Promise<void> {
  const today = getTodayDateKey();
  const lockId = `${uid}_${token.serviceId}`;

  try {
    await runTransaction(db, async (tx) => {
      const tokenRef = doc(db, 'tokens', token.tokenId);
      const statsRef = doc(db, 'queueStats', token.serviceId);
      const lockRef = doc(db, 'activeLocks', lockId);

      const [tokenSnap, statsSnap, lockSnap] = await Promise.all([
        tx.get(tokenRef),
        tx.get(statsRef),
        tx.get(lockRef),
      ]);

      if (!tokenSnap.exists()) throw new Error('Token not found.');
      const current = tokenSnap.data() as TokenRecord;
      if (current.studentUid !== uid) throw new Error('You can only cancel your own token.');
      const stale = isTokenStale(current, today);
      if (current.status !== 'waiting' && !(stale && current.status === 'serving')) {
        throw new Error('Only waiting tokens can be cancelled.');
      }
      if (!statsSnap.exists()) throw new Error('Queue statistics record not found.');
      const stats = statsSnap.data() as QueueStatsRecord;

      tx.update(tokenRef, {
        status: 'cancelled',
        completedAt: serverTimestamp(),
      });

      // Never mutate today's waitingNumbers when cancelling an old-date token
      if (shouldMutateWaitingNumbersForToken(current, stats, today)) {
        const updatedWaiting = removeWaitingNumber(stats.waitingNumbers, current.number);
        tx.update(statsRef, {
          waitingCount: updatedWaiting.length,
          waitingNumbers: updatedWaiting,
          updatedAt: serverTimestamp(),
        });
      }

      if (lockSnap.exists() && lockSnap.data().tokenId === current.tokenId) {
        tx.delete(lockRef);
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Only waiting tokens') ||
        error.message.includes('only cancel your own'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE);
  }
}

export async function submitTokenRating(
  token: TokenRecord,
  uid: string,
  ratingInput: number
): Promise<void> {
  const rating = Math.round(ratingInput);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('Please choose a rating between 1 and 5.');
  }
  try {
    await runTransaction(db, async (tx) => {
      const tokenRef = doc(db, 'tokens', token.tokenId);
      const tokenSnap = await tx.get(tokenRef);
      if (!tokenSnap.exists()) throw new Error('Token not found.');
      const current = tokenSnap.data() as TokenRecord;
      if (current.studentUid !== uid) {
        throw new Error('You can only rate your own token.');
      }
      if (current.status !== 'completed') {
        throw new Error('Only completed tokens can be rated.');
      }
      if (typeof current.rating === 'number') {
        throw new Error('You have already rated this token.');
      }
      tx.update(tokenRef, {
        rating,
        ratedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('rating between 1 and 5') ||
        error.message.includes('only rate your own') ||
        error.message.includes('Only completed tokens') ||
        error.message.includes('already rated'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE);
  }
}
