import React, { useMemo, useRef, type ReactNode } from 'react';

export default function useModal() {
  const dialogElement = useRef<HTMLDialogElement>(null);

  // Modal as a component so it can be used with JSX: <Modal>...</Modal>
  const Modal = useMemo<
    React.FC<{ children?: ReactNode; className?: string; label?: string }>
  >(() => {
    const ModalComponent: React.FC<{
      children?: ReactNode;
      className?: string;
      label?: string;
    }> = ({ children, className, label }) => (
      <dialog ref={dialogElement} className="modal" aria-label={label}>
        <div className={[className, 'modal-box border border-base-300'].join('\x20')}>
          {children}

          <div className="modal-action">
            <form method="dialog">
              <button type="submit" tabIndex={0} className="btn shadow">
                Close
              </button>
            </form>
          </div>
        </div>
        <form method="dialog" className="modal-backdrop">
          {/* Click-outside target only; the Close button and Escape cover keyboard users. */}
          <button type="submit" tabIndex={-1} aria-hidden="true">
            close
          </button>
        </form>
      </dialog>
    );

    return ModalComponent;
  }, []);

  const OpenModal = () => {
    const dialog = dialogElement.current;
    if (!dialog) return;
    // Name the dialog after its first heading so screen readers announce it.
    const heading = dialog.querySelector('h1, h2, h3');
    if (heading && !dialog.hasAttribute('aria-label')) {
      heading.id ||= `dialog-title-${Math.random().toString(36).slice(2, 8)}`;
      dialog.setAttribute('aria-labelledby', heading.id);
    }
    dialog.showModal();
  };
  const CloseModal = () => dialogElement.current?.close();

  return {
    Modal,
    open: OpenModal,
    close: CloseModal,
    toggle: () => (dialogElement.current?.open ? CloseModal() : OpenModal()),
  };
}
