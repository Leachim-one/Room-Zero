import { useEffect } from 'react';
import { disableKeepAwake, enableKeepAwake } from '@/native/keepAwake';

export function useKeepAwakeGuard(active: boolean, tag = 'roomzero-active-session') {
  useEffect(() => {
    if (!active) {
      disableKeepAwake(tag);
      return undefined;
    }
    void enableKeepAwake(tag);
    return () => {
      disableKeepAwake(tag);
    };
  }, [active, tag]);
}
