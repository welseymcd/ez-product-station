import { createContext, useContext, useMemo, useState } from "react";

export interface BrowserControlsState {
  address: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  goBack: () => void;
  goForward: () => void;
  goHome: () => void;
  navigate: (url: string) => void;
  reload: () => void;
}

type BrowserControlsContextValue = {
  controls: BrowserControlsState | null;
  setControls: (controls: BrowserControlsState | null) => void;
};

const BrowserControlsContext =
  createContext<BrowserControlsContextValue | null>(null);

export function BrowserControlsProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [controls, setControls] = useState<BrowserControlsState | null>(null);
  const value = useMemo(() => ({ controls, setControls }), [controls]);

  return (
    <BrowserControlsContext.Provider value={value}>
      {children}
    </BrowserControlsContext.Provider>
  );
}

export function useBrowserControls(): BrowserControlsContextValue {
  const context = useContext(BrowserControlsContext);
  if (!context) {
    throw new Error(
      "useBrowserControls must be used inside BrowserControlsProvider",
    );
  }
  return context;
}
