import { AlertDialog } from 'flet-box';

export const confirmDeleteFile = (entry, onConfirm) => {
  const dialog = AlertDialog({
    title: '¿Eliminar archivo?',
    message: `Se eliminará "${entry.title || 'este archivo'}" de la biblioteca y del teléfono. Esta acción no se puede deshacer.`,
    confirmText: 'Eliminar archivo',
    cancelText: 'Cancelar',
    variant: 'danger',
    onConfirm,
  });
  dialog.open();
};
