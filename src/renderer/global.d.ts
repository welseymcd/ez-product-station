import type { TrpcIpcRequest, TrpcIpcResponse } from "../shared/ipc";

declare global {
  interface Window {
    shippingDashboard?: {
      invokeTrpc: (request: TrpcIpcRequest) => Promise<TrpcIpcResponse>;
      onOpenPrinterSettings?: (callback: () => void) => () => void;
    };
  }
}

export {};
