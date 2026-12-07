import { createContext, useContext } from 'react';

export interface PwaContextValue {
  isOffline: boolean;
  canInstall: boolean;
  triggerInstall: () => Promise<void>;
}

export const PwaContext = createContext<PwaContextValue>({
  isOffline: false,
  canInstall: false,
  triggerInstall: async () => {},
});

export function usePwa(): PwaContextValue {
  return useContext(PwaContext);
}
