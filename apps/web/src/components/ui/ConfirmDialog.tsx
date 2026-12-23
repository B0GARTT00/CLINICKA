import { Button } from './button';
import { Modal } from './Modal';
import type { ReactNode } from 'react';
import type { DialogProps } from '@mui/material/Dialog';

type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  isConfirmLoading?: boolean;
  children?: ReactNode;
  maxWidth?: DialogProps['maxWidth'];
  allowCancelWhileLoading?: boolean;
  actionsClassName?: string;
  confirmDisabled?: boolean;
};

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  isConfirmLoading = false,
  children,
  maxWidth = 'md',
  allowCancelWhileLoading = false,
  actionsClassName = 'flex items-center justify-end gap-2 px-6 py-4',
  confirmDisabled = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} maxWidth={maxWidth}>
      {children}
      <div className={actionsClassName}>
        <Button variant="secondary" onClick={onClose} disabled={isConfirmLoading && !allowCancelWhileLoading}>
          {cancelLabel}
        </Button>
        <Button variant={variant === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={isConfirmLoading} disabled={confirmDisabled}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
