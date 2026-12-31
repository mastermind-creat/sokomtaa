import { useState, useEffect, useCallback } from 'react';
import api from '@/lib/api';

/**
 * Base64url to Uint8Array converter required by VAPID
 */
function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

async function getServiceWorkerRegistration(timeoutMs = 8000): Promise<ServiceWorkerRegistration> {
    // Check for an existing registration first
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
        // Attempt to register /sw.js explicitly (helps when next-pwa auto-register is disabled or delayed)
        try {
            reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        } catch (err) {
            throw new Error(
                err instanceof Error && err.message
                    ? `Service worker failed to register: ${err.message}`
                    : 'Service worker (/sw.js) could not be registered.'
            );
        }
    }

    if (reg.active) return reg;

    // Wait for serviceWorker.ready with a timeout so the UI never hangs forever
    return await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<ServiceWorkerRegistration>((_, reject) =>
            setTimeout(() => reject(new Error('Service worker timed out. Please reload the page and try again.')), timeoutMs)
        ),
    ]);
}

export interface PushActionResult {
    success: boolean;
    error?: string;
}

export function useWebPush() {
    const [isSupported, setIsSupported] = useState(false);
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [permission, setPermission] = useState<NotificationPermission>('default');
    const [error, setError] = useState<string | null>(null);

    const checkSubscription = useCallback(async () => {
        try {
            const existing = await navigator.serviceWorker.getRegistration();
            if (!existing || !existing.active) {
                setIsSubscribed(false);
                return;
            }
            const subscription = await existing.pushManager.getSubscription();
            setIsSubscribed(!!subscription);
        } catch (err) {
            console.error('Error checking push subscription:', err);
        }
    }, []);

    useEffect(() => {
        if (
            typeof window !== 'undefined' &&
            'serviceWorker' in navigator &&
            'PushManager' in window &&
            'Notification' in window
        ) {
            setIsSupported(true);
            setPermission(Notification.permission);
            checkSubscription();
        }
    }, [checkSubscription]);

    const subscribe = useCallback(async (): Promise<PushActionResult> => {
        setError(null);

        if (!isSupported) {
            const msg = 'Push notifications are not supported by this browser or device.';
            setError(msg);
            return { success: false, error: msg };
        }

        if (typeof window !== 'undefined' && !window.isSecureContext) {
            const msg = 'Push notifications require a secure HTTPS connection.';
            setError(msg);
            return { success: false, error: msg };
        }

        try {
            // Ask for permission if not already granted
            if (Notification.permission === 'denied') {
                const msg = 'Notifications are blocked in your browser settings. Please allow notifications for this site and try again.';
                setPermission('denied');
                setError(msg);
                return { success: false, error: msg };
            }

            if (Notification.permission !== 'granted') {
                const result = await Notification.requestPermission();
                setPermission(result);
                if (result !== 'granted') {
                    const msg = result === 'denied'
                        ? 'Notifications were blocked. Enable them in your browser site settings to receive alerts.'
                        : 'Notification permission was dismissed. Tap the switch again and choose Allow.';
                    setError(msg);
                    return { success: false, error: msg };
                }
            }

            // Ensure service worker is registered and active
            const registration = await getServiceWorkerRegistration();

            // Fetch VAPID key from backend
            // Note: axios interceptor already unwraps response.data, and Laravel returns { status, public_key }
            const vapidRes: any = await api.get('/push-subscriptions/vapid-key');
            const vapidPublicKey =
                vapidRes?.public_key ??
                vapidRes?.publicKey ??
                vapidRes?.data?.public_key ??
                vapidRes?.data?.publicKey ??
                process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

            if (!vapidPublicKey) {
                const msg = 'Push notifications are not configured on the server yet (missing VAPID keys).';
                setError(msg);
                return { success: false, error: msg };
            }

            // Reuse existing subscription if present, otherwise subscribe fresh
            let subscription = await registration.pushManager.getSubscription();
            if (!subscription) {
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
                });
            }

            // Send subscription to backend
            await api.post('/push-subscriptions', subscription.toJSON());

            setIsSubscribed(true);
            setError(null);
            return { success: true };
        } catch (err: any) {
            const serverMsg = err?.message || err?.error;
            const msg = typeof serverMsg === 'string' && serverMsg.trim()
                ? serverMsg
                : 'Could not enable push notifications. Please check your browser settings and try again.';
            console.warn('Failed to subscribe to push notifications:', err);
            setError(msg);
            return { success: false, error: msg };
        }
    }, [isSupported]);

    const unsubscribe = useCallback(async (): Promise<PushActionResult> => {
        setError(null);
        if (!isSupported) return { success: false, error: 'Push notifications are not supported.' };

        try {
            const existing = await navigator.serviceWorker.getRegistration();
            const subscription = existing ? await existing.pushManager.getSubscription() : null;

            if (subscription) {
                try {
                    await api.delete('/push-subscriptions', {
                        data: { endpoint: subscription.endpoint },
                    });
                } catch (apiErr) {
                    console.warn('Failed to delete push subscription on server:', apiErr);
                }

                await subscription.unsubscribe();
            }

            setIsSubscribed(false);
            return { success: true };
        } catch (err: any) {
            const msg = err?.message || 'Could not disable push notifications.';
            console.warn('Error unsubscribing from push notifications:', err);
            setError(msg);
            return { success: false, error: msg };
        }
    }, [isSupported]);

    return {
        isSupported,
        isSubscribed,
        permission,
        error,
        subscribe,
        unsubscribe,
    };
}

