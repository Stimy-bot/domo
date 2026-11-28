// libs/shared/context/src/lib/useToast.ts
import { useContext } from 'react';
import { ToastContext, type ToastContextType } from './toastContext';

function useToast(): ToastContextType {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export { useToast };
