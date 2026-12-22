import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";

export function useResource<T>(loader: () => Promise<T>, deps?: DependencyList) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const sequence = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const result = await loaderRef.current();
      if (request === sequence.current) setData(result);
    } catch (failure) {
      if (request === sequence.current) {
        setError(failure instanceof Error ? failure.message : "Chưa thể tải dữ liệu.");
      }
    } finally {
      if (request === sequence.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps ?? []);

  useEffect(() => {
    void reload();
    return () => {
      sequence.current++;
    };
  }, [reload]);

  return { data, error, loading, reload, setData };
}
