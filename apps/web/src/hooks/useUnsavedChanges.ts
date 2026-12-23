import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';

export function confirmDiscard(dirty: boolean) {
  return !dirty || window.confirm('You have unsaved changes. Discard them?');
}

export function useUnsavedChanges(dirty: boolean) {
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (confirmDiscard(true)) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);
}

export function hasDraftChanges<T>(draft: T, initial: T) {
  return JSON.stringify(draft) !== JSON.stringify(initial);
}
