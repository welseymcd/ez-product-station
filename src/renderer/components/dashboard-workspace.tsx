import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Download,
  FolderOpen,
  Loader2,
  RotateCw,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { LabelQueueSidebar } from "@/components/label-queue-sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  readPrinterPageSettings,
  useStoredPrinterSettings,
} from "@/lib/printer-settings-state";
import { isDesktopBridgeAvailable, trpc } from "@/lib/trpc";
import type { LabelJob } from "@shared/trpc";

const DEFAULT_ETSY_URL = "https://www.etsy.com/";
const ETSY_SHOP_DASHBOARD_URL =
  "https://www.etsy.com/your/shops/me/dashboard?ref=hdr-mcpa";
const LAST_ETSY_URL_KEY = "shipping-dashboard:last-etsy-url";

type BrowserWebview = HTMLElement & {
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  goBack: () => void;
  goForward: () => void;
  loadURL: (url: string) => void;
  reload: () => void;
  executeJavaScript: <T = unknown>(code: string) => Promise<T>;
};

export function DashboardWorkspace({
  hidden = false,
}: {
  hidden?: boolean;
}): React.ReactElement {
  const [jobs, setJobs] = useState<LabelJob[]>([]);
  const [etsyUrl, setEtsyUrl] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [busy, setBusy] = useState<string | null>("refresh");
  const [error, setError] = useState<string | null>(null);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isIntakeOpen, setIsIntakeOpen] = useState(false);
  const [{ selectedPrinter, copies }] = useStoredPrinterSettings();
  const hasDesktopBridge = isDesktopBridgeAvailable();

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    const openIntake = (): void => setIsIntakeOpen(true);
    const toggleQueue = (): void => setIsQueueOpen((current) => !current);
    window.addEventListener("shipping-dashboard:open-intake", openIntake);
    window.addEventListener("shipping-dashboard:toggle-queue", toggleQueue);
    return () => {
      window.removeEventListener("shipping-dashboard:open-intake", openIntake);
      window.removeEventListener(
        "shipping-dashboard:toggle-queue",
        toggleQueue,
      );
    };
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("shipping-dashboard:queue-state", {
        detail: isQueueOpen,
      }),
    );
  }, [isQueueOpen]);

  useEffect(() => {
    const badge = document.getElementById("queue-count-badge");
    if (badge) {
      badge.textContent = String(jobs.length);
    }
  }, [jobs.length]);

  async function refresh(): Promise<void> {
    if (!hasDesktopBridge) {
      setBusy(null);
      setError(
        "Desktop bridge unavailable. Use the launched Electron window for label and printer actions.",
      );
      return;
    }

    setBusy("refresh");
    setError(null);
    try {
      setJobs(await trpc.labels.list.query());
    } catch (caught) {
      setError(toMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function importEtsyPdf(): Promise<void> {
    setBusy("download");
    setError(null);
    try {
      const job = await trpc.labels.importFromEtsyUrl.mutate({
        url: etsyUrl,
        orderNumber: orderNumber || undefined,
      });
      setJobs((current) => [job, ...current]);
      setEtsyUrl("");
      setOrderNumber("");
      setIsIntakeOpen(false);
      setIsQueueOpen(true);
    } catch (caught) {
      setError(toMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function importLocalPdf(): Promise<void> {
    setBusy("local");
    setError(null);
    try {
      const job = await trpc.labels.importLocalPdf.mutate();
      if (job) {
        setJobs((current) => [job, ...current]);
        setIsIntakeOpen(false);
        setIsQueueOpen(true);
      }
    } catch (caught) {
      setError(toMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function printJob(jobId: string): Promise<void> {
    if (!selectedPrinter) {
      setError("Choose a printer in Settings → Printers before printing.");
      return;
    }

    setBusy(`print:${jobId}`);
    setError(null);
    try {
      const updated = await trpc.printers.printLabel.mutate({
        jobId,
        settings: {
          printerName: selectedPrinter,
          copies,
          silent: true,
          marginsInches: readPrinterPageSettings(selectedPrinter).marginsInches,
        },
      });
      setJobs((current) =>
        current.map((job) => (job.id === updated.id ? updated : job)),
      );
    } catch (caught) {
      setError(toMessage(caught));
      void refresh();
    } finally {
      setBusy(null);
    }
  }

  async function revealJob(jobId: string): Promise<void> {
    setError(null);
    try {
      await trpc.labels.reveal.mutate({ id: jobId });
    } catch (caught) {
      setError(toMessage(caught));
    }
  }

  return (
    <main
      className="relative h-[calc(100vh-2.5rem)] overflow-hidden bg-shell"
      hidden={hidden}
    >
      <EtsyBrowser />

      {isIntakeOpen ? (
        <PdfIntakePanel
          busy={busy}
          etsyUrl={etsyUrl}
          orderNumber={orderNumber}
          onClose={() => setIsIntakeOpen(false)}
          onEtsyUrlChange={setEtsyUrl}
          onImportEtsyPdf={() => void importEtsyPdf()}
          onImportLocalPdf={() => void importLocalPdf()}
          onOrderNumberChange={setOrderNumber}
        />
      ) : null}

      {error ? (
        <div className="absolute bottom-4 left-4 z-30 flex max-w-xl items-start gap-3 rounded-lg border border-destructive/30 bg-background p-4 text-sm text-destructive shadow-xl">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{error}</p>
        </div>
      ) : null}

      <LabelQueueSidebar
        jobs={jobs}
        open={isQueueOpen}
        printBusyJobId={busy?.startsWith("print:") ? busy.slice(6) : null}
        canPrint={Boolean(selectedPrinter)}
        onClose={() => setIsQueueOpen(false)}
        onPrint={(jobId) => void printJob(jobId)}
        onReveal={(jobId) => void revealJob(jobId)}
      />
    </main>
  );
}

function PdfIntakePanel({
  busy,
  etsyUrl,
  orderNumber,
  onClose,
  onEtsyUrlChange,
  onImportEtsyPdf,
  onImportLocalPdf,
  onOrderNumberChange,
}: {
  busy: string | null;
  etsyUrl: string;
  orderNumber: string;
  onClose: () => void;
  onEtsyUrlChange: (value: string) => void;
  onImportEtsyPdf: () => void;
  onImportLocalPdf: () => void;
  onOrderNumberChange: (value: string) => void;
}): React.ReactElement {
  return (
    <aside className="absolute left-4 top-4 z-20 w-96 rounded-xl border bg-background p-4 shadow-2xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">PDF Intake</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add an Etsy label PDF to the local queue.
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <X />
          <span className="sr-only">Close PDF intake</span>
        </Button>
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="etsy-url">Etsy PDF URL</Label>
          <Input
            id="etsy-url"
            value={etsyUrl}
            onChange={(event) => onEtsyUrlChange(event.target.value)}
            placeholder="https://..."
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="order-number">Order number</Label>
          <Input
            id="order-number"
            value={orderNumber}
            onChange={(event) => onOrderNumberChange(event.target.value)}
            placeholder="Optional"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            disabled={!etsyUrl || busy === "download"}
            onClick={onImportEtsyPdf}
          >
            {busy === "download" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Download />
            )}
            Download
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy === "local"}
            onClick={onImportLocalPdf}
          >
            {busy === "local" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <FolderOpen />
            )}
            Local PDF
          </Button>
        </div>
      </div>
    </aside>
  );
}

function EtsyBrowser(): React.ReactElement {
  const [initialUrl] = useState(readLastEtsyUrl);
  const browserContainerRef = useRef<HTMLDivElement | null>(null);
  const browserRef = useRef<BrowserWebview | null>(null);
  const [address, setAddress] = useState(initialUrl);
  const [currentUrl, setCurrentUrl] = useState(initialUrl);
  const [isLoading, setIsLoading] = useState(true);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const shouldOpenShopDashboardRef = useRef(initialUrl === DEFAULT_ETSY_URL);
  const signInCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    const container = browserContainerRef.current;

    if (!container) {
      return undefined;
    }

    const webview = document.createElement("webview") as BrowserWebview;
    browserRef.current = webview;
    webview.setAttribute("src", initialUrl);
    webview.setAttribute("partition", "persist:shipping-dashboard-etsy");
    webview.setAttribute("allowpopups", "true");
    webview.className = "h-full w-full bg-white";

    const syncNavigationState = (): void => {
      setCanGoBack(webview.canGoBack());
      setCanGoForward(webview.canGoForward());
    };
    const handleNavigate = (event: Event): void => {
      const nextUrl = (event as Event & { url?: string }).url;
      if (nextUrl) {
        window.localStorage.setItem(LAST_ETSY_URL_KEY, nextUrl);
        setCurrentUrl(nextUrl);
        setAddress(nextUrl);
      }
      syncNavigationState();
    };
    const handleStartLoading = (): void => setIsLoading(true);
    const handleStopLoading = (): void => {
      setIsLoading(false);
      syncNavigationState();

      if (shouldOpenShopDashboardRef.current) {
        shouldOpenShopDashboardRef.current = false;
        if (signInCheckTimerRef.current) {
          clearTimeout(signInCheckTimerRef.current);
        }
        signInCheckTimerRef.current = setTimeout(() => {
          void openShopDashboardIfSignedIn(webview);
          signInCheckTimerRef.current = null;
        }, 900);
      }
    };

    webview.addEventListener("did-navigate", handleNavigate);
    webview.addEventListener("did-navigate-in-page", handleNavigate);
    webview.addEventListener("did-start-loading", handleStartLoading);
    webview.addEventListener("did-stop-loading", handleStopLoading);
    container.appendChild(webview);

    return () => {
      webview.removeEventListener("did-navigate", handleNavigate);
      webview.removeEventListener("did-navigate-in-page", handleNavigate);
      webview.removeEventListener("did-start-loading", handleStartLoading);
      webview.removeEventListener("did-stop-loading", handleStopLoading);
      if (signInCheckTimerRef.current) {
        clearTimeout(signInCheckTimerRef.current);
        signInCheckTimerRef.current = null;
      }
      webview.remove();
      browserRef.current = null;
    };
  }, [initialUrl]);

  function navigateToAddress(): void {
    const nextUrl = normalizeBrowserUrl(address);
    window.localStorage.setItem(LAST_ETSY_URL_KEY, nextUrl);
    setAddress(nextUrl);
    setCurrentUrl(nextUrl);
    browserRef.current?.loadURL(nextUrl);
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-white/10 bg-[#181818] px-3 text-white">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-zinc-300 hover:bg-white/10 hover:text-white"
          disabled={!canGoBack}
          onClick={() => browserRef.current?.goBack()}
          aria-label="Back"
        >
          <ArrowLeft />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-zinc-300 hover:bg-white/10 hover:text-white"
          disabled={!canGoForward}
          onClick={() => browserRef.current?.goForward()}
          aria-label="Forward"
        >
          <ArrowRight />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-zinc-300 hover:bg-white/10 hover:text-white"
          onClick={() => browserRef.current?.reload()}
          aria-label="Reload"
        >
          {isLoading ? <Loader2 className="animate-spin" /> : <RotateCw />}
        </Button>

        <form
          className="flex min-w-0 flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            navigateToAddress();
          }}
        >
          <Input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            aria-label="Browser address"
            className="h-8 rounded-full border-zinc-700 bg-zinc-950 px-4 text-sm text-zinc-200 shadow-inner focus-visible:ring-1"
          />
        </form>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={browserContainerRef} className="absolute inset-0" />
        <div className="pointer-events-none absolute bottom-2 left-3 max-w-[80%] truncate rounded-full bg-black/60 px-3 py-1 text-xs text-white opacity-70">
          {currentUrl}
        </div>
      </div>
    </div>
  );
}

async function openShopDashboardIfSignedIn(
  webview: BrowserWebview,
): Promise<void> {
  const hasSignInButton = await webview.executeJavaScript<boolean>(`
    (() => {
      const candidates = Array.from(document.querySelectorAll('button, a'));
      return candidates.some((element) => {
        const text = (element.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
        const ariaLabel = (element.getAttribute('aria-label') || '').toLowerCase();
        const href = (element.getAttribute('href') || '').toLowerCase();
        const className = (element.getAttribute('class') || '').toLowerCase();

        if (text !== 'sign in' && ariaLabel !== 'sign in') {
          return false;
        }

        return (
          className.includes('sign') ||
          className.includes('login') ||
          href.includes('signin') ||
          href.includes('login') ||
          element.matches('button')
        );
      });
    })();
  `);

  if (!hasSignInButton) {
    window.localStorage.setItem(LAST_ETSY_URL_KEY, ETSY_SHOP_DASHBOARD_URL);
    setTimeout(() => webview.loadURL(ETSY_SHOP_DASHBOARD_URL), 0);
  }
}

function readLastEtsyUrl(): string {
  return window.localStorage.getItem(LAST_ETSY_URL_KEY) ?? DEFAULT_ETSY_URL;
}

function normalizeBrowserUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return DEFAULT_ETSY_URL;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

function toMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}
