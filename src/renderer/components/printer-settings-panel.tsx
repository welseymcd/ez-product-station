import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  Bluetooth,
  Loader2,
  RefreshCcw,
  Settings,
  Usb,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useStoredPrinterSettings } from "@/lib/printer-settings-state";
import { isDesktopBridgeAvailable, trpc } from "@/lib/trpc";
import type { BluetoothDevice, PrinterInfo } from "@shared/trpc";

export function PrinterSettingsPanel(): React.ReactElement {
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [bluetoothDevices, setBluetoothDevices] = useState<BluetoothDevice[]>(
    [],
  );
  const [connectionMode, setConnectionMode] = useState<"usb" | "bluetooth">(
    "usb",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [{ selectedPrinter, copies }, updatePrinterSettings] =
    useStoredPrinterSettings();
  const hasDesktopBridge = isDesktopBridgeAvailable();

  const knaonPrinter = useMemo(
    () => printers.find((printer) => printer.isKnaonCandidate),
    [printers],
  );
  const knaonBluetoothDevice = useMemo(
    () => bluetoothDevices.find((device) => device.isKnaonCandidate),
    [bluetoothDevices],
  );

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    if (!selectedPrinter && knaonPrinter) {
      updatePrinterSettings({ selectedPrinter: knaonPrinter.name });
    }
  }, [knaonPrinter, selectedPrinter, updatePrinterSettings]);

  async function refresh(): Promise<void> {
    if (!hasDesktopBridge) {
      setBusy(false);
      setError(
        "Desktop bridge unavailable. Use the launched Electron window for USB and Bluetooth printer detection.",
      );
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const [nextPrinters, nextBluetoothDevices] = await Promise.all([
        trpc.printers.list.query(),
        trpc.printers.listBluetooth.query(),
      ]);
      setPrinters(nextPrinters);
      setBluetoothDevices(nextBluetoothDevices);

      const bluetoothMatch = nextBluetoothDevices.find(
        (device) => device.isKnaonCandidate,
      );
      const preferred = nextPrinters.find(
        (printer) => printer.isKnaonCandidate || printer.isDefault,
      );

      if (nextPrinters.some((printer) => printer.isKnaonCandidate)) {
        setConnectionMode("usb");
      } else if (bluetoothMatch) {
        setConnectionMode("bluetooth");
      }

      if (!selectedPrinter) {
        if (preferred) {
          updatePrinterSettings({ selectedPrinter: preferred.name });
        } else if (nextPrinters.length > 0) {
          updatePrinterSettings({ selectedPrinter: nextPrinters[0].name });
        }
      }
    } catch (caught) {
      setError(toMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle>Printer Settings</CardTitle>
              <CardDescription>
                Configure the label printer used by the print queue.
              </CardDescription>
            </div>
            {knaonPrinter ? (
              <Badge variant="success">USB ready</Badge>
            ) : knaonBluetoothDevice ? (
              <Badge variant="warning">Bluetooth found</Badge>
            ) : (
              <Badge variant="warning">Not found</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={connectionMode === "usb" ? "default" : "outline"}
              onClick={() => setConnectionMode("usb")}
            >
              <Usb />
              USB
            </Button>
            <Button
              type="button"
              variant={connectionMode === "bluetooth" ? "default" : "outline"}
              onClick={() => setConnectionMode("bluetooth")}
            >
              <Bluetooth />
              Bluetooth
            </Button>
          </div>

          {connectionMode === "usb" ? (
            <div className="space-y-2">
              <Label htmlFor="printer">USB / system printer</Label>
              <Select
                id="printer"
                value={selectedPrinter}
                onChange={(event) =>
                  updatePrinterSettings({ selectedPrinter: event.target.value })
                }
              >
                <option value="">Choose printer</option>
                {printers.map((printer) => (
                  <option key={printer.name} value={printer.name}>
                    {printer.displayName}
                    {printer.isKnaonCandidate ? " - Kaonan/KNAON match" : ""}
                  </option>
                ))}
              </Select>
              {selectedPrinter ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  asChild
                >
                  <Link
                    to="/settings/printers/$printerName"
                    params={{ printerName: selectedPrinter }}
                  >
                    <Settings />
                    Configure selected printer page
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <BluetoothStatus devices={bluetoothDevices} />
          )}

          <div className="space-y-2">
            <Label htmlFor="copies">Copies</Label>
            <Input
              id="copies"
              type="number"
              min={1}
              max={25}
              value={copies}
              onChange={(event) =>
                updatePrinterSettings({ copies: Number(event.target.value) })
              }
            />
          </div>

          <Button
            type="button"
            variant="secondary"
            className="w-full"
            disabled={busy}
            onClick={() => void refresh()}
          >
            {busy ? <Loader2 className="animate-spin" /> : <RefreshCcw />}
            Refresh USB & Bluetooth
          </Button>

          {error ? (
            <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>{error}</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function BluetoothStatus({
  devices,
}: {
  devices: BluetoothDevice[];
}): React.ReactElement {
  const printerDevices = devices.filter(
    (device) => device.isPrinter || device.isKnaonCandidate,
  );

  if (printerDevices.length === 0) {
    return (
      <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        No Bluetooth label printer is visible. Turn the printer on, pair it in
        macOS Bluetooth, then refresh.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label>Bluetooth devices</Label>
      <div className="space-y-2">
        {printerDevices.map((device) => (
          <div
            key={`${device.name}-${device.address ?? "unknown"}`}
            className="rounded-md border bg-background p-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{device.name}</p>
                <p className="text-xs text-muted-foreground">
                  {device.type ?? "Bluetooth device"}
                  {device.rssi ? ` · RSSI ${device.rssi}` : ""}
                </p>
              </div>
              <Badge variant={device.isConnected ? "success" : "warning"}>
                {device.isConnected ? "Connected" : "Paired / nearby"}
              </Badge>
            </div>
            {device.isKnaonCandidate ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Found a Kaonan/KNAON match. Printing is available once macOS
                also exposes it as a printer in the USB/system printer list.
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}
