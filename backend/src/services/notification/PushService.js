import crypto from 'crypto';
import { createRequire } from 'module';
import { db } from '../../config/database.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

let vapidKeysCache = null;
let vapidInitPromise = null;

const VAPID_CONFIG_DOC_ID = 'web_push_vapid';
const DEFAULT_VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:noreply@nestdigital.com';

/**
 * Loads VAPID keys from environment or persists an auto-generated pair in SystemConfig.
 * Never mutates backend/.env while guaranteeing stable keys across restarts.
 */
export async function ensureVapidConfigured() {
  if (vapidKeysCache) return vapidKeysCache;
  if (vapidInitPromise) return vapidInitPromise;

  vapidInitPromise = (async () => {
    let publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
    let privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
    let subject = DEFAULT_VAPID_SUBJECT;

    if (!publicKey || !privateKey) {
      try {
        const doc = await db.collection('systemconfig').doc(VAPID_CONFIG_DOC_ID).get();
        if (doc && doc.exists) {
          const data = doc.data();
          if (data?.publicKey && data?.privateKey) {
            publicKey = data.publicKey;
            privateKey = data.privateKey;
            subject = data.subject || subject;
          }
        }
      } catch (err) {
        console.warn('[PushService] Could not read SystemConfig VAPID keys:', err.message);
      }
    }

    if (!publicKey || !privateKey) {
      const generated = webpush.generateVAPIDKeys();
      publicKey = generated.publicKey;
      privateKey = generated.privateKey;
      const nowIso = new Date().toISOString();
      try {
        await db.collection('systemconfig').doc(VAPID_CONFIG_DOC_ID).set({
          configKey: VAPID_CONFIG_DOC_ID,
          publicKey,
          privateKey,
          subject,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        console.log('🔐 [PushService] Generated & persisted Web Push VAPID keys in SystemConfig.');
      } catch (err) {
        console.warn('[PushService] Could not persist generated VAPID keys:', err.message);
      }
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidKeysCache = { publicKey, privateKey, subject };
    return vapidKeysCache;
  })().finally(() => {
    vapidInitPromise = null;
  });

  return vapidInitPromise;
}

export async function getVapidPublicKey() {
  const keys = await ensureVapidConfigured();
  return keys.publicKey;
}

function makeSubscriptionId(endpoint) {
  return 'push-' + crypto.createHash('sha256').update(String(endpoint || '')).digest('hex').slice(0, 32);
}

/**
 * Save or update a browser PushSubscription for a logged-in user.
 */
export async function savePushSubscription(userId, subscription, userAgent = '') {
  if (!userId || !subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    throw new Error('Invalid push subscription payload');
  }

  const subscriptionId = makeSubscriptionId(subscription.endpoint);
  const nowIso = new Date().toISOString();
  const record = {
    subscriptionId,
    userId,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
    userAgent: String(userAgent || '').slice(0, 300),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.collection('pushsubscriptions').doc(subscriptionId).set(record);
  return record;
}

/**
 * Remove a browser PushSubscription by endpoint (e.g., on unsubscribe or 410 Gone).
 */
export async function removePushSubscription(endpoint) {
  if (!endpoint) return;
  const subscriptionId = makeSubscriptionId(endpoint);
  try {
    await db.collection('pushsubscriptions').doc(subscriptionId).delete();
  } catch (err) {
    console.warn('[PushService] Failed to delete subscription:', err.message);
  }
}

/**
 * Resolves the target in-app URL for a notification payload.
 */
export function resolveNotificationUrl(notif = {}) {
  const type = String(notif.type || '').toLowerCase();
  const msg = String(notif.message || notif.body || '').toLowerCase();

  if ((notif.taskId || notif.relatedTaskId) && (type.includes('task') || msg.includes('task'))) {
    return '/CustomerPulse/staff-tasks';
  }
  if (notif.interactionId && (type.includes('interaction') || type.includes('task reply') || msg.includes('interaction') || msg.includes('reply'))) {
    return '/CustomerPulse/interaction-log';
  }
  if (notif.riskId || type.includes('risk') || msg.includes('risk')) {
    return '/CustomerPulse/risks';
  }
  if (notif.accountId && (type.includes('account') || msg.includes('account'))) {
    return `/CustomerPulse/accounts/${notif.accountId}`;
  }
  if (type.includes('task') || msg.includes('task')) {
    return '/CustomerPulse/staff-tasks';
  }
  if (msg.includes('interaction') || msg.includes('mail')) {
    return '/CustomerPulse/interaction-log';
  }
  return '/CustomerPulse/dashboard';
}

/**
 * Sends a Web Push notification to all active browser subscriptions of a user.
 * Non-fatal: never throws to callers so CRM mutations always succeed.
 */
export async function sendPushToUser(userId, { title, body, url, tag, notif = {} } = {}) {
  if (!userId) return { sent: 0, failed: 0 };

  try {
    await ensureVapidConfigured();
    const snap = await db.collection('pushsubscriptions').where('userId', '==', userId).get();
    const subs = snap.docs.map(d => d.data()).filter(s => s?.endpoint && s?.p256dh && s?.auth);
    if (subs.length === 0) return { sent: 0, failed: 0 };

    const targetUrl = url || resolveNotificationUrl(notif);
    const payloadStr = JSON.stringify({
      title: title || (notif.type ? `CustomerPulse — ${notif.type}` : 'CustomerPulse Notification'),
      body: body || notif.message || 'You have a new update in CustomerPulse.',
      icon: '/CustomerPulse/nest_icon.png',
      badge: '/CustomerPulse/nest_icon.png',
      tag: tag || `cp-notif-${notif.notificationId || Date.now()}`,
      url: targetUrl,
      notif: {
        notificationId: notif.notificationId || null,
        type: notif.type || null,
        taskId: notif.taskId || notif.relatedTaskId || null,
        interactionId: notif.interactionId || null,
        accountId: notif.accountId || null,
        riskId: notif.riskId || null,
      },
    });

    let sent = 0;
    let failed = 0;

    await Promise.allSettled(
      subs.map(async (sub) => {
        const pushSub = {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        };
        try {
          await webpush.sendNotification(pushSub, payloadStr, { TTL: 86400 });
          sent++;
        } catch (err) {
          failed++;
          const status = err?.statusCode;
          if (status === 404 || status === 410) {
            await removePushSubscription(sub.endpoint);
          } else {
            console.warn(`[PushService] Push delivery failed (status=${status || 'err'}):`, err?.message || err);
          }
        }
      })
    );

    return { sent, failed };
  } catch (err) {
    console.warn('[PushService] sendPushToUser warning:', err?.message || err);
    return { sent: 0, failed: 0 };
  }
}
