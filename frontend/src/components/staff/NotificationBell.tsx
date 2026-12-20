import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, DialogTrigger, Heading, Popover } from 'react-aria-components';
import { useNavigate } from 'react-router';
import { useMarkNotificationsRead, useNotifications, type StaffNotification } from '@/api/staff';
import { Icon } from '@/components/staff/Icon';
import { desktopAlerts } from '@/features/notifications/useLiveNotifications';
import { formatDateTime } from '@/lib/format';

const focusRing =
  'outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-focus-ring';

/**
 * The bell in the top bar (BRD section 12): what needs your attention, newest first. Opening a
 * notification marks it read and goes to the case.
 */
export function NotificationBell() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const list = useNotifications();
  const markRead = useMarkNotificationsRead();
  const unread = list.data?.unread ?? 0;
  const items = list.data?.items ?? [];
  const [permission, setPermission] = useState(desktopAlerts.permission);

  const open = (item: StaffNotification, close: () => void) => {
    if (!item.read) markRead.mutate([item.id]);
    close();
    void navigate(`/app/complaints/${encodeURIComponent(item.complaintId)}`);
  };

  return (
    <DialogTrigger>
      <Button
        aria-label={
          unread > 0 ? t('notifications.openUnread', { count: unread }) : t('notifications.title')
        }
        className={`text-ink data-[hovered]:bg-ghost-hover data-[pressed]:bg-ghost-active relative inline-flex size-10 shrink-0 cursor-default items-center justify-center rounded-[var(--radius-control)] transition-colors ${focusRing}`}
      >
        <Icon name="bell" className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden
            className="bg-error absolute top-1 right-1 inline-flex min-w-5 items-center justify-center rounded-full px-1 text-xs leading-5 font-semibold text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Button>
      <Popover
        placement="bottom end"
        offset={6}
        className="border-line bg-surface w-[min(24rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border shadow-[0_12px_32px_rgba(25,33,43,0.18)]"
      >
        <Dialog aria-label={t('notifications.title')} className="outline-none">
          {({ close }) => (
            <>
              <div className="border-rule flex items-center justify-between gap-3 border-b px-4 py-3">
                <Heading slot="title" className="text-base font-bold">
                  {t('notifications.title')}
                </Heading>
                {unread > 0 && (
                  <Button
                    onPress={() => markRead.mutate(undefined)}
                    isDisabled={markRead.isPending}
                    className={`text-link cursor-default rounded text-sm underline data-[hovered]:no-underline ${focusRing}`}
                  >
                    {t('notifications.markAll')}
                  </Button>
                )}
              </div>
              {permission === 'default' && (
                <div className="border-rule flex items-center justify-between gap-3 border-b px-4 py-2">
                  <p className="text-ink-muted text-sm">{t('notifications.desktopLead')}</p>
                  <Button
                    onPress={() => void desktopAlerts.request().then(setPermission)}
                    className={`text-link shrink-0 cursor-default rounded text-sm font-semibold underline data-[hovered]:no-underline ${focusRing}`}
                  >
                    {t('notifications.desktopEnable')}
                  </Button>
                </div>
              )}
              {list.isError ? (
                <p className="text-ink-muted px-4 py-6 text-sm">{t('notifications.failed')}</p>
              ) : items.length === 0 ? (
                <p className="text-ink-muted px-4 py-6 text-sm">{t('notifications.empty')}</p>
              ) : (
                <ul className="max-h-[60vh] overflow-y-auto py-1">
                  {items.map((item) => (
                    <li key={item.id}>
                      <Button
                        onPress={() => open(item, close)}
                        className={`data-[hovered]:bg-ghost-hover flex w-full cursor-default items-start gap-3 px-4 py-2 text-left ${focusRing}`}
                      >
                        <span
                          aria-hidden
                          className={`mt-2 size-2 shrink-0 rounded-full ${item.read ? 'bg-transparent' : 'bg-link'}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm ${item.read ? '' : 'font-semibold'}`}>
                            {t(`notifications.kind.${item.kind}`, { ref: item.referenceNumber })}
                            {!item.read && (
                              <span className="sr-only"> ({t('notifications.unread')})</span>
                            )}
                          </span>
                          <span className="text-ink-muted block text-xs">
                            {formatDateTime(item.createdAt, i18n.language)}
                          </span>
                        </span>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
