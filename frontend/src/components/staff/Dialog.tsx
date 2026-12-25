import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CompactFieldsContext } from '@/components/ui/fieldSize';
import {
  Dialog as AriaDialog,
  Heading,
  Modal,
  ModalOverlay,
  type ModalOverlayProps,
} from 'react-aria-components';
import { IconButton } from './controls';

/**
 * A dialog's buttons. They stay pinned to the bottom of the dialog while its content scrolls, so
 * the main action is always in view. Put it last in the dialog's content (or last in its form).
 */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="dialog-actions bg-surface border-rule sticky bottom-0 z-10 -mx-[var(--dlg-pad)] mt-2 flex flex-wrap items-center justify-end gap-2 border-t px-[var(--dlg-pad)] pt-3 pb-[var(--dlg-pad)]">
      {children}
    </div>
  );
}

/**
 * A modal dialog: traps focus, closes with Escape, and returns focus to whatever opened it.
 * `isDismissable` is off for dialogs that show a one-time secret, so a stray click cannot lose it;
 * those also have no close (✕) button, only the dialog's own actions.
 */
export function Dialog({
  title,
  children,
  isOpen,
  onOpenChange,
  isDismissable = true,
  role = 'dialog',
  compact = false,
  size = 'default',
}: {
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isDismissable?: ModalOverlayProps['isDismissable'];
  role?: 'dialog' | 'alertdialog';
  compact?: boolean;
  size?: 'default' | 'wide';
}) {
  const { t } = useTranslation();
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(25,33,43,0.5)] p-4 sm:p-6"
    >
      {/* Never taller than the window: the title bar stays put and the content scrolls. */}
      <Modal
        className={`bg-surface flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-[var(--radius-card)] shadow-[0_12px_40px_rgba(25,33,43,0.28)] ${size === 'wide' ? 'max-w-3xl' : 'max-w-xl'}`}
      >
        <AriaDialog role={role} className="flex min-h-0 flex-1 flex-col outline-none">
          {({ close }) => (
            <>
              <div
                className={`border-rule flex shrink-0 items-center justify-between gap-3 border-b ${compact ? 'py-2 pr-2 pl-4 sm:pl-5' : 'py-3 pr-3 pl-5 sm:pl-6'}`}
              >
                <Heading slot="title" className={`${compact ? 'text-lg' : 'text-xl'} font-bold`}>
                  {title}
                </Heading>
                {isDismissable && (
                  <IconButton
                    icon="close"
                    label={t('common.close')}
                    onPress={close}
                    className={compact ? '!size-9' : ''}
                  />
                )}
              </div>
              <div
                className={`min-h-0 overflow-y-auto p-[var(--dlg-pad)] has-[.dialog-actions]:pb-0 ${compact ? 'text-sm [--dlg-pad:1rem] sm:[--dlg-pad:1.25rem]' : '[--dlg-pad:1.25rem] sm:[--dlg-pad:1.5rem]'}`}
              >
                <CompactFieldsContext value={compact}>
                  {typeof children === 'function' ? children(close) : children}
                </CompactFieldsContext>
              </div>
            </>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}
