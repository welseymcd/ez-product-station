import { contextBridge, ipcRenderer } from "electron";

import type { TrpcIpcRequest, TrpcIpcResponse } from "../shared/ipc";
import { OPEN_PRINTER_SETTINGS_CHANNEL, TRPC_IPC_CHANNEL } from "../shared/ipc";

contextBridge.exposeInMainWorld("shippingDashboard", {
  invokeTrpc: (request: TrpcIpcRequest): Promise<TrpcIpcResponse> =>
    ipcRenderer.invoke(TRPC_IPC_CHANNEL, request) as Promise<TrpcIpcResponse>,
  onOpenPrinterSettings: (callback: () => void): (() => void) => {
    const listener = (): void => callback();
    ipcRenderer.on(OPEN_PRINTER_SETTINGS_CHANNEL, listener);
    return () =>
      ipcRenderer.removeListener(OPEN_PRINTER_SETTINGS_CHANNEL, listener);
  },
});
