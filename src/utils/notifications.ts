let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function showQueueBrowserNotification(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false;
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registration = (await registerNotificationServiceWorker()) ?? (await navigator.serviceWorker.ready);
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, {
          body,
          tag,
          data: { url: '/' },
        });
        return true;
      }
    } catch {
      // Fall through to legacy Notification API if available
    }
  }

  try {
    new Notification(title, { body, tag });
    return true;
  } catch {
    return false;
  }
}
