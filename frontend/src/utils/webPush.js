const API_BASE = '/CustomerPulse/api';
const SW_URL = '/CustomerPulse/sw.js';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Registers the Service Worker and subscribes the current browser to Web Push
 * so native Windows desktop notifications work even when the browser tab is closed.
 */
export async function registerAndSubscribeWebPush(token) {
  if (!isWebPushSupported() || !token) return { subscribed: false, reason: 'unsupported_or_no_token' };
  if (window.Notification.permission !== 'granted') return { subscribed: false, reason: 'permission_not_granted' };

  try {
    const registration = await navigator.serviceWorker.register(SW_URL, { scope: '/CustomerPulse/' });
    await navigator.serviceWorker.ready;

    // Fetch VAPID public key from backend
    const keyRes = await fetch(`${API_BASE}/notifications/push/vapid-public-key`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!keyRes.ok) return { subscribed: false, reason: 'vapid_fetch_failed' };
    const { publicKey } = await keyRes.json();
    if (!publicKey) return { subscribed: false, reason: 'missing_public_key' };

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    // Persist subscription in backend DB for the current user
    const saveRes = await fetch(`${API_BASE}/notifications/push/subscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    });

    return { subscribed: saveRes.ok };
  } catch (err) {
    console.warn('[WebPush] Subscription failed:', err?.message || err);
    return { subscribed: false, reason: err?.message || 'error' };
  }
}

/**
 * Unsubscribes the current browser endpoint on logout so a logged-out user
 * doesn't keep receiving another user's push notifications on a shared PC.
 */
export async function unsubscribeWebPush(token) {
  if (!isWebPushSupported()) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/CustomerPulse/');
    if (!registration) return;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return;

    const endpoint = subscription.endpoint;
    await subscription.unsubscribe().catch(() => {});

    if (token && endpoint) {
      await fetch(`${API_BASE}/notifications/push/unsubscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
  } catch (err) {
    console.warn('[WebPush] Unsubscribe warning:', err?.message || err);
  }
}
