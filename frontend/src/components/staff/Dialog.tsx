import type { ReactNode } from 'react';
import {
  Dialog as AriaDialog,
  Heading,
  Modal,
  ModalOverlay,
  type ModalOverlayProps,
} from 'react-aria-components';

/**
 * A modal dialog: traps focus, closes with Escape, and returns focus to whatever opened it.
 * `isDismissable` is off for dialogs that show a one-time secret, so a stray click cannot lose it.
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
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgba(11,12,12,0.55)] p-4 sm:items-center"
    >
      <Modal className="bg-surface border-ink w-full max-w-lg border-2 shadow-[0_6px_0_rgba(0,0,0,0.2)]">
        <AriaDialog role={role} className="p-5 outline-none sm:p-6">
          {({ close }) => (
            <>
              <Heading slot="title" className="mb-4 text-xl font-bold">
                {title}
              </Heading>
              {typeof children === 'function' ? children(close) : children}
            </>
          )}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}
