import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  db,
  extractFriendlyErrorMessage,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  CounterRecord,
  HourlyStatsRecord,
  QueueStatsRecord,
  ServiceRecord,
} from '../types';

export function usePublicQueueData() {
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [counters, setCounters] = useState<CounterRecord[]>([]);
  const [queueStats, setQueueStats] = useState<Record<string, QueueStatsRecord>>({});
  const [hourlyStats, setHourlyStats] = useState<Record<string, HourlyStatsRecord>>({});
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [publicError, setPublicError] = useState<string | null>(null);

  useEffect(() => {
    let servicesReady = false;
    let countersReady = false;
    let statsReady = false;

    const finishLoading = () => {
      if (servicesReady && countersReady && statsReady) {
        setLoadingPublic(false);
      }
    };

    const unsubServices = onSnapshot(
      query(collection(db, 'services'), limit(50)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as ServiceRecord), id: d.id }))
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
        setServices(list);
        servicesReady = true;
        finishLoading();
      },
      (err) => {
        setPublicError(extractFriendlyErrorMessage(err));
        servicesReady = true;
        finishLoading();
        handleFirestoreError(err, OperationType.LIST);
      }
    );

    const unsubCounters = onSnapshot(
      query(collection(db, 'counters'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as CounterRecord), id: d.id }))
          .sort((a, b) => a.serviceCode.localeCompare(b.serviceCode) || a.number - b.number);
        setCounters(list);
        countersReady = true;
        finishLoading();
      },
      (err) => {
        setPublicError(extractFriendlyErrorMessage(err));
        countersReady = true;
        finishLoading();
        handleFirestoreError(err, OperationType.LIST);
      }
    );

    const unsubStats = onSnapshot(
      query(collection(db, 'queueStats'), limit(50)),
      (snap) => {
        const map: Record<string, QueueStatsRecord> = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data() as QueueStatsRecord;
        });
        setQueueStats(map);
        statsReady = true;
        finishLoading();
      },
      (err) => {
        setPublicError(extractFriendlyErrorMessage(err));
        statsReady = true;
        finishLoading();
        handleFirestoreError(err, OperationType.LIST);
      }
    );

    const unsubHourly = onSnapshot(
      query(collection(db, 'hourlyStats'), limit(50)),
      (snap) => {
        const map: Record<string, HourlyStatsRecord> = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data() as HourlyStatsRecord;
        });
        setHourlyStats(map);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST);
      }
    );

    return () => {
      unsubServices();
      unsubCounters();
      unsubStats();
      unsubHourly();
    };
  }, []);

  return {
    services,
    counters,
    queueStats,
    hourlyStats,
    loadingPublic,
    publicError,
  };
}
