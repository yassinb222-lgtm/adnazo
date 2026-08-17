import { useCallback, useEffect, useState } from 'react';

/** Shared async loader for list screens — loading, error, and retry. */
export function useAsyncLoad<T>(loader: () => Promise<T>, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    loader()
      .then(setData)
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load data.');
      })
      .finally(() => setLoading(false));
  }, [loader]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, loading, error, reload };
}
