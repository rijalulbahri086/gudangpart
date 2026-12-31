export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

type ToastListener = (item: ToastItem) => void;

const listeners = new Set<ToastListener>();
let nextId = 1;

export function showToast(message: string, variant: ToastVariant = 'info') {
  const item: ToastItem = {
    id: nextId++,
    message,
    variant,
  };
  listeners.forEach((listener) => listener(item));
}

export function subscribeToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
