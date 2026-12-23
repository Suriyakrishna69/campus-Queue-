import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CounterRecord,
  QueueStatsRecord,
  ServiceRecord,
  TokenRecord,
} from '../types';
import {
  appendRecentServiceDuration,
  buildTokenId,
  computeWaitingTimeMinutes,
  createEmptyHourlyCounts,
  getEffectiveAvgServiceMinutes,
  getSmartDurationToRecord,
  getTodayDateKey,
  isTokenStale,
  isValidServiceCode,
  removeWaitingNumber,
  SEED_SERVICES,
  shouldMutateWaitingNumbersForToken,
  slugifyId,
  timestampToMillis,
} from '../utils/queueLogic';

export interface ServiceInput {
  name: string;
  code: string;
  description: string;
  avgServiceMinutes: number;
  isActive: boolean;
  sortOrder: number;
}

export interface CounterInput {
  serviceId: string;
  name: string;
  number: number;
  isOpen: boolean;
}

export async function seedDefaultServices(): Promise<number> {
  const today = getTodayDateKey();
  let created = 0;

  try {
    for (const svc of SEED_SERVICES) {
      const svcRef = doc(db, 'services', svc.id);
      const svcSnap = await getDoc(svcRef);
      if (svcSnap.exists()) continue;

      const batch = writeBatch(db);
      batch.set(svcRef, {
        id: svc.id,
        name: svc.name,
        code: svc.code,
        description: svc.description,
        avgServiceMinutes: svc.avgServiceMinutes,
        isActive: true,
        sortOrder: svc.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const openCount = svc.counters.filter((c) => c.isOpen).length;
      batch.set(doc(db, 'queueStats', svc.id), {
        serviceId: svc.id,
        serviceName: svc.name,
        serviceCode: svc.code,
        lastIssuedDate: today,
        lastIssuedNumber: 0,
        lastCalledNumber: 0,
        waitingCount: 0,
        waitingNumbers: [],
        openCounterCount: openCount,
        avgServiceMinutes: svc.avgServiceMinutes,
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'hourlyStats', svc.id), {
        serviceId: svc.id,
        totalTokens: 0,
        counts: createEmptyHourlyCounts(),
        updatedAt: serverTimestamp(),
      });

      for (const c of svc.counters) {
        batch.set(doc(db, 'counters', c.id), {
          id: c.id,
          serviceId: svc.id,
          serviceName: svc.name,
          serviceCode: svc.code,
          name: c.name,
          number: c.number,
          isOpen: c.isOpen,
          currentTokenId: null,
          currentTokenCode: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      created += 1;
    }
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE);
  }
}

export async function createService(input: ServiceInput): Promise<string> {
  const name = input.name.trim().slice(0, 80);
  const code = input.code.trim().toUpperCase().slice(0, 5);
  const description = input.description.trim().slice(0, 200);
  const avgServiceMinutes = Math.max(1, Math.min(180, Number(input.avgServiceMinutes) || 5));

  if (name.length < 2) throw new Error('Service name must be at least 2 characters.');
  if (!isValidServiceCode(code)) {
    throw new Error('Service code must be 2–5 uppercase letters (e.g. LIB).');
  }

  const baseId = slugifyId(name) || `svc_${Date.now()}`;
  let serviceId = baseId;
  const existing = await getDoc(doc(db, 'services', serviceId));
  if (existing.exists()) {
    serviceId = `${baseId}_${Math.floor(Math.random() * 900 + 100)}`;
  }

  const today = getTodayDateKey();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'services', serviceId), {
      id: serviceId,
      name,
      code,
      description,
      avgServiceMinutes,
      isActive: input.isActive,
      sortOrder: Math.max(0, Math.min(1000, Math.floor(input.sortOrder))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'queueStats', serviceId), {
      serviceId,
      serviceName: name,
      serviceCode: code,
      lastIssuedDate: today,
      lastIssuedNumber: 0,
      lastCalledNumber: 0,
      waitingCount: 0,
      waitingNumbers: [],
      openCounterCount: 0,
      avgServiceMinutes,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'hourlyStats', serviceId), {
      serviceId,
      totalTokens: 0,
      counts: createEmptyHourlyCounts(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return serviceId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE);
  }
}

export async function updateService(serviceId: string, input: ServiceInput): Promise<void> {
  const name = input.name.trim().slice(0, 80);
  const code = input.code.trim().toUpperCase().slice(0, 5);
  const description = input.description.trim().slice(0, 200);
  const avgServiceMinutes = Math.max(1, Math.min(180, Number(input.avgServiceMinutes) || 5));

  if (name.length < 2) throw new Error('Service name must be at least 2 characters.');
  if (!isValidServiceCode(code)) {
    throw new Error('Service code must be 2–5 uppercase letters (e.g. LIB).');
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'services', serviceId), {
      name,
      code,
      description,
      avgServiceMinutes,
      isActive: input.isActive,
      sortOrder: Math.max(0, Math.min(1000, Math.floor(input.sortOrder))),
      updatedAt: serverTimestamp(),
    });
    const statsSnap = await getDoc(doc(db, 'queueStats', serviceId));
    const existingDurations = statsSnap.exists()
      ? (statsSnap.data() as QueueStatsRecord).recentServiceDurations
      : undefined;
    const effective = getEffectiveAvgServiceMinutes(avgServiceMinutes, existingDurations);

    batch.update(doc(db, 'queueStats', serviceId), {
      serviceName: name,
      serviceCode: code,
      avgServiceMinutes: effective.avgMinutes,
      updatedAt: serverTimestamp(),
    });

    const countersSnap = await getDocs(
      query(collection(db, 'counters'), where('serviceId', '==', serviceId))
    );
    countersSnap.forEach((cDoc) => {
      batch.update(cDoc.ref, {
        serviceName: name,
        serviceCode: code,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE);
  }
}

export async function deleteService(serviceId: string): Promise<void> {
  try {
    const countersSnap = await getDocs(
      query(collection(db, 'counters'), where('serviceId', '==', serviceId))
    );
    const batch = writeBatch(db);
    countersSnap.forEach((cDoc) => {
      batch.delete(cDoc.ref);
    });
    batch.delete(doc(db, 'queueStats', serviceId));
    batch.delete(doc(db, 'hourlyStats', serviceId));
    batch.delete(doc(db, 'services', serviceId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE);
  }
}

export async function createCounter(service: ServiceRecord, input: CounterInput): Promise<string> {
  const name = input.name.trim().slice(0, 60);
  const number = Math.max(1, Math.min(999, Math.floor(Number(input.number) || 1)));
  if (!name) throw new Error('Counter name is required.');

  const counterId = `${service.id}_c${number}_${Date.now().toString(36).slice(-4)}`;

  try {
    await runTransaction(db, async (tx) => {
      const statsRef = doc(db, 'queueStats', service.id);
      const statsSnap = await tx.get(statsRef);
      if (!statsSnap.exists()) {
        throw new Error('Queue statistics record missing for this service.');
      }
      const stats = statsSnap.data() as QueueStatsRecord;

      tx.set(doc(db, 'counters', counterId), {
        id: counterId,
        serviceId: service.id,
        serviceName: service.name,
        serviceCode: service.code,
        name,
        number,
        isOpen: input.isOpen,
        currentTokenId: null,
        currentTokenCode: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (input.isOpen) {
        tx.update(statsRef, {
          openCounterCount: Math.max(0, stats.openCounterCount + 1),
          updatedAt: serverTimestamp(),
        });
      }
    });
    return counterId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE);
  }
}

export async function updateCounterDetails(
  counter: CounterRecord,
  updates: { name?: string; number?: number; isOpen?: boolean }
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const counterRef = doc(db, 'counters', counter.id);
      const statsRef = doc(db, 'queueStats', counter.serviceId);
      const [counterSnap, statsSnap] = await Promise.all([tx.get(counterRef), tx.get(statsRef)]);
      if (!counterSnap.exists()) throw new Error('Counter no longer exists.');
      const current = counterSnap.data() as CounterRecord;

      const nextName = (updates.name ?? current.name).trim().slice(0, 60);
      if (!nextName) throw new Error('Counter name is required.');
      const nextNumber = Math.max(1, Math.min(999, Math.floor(updates.number ?? current.number)));
      const nextOpen = updates.isOpen ?? current.isOpen;

      tx.update(counterRef, {
        name: nextName,
        number: nextNumber,
        isOpen: nextOpen,
        updatedAt: serverTimestamp(),
      });

      if (statsSnap.exists() && nextOpen !== current.isOpen) {
        const stats = statsSnap.data() as QueueStatsRecord;
        const delta = nextOpen ? 1 : -1;
        tx.update(statsRef, {
          openCounterCount: Math.max(0, stats.openCounterCount + delta),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE);
  }
}

export async function deleteCounter(counter: CounterRecord): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const counterRef = doc(db, 'counters', counter.id);
      const statsRef = doc(db, 'queueStats', counter.serviceId);
      const [counterSnap, statsSnap] = await Promise.all([tx.get(counterRef), tx.get(statsRef)]);
      if (!counterSnap.exists()) return;
      const current = counterSnap.data() as CounterRecord;
      if (current.currentTokenId) {
        throw new Error('Finish or skip the currently serving token before deleting this counter.');
      }

      tx.delete(counterRef);
      if (statsSnap.exists() && current.isOpen) {
        const stats = statsSnap.data() as QueueStatsRecord;
        tx.update(statsRef, {
          openCounterCount: Math.max(0, stats.openCounterCount - 1),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('Finish or skip the currently serving token')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE);
  }
}

export async function adminCallNextToken(counter: CounterRecord): Promise<TokenRecord | null> {
  try {
    return await runTransaction(db, async (tx) => {
      const counterRef = doc(db, 'counters', counter.id);
      const statsRef = doc(db, 'queueStats', counter.serviceId);

      const [counterSnap, statsSnap] = await Promise.all([tx.get(counterRef), tx.get(statsRef)]);
      if (!counterSnap.exists()) throw new Error('Counter not found.');
      if (!statsSnap.exists()) throw new Error('Queue statistics not found.');

      const liveCounter = counterSnap.data() as CounterRecord;
      const stats = statsSnap.data() as QueueStatsRecord;

      if (!liveCounter.isOpen) {
        throw new Error(`Open ${liveCounter.name} before calling the next token.`);
      }
      if (liveCounter.currentTokenId) {
        throw new Error(
          `${liveCounter.name} is currently serving ${liveCounter.currentTokenCode}. Complete, skip, or cancel it first.`
        );
      }
      const today = getTodayDateKey();
      if (stats.lastIssuedDate !== today) {
        return null;
      }
      if (stats.waitingNumbers.length === 0) {
        return null;
      }

      const sortedWaiting = [...stats.waitingNumbers].sort((a, b) => a - b);
      const nextNumber = sortedWaiting[0];
      const nextTokenId = buildTokenId(counter.serviceId, stats.lastIssuedDate, nextNumber);
      const tokenRef = doc(db, 'tokens', nextTokenId);
      const tokenSnap = await tx.get(tokenRef);

      const remaining = sortedWaiting.slice(1);

      if (!tokenSnap.exists()) {
        tx.update(statsRef, {
          waitingCount: remaining.length,
          waitingNumbers: remaining,
          updatedAt: serverTimestamp(),
        });
        return null;
      }

      const token = tokenSnap.data() as TokenRecord;
      if (token.status !== 'waiting' || isTokenStale(token, today)) {
        tx.update(statsRef, {
          waitingCount: remaining.length,
          waitingNumbers: remaining,
          updatedAt: serverTimestamp(),
        });
        return null;
      }

      const waitMins = computeWaitingTimeMinutes(timestampToMillis(token.createdAt), Date.now()) ?? 0;
      const lockRef = doc(db, 'activeLocks', `${token.studentUid}_${token.serviceId}`);
      const lockSnap = await tx.get(lockRef);

      tx.update(tokenRef, {
        status: 'serving',
        counterId: liveCounter.id,
        counterName: liveCounter.name,
        counterNumber: liveCounter.number,
        calledAt: serverTimestamp(),
        waitingMinutes: waitMins,
      });

      tx.update(counterRef, {
        currentTokenId: token.tokenId,
        currentTokenCode: token.code,
        updatedAt: serverTimestamp(),
      });

      tx.update(statsRef, {
        waitingCount: remaining.length,
        waitingNumbers: remaining,
        lastCalledNumber: Math.max(stats.lastCalledNumber, token.number),
        updatedAt: serverTimestamp(),
      });

      if (lockSnap.exists() && lockSnap.data().tokenId === token.tokenId) {
        tx.update(lockRef, {
          status: 'serving',
          updatedAt: serverTimestamp(),
        });
      }

      return {
        ...token,
        status: 'serving',
        counterId: liveCounter.id,
        counterName: liveCounter.name,
        counterNumber: liveCounter.number,
        waitingMinutes: waitMins,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Open ') || error.message.includes('currently serving'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE);
  }
}

export async function adminFinishCounterToken(
  counter: CounterRecord,
  outcome: 'completed' | 'skipped' | 'cancelled'
): Promise<void> {
  if (!counter.currentTokenId) return;
  const tokenId = counter.currentTokenId;

  try {
    await runTransaction(db, async (tx) => {
      const counterRef = doc(db, 'counters', counter.id);
      const tokenRef = doc(db, 'tokens', tokenId);
      const statsRef = doc(db, 'queueStats', counter.serviceId);
      const serviceRef = doc(db, 'services', counter.serviceId);

      const [counterSnap, tokenSnap, statsSnap, serviceSnap] = await Promise.all([
        tx.get(counterRef),
        tx.get(tokenRef),
        tx.get(statsRef),
        tx.get(serviceRef),
      ]);
      if (!counterSnap.exists()) throw new Error('Counter not found.');

      if (tokenSnap.exists()) {
        const token = tokenSnap.data() as TokenRecord;
        const lockRef = doc(db, 'activeLocks', `${token.studentUid}_${token.serviceId}`);
        const lockSnap = await tx.get(lockRef);

        tx.update(tokenRef, {
          status: outcome,
          completedAt: serverTimestamp(),
        });

        if (lockSnap.exists() && lockSnap.data().tokenId === token.tokenId) {
          tx.delete(lockRef);
        }

        // Update rolling average service duration from last 20 completed tokens (min 5)
        // Only record today's (IST) completions with real duration >= 1 minute.
        if (outcome === 'completed' && statsSnap.exists()) {
          const today = getTodayDateKey();
          const durationMins = getSmartDurationToRecord(
            token,
            timestampToMillis(token.calledAt),
            Date.now(),
            today
          );
          if (durationMins !== null) {
            const stats = statsSnap.data() as QueueStatsRecord;
            const configuredAvg = serviceSnap.exists()
              ? (serviceSnap.data() as ServiceRecord).avgServiceMinutes
              : stats.avgServiceMinutes;
            const nextDurations = appendRecentServiceDuration(
              stats.recentServiceDurations,
              durationMins
            );
            const effective = getEffectiveAvgServiceMinutes(configuredAvg, nextDurations);
            tx.update(statsRef, {
              recentServiceDurations: nextDurations,
              avgServiceMinutes: effective.avgMinutes,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      tx.update(counterRef, {
        currentTokenId: null,
        currentTokenCode: null,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE);
  }
}

export async function adminUpdateWaitingToken(
  token: TokenRecord,
  outcome: 'skipped' | 'cancelled'
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const tokenRef = doc(db, 'tokens', token.tokenId);
      const statsRef = doc(db, 'queueStats', token.serviceId);
      const lockRef = doc(db, 'activeLocks', `${token.studentUid}_${token.serviceId}`);

      const [tokenSnap, statsSnap, lockSnap] = await Promise.all([
        tx.get(tokenRef),
        tx.get(statsRef),
        tx.get(lockRef),
      ]);

      if (!tokenSnap.exists()) return;
      const current = tokenSnap.data() as TokenRecord;
      if (current.status !== 'waiting') {
        throw new Error('This token is no longer waiting in the queue.');
      }

      tx.update(tokenRef, {
        status: outcome,
        completedAt: serverTimestamp(),
      });

      const today = getTodayDateKey();
      if (statsSnap.exists()) {
        const stats = statsSnap.data() as QueueStatsRecord;
        // Never mutate today's waitingNumbers when skipping/cancelling an old-date token
        if (shouldMutateWaitingNumbersForToken(current, stats, today)) {
          const updatedWaiting = removeWaitingNumber(stats.waitingNumbers, current.number);
          tx.update(statsRef, {
            waitingCount: updatedWaiting.length,
            waitingNumbers: updatedWaiting,
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (lockSnap.exists() && lockSnap.data().tokenId === current.tokenId) {
        tx.delete(lockRef);
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('no longer waiting')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE);
  }
}
