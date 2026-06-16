import {
  createRootRoute,
  Outlet,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { Home, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { DashboardWorkspace } from "@/components/dashboard-workspace";
import { Button } from "@/components/ui/button";

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout(): React.ReactElement {
  const router = useRouter();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isSidebarTooltipVisible, setIsSidebarTooltipVisible] = useState(false);
  const sidebarTooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    return window.shippingDashboard?.onOpenPrinterSettings?.(() => {
      void router.navigate({ to: "/settings/printers" });
    });
  }, [router]);

  useEffect(() => {
    const updateQueueState = (event: Event): void => {
      setIsQueueOpen(Boolean((event as CustomEvent<boolean>).detail));
    };
    window.addEventListener("shipping-dashboard:queue-state", updateQueueState);
    return () => {
      window.removeEventListener(
        "shipping-dashboard:queue-state",
        updateQueueState,
      );
    };
  }, []);

  useEffect(() => {
    return () => clearSidebarTooltipTimer();
  }, []);

  function clearSidebarTooltipTimer(): void {
    if (sidebarTooltipTimerRef.current) {
      clearTimeout(sidebarTooltipTimerRef.current);
      sidebarTooltipTimerRef.current = null;
    }
  }

  function startSidebarTooltipTimer(): void {
    clearSidebarTooltipTimer();
    sidebarTooltipTimerRef.current = setTimeout(() => {
      setIsSidebarTooltipVisible(true);
      sidebarTooltipTimerRef.current = null;
    }, 1050);
  }

  function resetSidebarTooltipTimer(): void {
    setIsSidebarTooltipVisible(false);
    startSidebarTooltipTimer();
  }

  function hideSidebarTooltip(): void {
    clearSidebarTooltipTimer();
    setIsSidebarTooltipVisible(false);
  }

  return (
    <div className="h-screen overflow-hidden bg-shell text-foreground">
      <header className="app-drag-region flex h-10 shrink-0 items-center justify-between border-b border-white/10 bg-[#181818] pr-3 pl-24 text-white shadow-[inset_0_-1px_0_rgb(255_255_255/0.04)]">
        <div className="app-no-drag flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="group relative size-8 rounded-lg bg-transparent text-zinc-300 hover:bg-white/10 hover:text-white"
            onClick={() => void router.navigate({ to: "/" })}
            aria-label="Home"
          >
            <Home />
            <span className="pointer-events-none absolute top-full left-0 z-50 mt-2 rounded-md border border-white/10 bg-[#2a2a2a] px-3 py-1.5 text-sm whitespace-nowrap text-zinc-100 opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
              Home
            </span>
          </Button>
          <div className="h-5 w-px bg-white/10" />
        </div>

        <div className="app-no-drag flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            id="queue-count-badge"
            className="h-8 min-w-8 rounded-lg bg-transparent px-2 text-sm font-semibold tabular-nums text-zinc-100 hover:bg-white/10 hover:text-white"
            aria-label="Queued labels count"
          >
            0
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="relative size-8 rounded-lg bg-transparent text-zinc-300 hover:bg-white/10 hover:text-white"
            onMouseEnter={startSidebarTooltipTimer}
            onMouseLeave={hideSidebarTooltip}
            onFocus={startSidebarTooltipTimer}
            onBlur={hideSidebarTooltip}
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("shipping-dashboard:toggle-queue"),
              );
              resetSidebarTooltipTimer();
            }}
            aria-label={isQueueOpen ? "Close sidebar" : "Open sidebar"}
          >
            {isQueueOpen ? <PanelRightClose /> : <PanelRightOpen />}
            <span
              className={`pointer-events-none absolute top-full right-0 z-50 mt-2 rounded-md border border-white/10 bg-[#2a2a2a] px-3 py-1.5 text-xs whitespace-nowrap text-zinc-400 shadow-xl transition-opacity duration-150 ${
                isSidebarTooltipVisible ? "opacity-100" : "opacity-0"
              }`}
            >
              {isQueueOpen ? "Close sidebar" : "Open sidebar"}
            </span>
          </Button>
        </div>
      </header>
      <DashboardWorkspace hidden={pathname !== "/"} />
      {pathname === "/" ? null : <Outlet />}
    </div>
  );
}
