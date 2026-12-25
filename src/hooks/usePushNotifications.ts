import { useCallback, useEffect, useState } from 'react';
import type { VoiceLanguage } from '../types';

export type NotificationPermState = 'default' | 'granted' | 'denied' | 'unsupported';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePushNotifications(vapidPublicKey: string) {
  const [permission, setPermission] = useState<NotificationPermState>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission as NotificationPermState;
  });
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);

  const supportsPush =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  useEffect(() => {
    if (!supportsPush) return;
    setPermission(Notification.permission as NotificationPermState);

    let active = true;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((existing) => {
        if (!active) return;
        if (existing) {
          setSubscription(existing);
          setSubscribed(true);
        }
      })
      .catch(() => {
        // Ignore service worker check errors in restricted preview frames
      });

    return () => {
      active = false;
    };
  }, [supportsPush]);

  const subscribe = useCallback(async () => {
    setStatusMessage(null);
    if (!supportsPush) {
      setStatusMessage('This browser does not support Web Push notifications.');
      return false;
    }
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm as NotificationPermState);
      if (perm !== 'granted') {
        setStatusMessage(
          perm === 'denied'
            ? 'Notifications are blocked in your browser settings. Please allow them to receive background alerts.'
            : 'Notification permission was dismissed.'
        );
        return false;
      }

      if (!vapidPublicKey) {
        setStatusMessage('Push server key is still initializing. Please try again.');
        return false;
      }

      const registration = await navigator.serviceWorker.ready;
      let pushSub = await registration.pushManager.getSubscription();
      if (!pushSub) {
        pushSub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pushSub.toJSON()),
      });

      if (!res.ok) {
        throw new Error('Could not register subscription with the server.');
      }

      setSubscription(pushSub);
      setSubscribed(true);
      setStatusMessage('Subscribed to background Sehri and Iftar push alerts.');
      return true;
    } catch (err) {
      setStatusMessage((err as Error).message || 'Could not enable push notifications.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [supportsPush, vapidPublicKey]);

  const unsubscribe = useCallback(async () => {
    if (!subscription) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      });
      setSubscription(null);
      setSubscribed(false);
      setStatusMessage('Unsubscribed from background push notifications.');
    } catch (err) {
      setStatusMessage((err as Error).message || 'Could not unsubscribe.');
    } finally {
      setBusy(false);
    }
  }, [subscription]);

  const sendTestPush = useCallback(
    async (lang: VoiceLanguage) => {
      setStatusMessage(null);
      if (!subscription) {
        setStatusMessage('Please enable notifications first.');
        return false;
      }
      setBusy(true);
      try {
        const res = await fetch('/api/push/test-self', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: subscription.toJSON(), lang }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Failed to deliver test notification.');
        }
        setStatusMessage('Test push notification sent to this device.');
        return true;
      } catch (err) {
        setStatusMessage((err as Error).message || 'Test push failed.');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [subscription]
  );

  return {
    supportsPush,
    permission,
    subscribed,
    busy,
    statusMessage,
    subscribe,
    unsubscribe,
    sendTestPush,
  };
}
