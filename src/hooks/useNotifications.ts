import { useCallback, useEffect, useRef, useState } from 'react';
import type { InAppNotification, QueueStatsRecord, TokenRecord } from '../types';
import {
  computePeopleAheadForToken,
  shouldTriggerNotification,
} from '../utils/queueLogic';
import {
  registerNotificationServiceWorker,
  showQueueBrowserNotification,
} from '../utils/notifications';

interface UseNotificationsParams {
  uid: string | undefined;
  loadingMyTokens: boolean;
  myTokens: TokenRecord[];
  activeTokens: TokenRecord[];
  queueStats: Record<string, QueueStatsRecord>;
}

export function useNotifications({
  uid,
  loadingMyTokens,
  myTokens,
  activeTokens,
  queueStats,
}: UseNotificationsParams) {
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const notifiedKeysRef = useRef<Set<string>>(new Set());
  const prevMyTokenStatusesRef = useRef<Map<string, TokenRecord['status']> | null>(null);
  const [confirmation, setConfirmation] = useState<{ id: number; text: string } | null>(null);
  const confirmationTimerRef = useRef<number | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));

  const showConfirmation = useCallback((text: string) => {
    if (confirmationTimerRef.current !== null) {
      window.clearTimeout(confirmationTimerRef.current);
    }
    setConfirmation({ id: Date.now(), text });
    confirmationTimerRef.current = window.setTimeout(() => {
      setConfirmation(null);
      confirmationTimerRef.current = null;
    }, 6000);
  }, []);

  const clearConfirmation = useCallback(() => {
    if (confirmationTimerRef.current !== null) {
      window.clearTimeout(confirmationTimerRef.current);
      confirmationTimerRef.current = null;
    }
    setConfirmation(null);
  }, []);

  useEffect(() => {
    void registerNotificationServiceWorker();
    return () => {
      if (confirmationTimerRef.current !== null) {
        window.clearTimeout(confirmationTimerRef.current);
      }
    };
  }, []);

  // Reset per-user notification tracking when signed out
  useEffect(() => {
    if (!uid) {
      notifiedKeysRef.current.clear();
      prevMyTokenStatusesRef.current = null;
      setNotifications([]);
      clearConfirmation();
    }
  }, [uid, clearConfirmation]);

  // Trigger in-app + browser notifications when <= 3 ahead or when called
  useEffect(() => {
    for (const token of activeTokens) {
      const stats = queueStats[token.serviceId];
      const peopleAhead = computePeopleAheadForToken(token, stats);
      const trigger = shouldTriggerNotification(
        token.status,
        peopleAhead,
        notifiedKeysRef.current,
        token.tokenId
      );

      if (!trigger) continue;

      notifiedKeysRef.current.add(`${token.tokenId}:${trigger}`);

      const title =
        trigger === 'called'
          ? `${token.code} is now called!`
          : `${token.code} is almost up`;
      const message =
        trigger === 'called'
          ? `Please proceed to ${token.counterName || 'the counter'} for ${token.serviceName}.`
          : peopleAhead === 0
            ? `You are next in line for ${token.serviceName}.`
            : `${peopleAhead} ${peopleAhead === 1 ? 'person' : 'people'} ahead at ${token.serviceName}.`;

      setNotifications((prev) => [
        {
          id: `${token.tokenId}:${trigger}:${Date.now()}`,
          tokenId: token.tokenId,
          tokenCode: token.code,
          serviceName: token.serviceName,
          kind: trigger,
          title,
          message,
          timestamp: Date.now(),
          read: false,
        },
        ...prev,
      ]);

      void showQueueBrowserNotification(title, message, `${token.tokenId}:${trigger}`);
    }
  }, [activeTokens, queueStats]);

  // Remove pop-ups once a token is no longer active, and remove "almost up" once called
  useEffect(() => {
    if (loadingMyTokens) return;
    const activeById = new Map(activeTokens.map((t) => [t.tokenId, t]));
    setNotifications((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.filter((n) => {
        const activeToken = activeById.get(n.tokenId);
        if (!activeToken) return false;
        if (n.kind === 'near' && activeToken.status === 'serving') return false;
        return true;
      });
      return next.length === prev.length ? prev : next;
    });
  }, [activeTokens, loadingMyTokens]);

  // Show student-facing confirmation and single vibration when a token status changes live
  useEffect(() => {
    if (!uid || loadingMyTokens) return;
    const nextMap = new Map<string, TokenRecord['status']>();
    for (const token of myTokens) {
      nextMap.set(token.tokenId, token.status);
    }

    if (prevMyTokenStatusesRef.current === null) {
      prevMyTokenStatusesRef.current = nextMap;
      return;
    }

    for (const token of myTokens) {
      const prevStatus = prevMyTokenStatusesRef.current.get(token.tokenId);
      if (prevStatus && prevStatus !== 'serving' && token.status === 'serving') {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate([180, 90, 180]);
          } catch {
            // Ignore unsupported or blocked vibration calls
          }
        }
      }
      if (prevStatus && prevStatus !== 'completed' && token.status === 'completed') {
        showConfirmation(`Token ${token.code} completed for ${token.serviceName}.`);
      }
    }

    prevMyTokenStatusesRef.current = nextMap;
  }, [uid, loadingMyTokens, myTokens, showConfirmation]);

  const handleRequestNotifications = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        void registerNotificationServiceWorker();
      }
    } catch {
      setNotificationPermission('denied');
    }
  }, []);

  const handleDismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  return {
    notifications,
    notificationPermission,
    confirmation,
    showConfirmation,
    clearConfirmation,
    handleRequestNotifications,
    handleDismissNotification,
  };
}
