import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from './auth';

export function useResource<T>(path: string | null) {
  const { request, session } = useAuth();
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState<string | null>(null);
  const version = useRef(0);
  const refresh = useCallback(async () => {
    if (!path) return;
    const id = ++version.current;
    setLoading(true);
    setError(null);
    try {
      const next = await request<T>(path);
      if (id === version.current) setData(next);
    } catch (failure) {
      if (id === version.current)
        setError(failure instanceof Error ? failure.message : 'Unable to load records.');
    } finally {
      if (id === version.current) setLoading(false);
    }
  }, [path, request]);
  useEffect(() => {
    setData(undefined);
    setError(null);
    setLoading(Boolean(path));
    return () => {
      version.current++;
    };
  }, [path, session?.user.id]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
      return () => {
        version.current++;
      };
    }, [refresh]),
  );
  return { data, loading, error, refresh };
}
