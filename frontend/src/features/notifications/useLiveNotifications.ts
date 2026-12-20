import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ME_KEY } from '@/api/auth';
import { NOTIFICATION_KINDS, type StaffNotification } from '@/api/staff';
import { toast } from '@/components/staff/Toasts';
import { isRecord } from '@/lib/guards';

function parse(data: unknown): StaffNotification | null {
  if (typeof data !== 'string') return null;
  try {
    const value: unknown = JSON.parse(data);
    if (
      isRecord(value) &&
      typeof value.id === 'string' &&
      typeof value.complaintId === 'string' &&
      typeof value.referenceNumber === 'string' &&
      typeof value.createdAt === 'string' &&
      (NOTIFICATION_KINDS as readonly unknown[]).includes(value.kind)
    ) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- checked field by field above
      return value as unknown as StaffNotification;
    }
  } catch {
    // Not ours; ignore it.
  }
  return null;
}

/** Whether the browser can show desktop alerts, and whether this person allowed them. */
export const desktopAlerts = {
  supported: () => typeof window !== 'undefined' && 'Notification' in window,
  permission: (): NotificationPermission =>
    desktopAlerts.supported() ? Notification.permission : 'denied',
  request: (): Promise<NotificationPermission> =>
    desktopAlerts.supported() ? Notification.requestPermission() : Promise.resolve('denied'),
};

/**
 * Live notifications (BRD section 12): new ones pop up as they happen, the bell and counts
 * refresh, and while the tab is in the background a desktop alert is shown if allowed.
 * Place once, in the staff layout.
 */
export function useLiveNotifications(enabled: boolean) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return () => {};
    const source = new EventSource('/api/staff/notifications/stream');

    const onNotification = (event: MessageEvent) => {
      const item = parse(event.data);
      if (!item) return;
      void client.invalidateQueries({ queryKey: ['staff', 'notifications'] });
      // Lists and counts change too; an open case is not fetched again (each fetch is audited).
      void client.invalidateQueries({
        predicate: (query) => query.queryKey[0] === 'staff' && query.queryKey[1] === 'complaints',
      });
      const message = t(`notifications.kind.${item.kind}`, { ref: item.referenceNumber });
      const to = `/app/complaints/${encodeURIComponent(item.complaintId)}`;
      toast.info(message, { label: t('notifications.openCase'), to });

      if (document.visibilityState === 'hidden' && desktopAlerts.permission() === 'granted') {
        const alert = new Notification(t('notifications.desktopTitle'), {
          body: message,
          tag: item.id,
        });
        alert.onclick = () => {
          window.focus();
          void navigate(to);
          alert.close();
        };
      }
    };

    // A stream that cannot reconnect usually means the session ended: check, so the app can
    // send the person to the sign-in page.
    const onError = () => {
      if (source.readyState === EventSource.CLOSED) {
        void client.invalidateQueries({ queryKey: ME_KEY });
      }
    };

    source.addEventListener('notification', onNotification);
    source.addEventListener('error', onError);
    return () => {
      source.removeEventListener('notification', onNotification);
      source.removeEventListener('error', onError);
      source.close();
    };
  }, [enabled, client, navigate, t]);
}
