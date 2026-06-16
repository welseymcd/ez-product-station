import { useCallback, useEffect, useState } from "react";

import type { LabelPageMargins } from "@shared/trpc";

const SELECTED_PRINTER_KEY = "shipping-dashboard:selected-printer";
const COPIES_KEY = "shipping-dashboard:label-copies";
const PRINTER_PAGE_SETTINGS_KEY = "shipping-dashboard:printer-page-settings";

export interface StoredPrinterSettings {
  selectedPrinter: string;
  copies: number;
}

export interface PrinterPageSettings {
  marginsInches: LabelPageMargins;
  calibrationPdf?: {
    fileName: string;
    fileUrl: string;
    dataUrl?: string;
  };
}

const DEFAULT_PAGE_SETTINGS: PrinterPageSettings = {
  marginsInches: {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
};

export function useStoredPrinterSettings(): [
  StoredPrinterSettings,
  (settings: Partial<StoredPrinterSettings>) => void,
] {
  const [settings, setSettings] = useState<StoredPrinterSettings>(() => ({
    selectedPrinter: readString(SELECTED_PRINTER_KEY),
    copies: readCopies(),
  }));

  useEffect(() => {
    window.localStorage.setItem(SELECTED_PRINTER_KEY, settings.selectedPrinter);
    window.localStorage.setItem(COPIES_KEY, String(settings.copies));
  }, [settings]);

  const updateSettings = useCallback(
    (nextSettings: Partial<StoredPrinterSettings>): void => {
      setSettings((current) => ({ ...current, ...nextSettings }));
    },
    [],
  );

  return [settings, updateSettings];
}

export function usePrinterPageSettings(
  printerName: string,
): [PrinterPageSettings, (settings: Partial<PrinterPageSettings>) => void] {
  const [settings, setSettings] = useState<PrinterPageSettings>(() =>
    readPrinterPageSettings(printerName),
  );

  useEffect(() => {
    setSettings(readPrinterPageSettings(printerName));
  }, [printerName]);

  const updateSettings = useCallback(
    (nextSettings: Partial<PrinterPageSettings>): void => {
      setSettings((current) => {
        const updated = {
          ...current,
          ...nextSettings,
          marginsInches: {
            ...current.marginsInches,
            ...nextSettings.marginsInches,
          },
        };
        writePrinterPageSettings(printerName, updated);
        return updated;
      });
    },
    [printerName],
  );

  return [settings, updateSettings];
}

export function readPrinterPageSettings(
  printerName: string,
): PrinterPageSettings {
  if (!printerName) {
    return DEFAULT_PAGE_SETTINGS;
  }

  const storedSettings = readAllPrinterPageSettings()[printerName];
  return {
    ...DEFAULT_PAGE_SETTINGS,
    ...storedSettings,
    marginsInches: {
      ...DEFAULT_PAGE_SETTINGS.marginsInches,
      ...(storedSettings ? storedSettings.marginsInches : undefined),
    },
  };
}

function writePrinterPageSettings(
  printerName: string,
  settings: PrinterPageSettings,
): void {
  if (!printerName) {
    return;
  }

  const allSettings = readAllPrinterPageSettings();
  allSettings[printerName] = settings;
  window.localStorage.setItem(
    PRINTER_PAGE_SETTINGS_KEY,
    JSON.stringify(allSettings),
  );
}

function readAllPrinterPageSettings(): Partial<
  Record<string, PrinterPageSettings>
> {
  try {
    return JSON.parse(
      window.localStorage.getItem(PRINTER_PAGE_SETTINGS_KEY) ?? "{}",
    ) as Partial<Record<string, PrinterPageSettings>>;
  } catch {
    return {};
  }
}

function readString(key: string): string {
  return window.localStorage.getItem(key) ?? "";
}

function readCopies(): number {
  const value = Number(window.localStorage.getItem(COPIES_KEY));
  return Number.isFinite(value) && value >= 1 ? value : 1;
}
