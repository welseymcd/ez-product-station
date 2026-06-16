import type { TRPCLink } from "@trpc/client";
import { TRPCClientError, createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";

import type { AppRouter } from "../../shared/trpc";

const ipcLink: TRPCLink<AppRouter> = () => {
  return ({ op }) =>
    observable((observer) => {
      if (!window.shippingDashboard) {
        observer.error(
          TRPCClientError.from(
            new Error(
              "Desktop bridge unavailable. Open Shipping Dashboard in the Electron app, not a raw file or browser tab.",
            ),
          ),
        );
        return () => undefined;
      }

      window.shippingDashboard
        .invokeTrpc({
          id: String(op.id),
          operation: {
            path: op.path,
            type: op.type,
            input: op.input,
          },
        })
        .then((response) => {
          if (!response.ok) {
            observer.error(
              TRPCClientError.from(new Error(response.error.message)),
            );
            return;
          }

          observer.next({
            result: {
              data: response.result,
            },
          });
          observer.complete();
        })
        .catch((error: unknown) => {
          observer.error(TRPCClientError.from(toError(error)));
        });

      return () => undefined;
    });
};

export const trpc = createTRPCClient<AppRouter>({
  links: [ipcLink],
});

export function isDesktopBridgeAvailable(): boolean {
  return Boolean(window.shippingDashboard);
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error("tRPC IPC request failed");
}
