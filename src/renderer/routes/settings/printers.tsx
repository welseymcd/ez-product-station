import {
  Outlet,
  createFileRoute,
  useRouterState,
} from "@tanstack/react-router";

import { PrinterSettingsPanel } from "@/components/printer-settings-panel";

export const Route = createFileRoute("/settings/printers")({
  component: PrinterSettingsPage,
});

function PrinterSettingsPage(): React.ReactElement {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  if (pathname !== "/settings/printers") {
    return <Outlet />;
  }

  return <PrinterSettingsPanel />;
}
