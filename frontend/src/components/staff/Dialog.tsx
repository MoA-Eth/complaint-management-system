import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog as AriaDialog,
  Heading,
  Modal,
  ModalOverlay,
  type ModalOverlayProps,
} from 'react-aria-components';
import { IconButton } from './controls';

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
}: {
  title: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isDismissable?: ModalOverlayProps['isDismissable'];
  role?: 'dialog' | 'alertdialog';
}) {
  const { t } = useTranslation();
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgba(25,33,43,0.5)] p-4 sm:items-center"
    >
      <Modal className="bg-surface flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col rounded-[var(--radius-card)] shadow-[0_12px_40px_rgba(25,33,43,0.28)]">
        <AriaDialog role={role} className="flex min-h-0 flex-col text-sm outline-none">
          {({ close }) => (
            <>
              <div className="border-rule flex shrink-0 items-center justify-between gap-3 border-b py-2.5 pr-3 pl-5 sm:pl-6">
                <Heading slot="title" className="text-lg font-bold">
                  {title}
                </Heading>
                {isDismissable && (
                  <IconButton icon="close" label={t('common.close')} onPress={close} />
                )}
              </div>
              <div className="min-h-0 overflow-y-auto p-4 text-sm sm:p-5 [&_.sm\:text-lg]:text-sm [&_.sm\:text-lg]:leading-5 [&_.text-base]:text-sm [&_.text-base]:leading-5">
                {typeof children === 'function' ? children(close) : children}
              </div>
            </>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}
