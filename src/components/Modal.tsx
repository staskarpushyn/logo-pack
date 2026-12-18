import React, { useEffect, useRef } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  ariaLabel?: string;
  overlayClassName?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

/** Accessible native `<dialog>` top-layer modal with light dismiss and background scroll containment. */
export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  labelledBy,
  ariaLabel,
  panelClassName = 'w-full max-w-md rounded-2xl border border-[#d8d4ca] bg-white p-5 shadow-xl',
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-label={!labelledBy ? ariaLabel : undefined}
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onCloseRef.current();
      }}
      onClick={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || e.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom;
        if (!inside) {
          onCloseRef.current();
        }
      }}
      className={`studio-dialog ${panelClassName}`}
    >
      {open ? children : null}
    </dialog>
  );
};
