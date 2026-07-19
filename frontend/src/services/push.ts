import { getPushPublicKey, subscribeToPushNotifications } from './api';

const urlBase64ToUint8Array = (base64String: string) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
};

interface EnablePushOptions {
  requestPermission?: boolean;
}

export const enablePushNotifications = async ({ requestPermission = false }: EnablePushOptions = {}) => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { enabled: false, reason: 'unsupported' };
  }

  const { public_key: publicKey } = await getPushPublicKey();
  if (!publicKey) return { enabled: false, reason: 'missing_vapid_key' };

  const permission = Notification.permission === 'granted'
    ? 'granted'
    : requestPermission
      ? await Notification.requestPermission()
      : Notification.permission;
  if (permission !== 'granted') return { enabled: false, reason: 'permission_denied' };

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing || await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

  await subscribeToPushNotifications(subscription.toJSON());
  return { enabled: true };
};
