import { useCallback, useEffect, useRef } from 'react';

/**
 * Guards against stale responses. Call `begin()` before a request; the
 * returned `isCurrent()` is false once a newer request started or the
 * component unmounted.
 */
export function useLatest(): () => () => boolean {
  const seq = useRef(0);
  useEffect(() => () => { seq.current++; }, []);
  return useCallback(() => {
    const id = ++seq.current;
    return () => id === seq.current;
  }, []);
}
