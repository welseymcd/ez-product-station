import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Printer,
  Settings,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LabelJob } from "@shared/trpc";

interface LabelQueueSidebarProps {
  jobs: LabelJob[];
  open: boolean;
  printBusyJobId: string | null;
  canPrint: boolean;
  onClose: () => void;
  onPrint: (jobId: string) => void;
  onReveal: (jobId: string) => void;
}

export function LabelQueueSidebar({
  jobs,
  open,
  printBusyJobId,
  canPrint,
  onClose,
  onPrint,
  onReveal,
}: LabelQueueSidebarProps): React.ReactElement | null {
  if (!open) {
    return null;
  }

  return (
    <aside className="fixed top-10 right-0 bottom-0 z-40 flex w-full max-w-[380px] flex-col border-l border-sidebar-border bg-sidebar text-sidebar-foreground shadow-2xl">
      <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-medium">Print Queue</h2>
          <p className="text-xs text-sidebar-muted-foreground">
            {jobs.length} {jobs.length === 1 ? "label" : "labels"} ready
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-sidebar-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={onClose}
        >
          <X />
          <span className="sr-only">Close print queue</span>
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3">
        <div className="mb-2 px-2 text-xs font-medium text-sidebar-muted-foreground">
          Labels
        </div>

        {!canPrint ? (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-3 py-2 text-xs text-sidebar-muted-foreground">
            <Settings className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Choose a printer in Settings → Printers before printing.
            </span>
          </div>
        ) : null}

        {jobs.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-sidebar-border px-6 text-center">
            <div className="mb-3 flex size-10 items-center justify-center rounded-lg bg-sidebar-accent text-sidebar-accent-foreground">
              <Printer className="size-5" />
            </div>
            <h3 className="text-sm font-medium">No labels queued</h3>
            <p className="mt-1 text-xs leading-5 text-sidebar-muted-foreground">
              Import an Etsy PDF or local label to prepare the print workflow.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="group rounded-lg border border-transparent px-2 py-2 transition-colors hover:border-sidebar-border hover:bg-sidebar-accent"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-accent text-sidebar-muted-foreground group-hover:text-sidebar-accent-foreground">
                    <FileText className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-sm font-medium">
                        {job.fileName}
                      </p>
                      <StatusBadge status={job.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-sidebar-muted-foreground">
                      {job.orderNumber ? `Order ${job.orderNumber} · ` : ""}
                      {job.source === "etsy-url" ? "Etsy" : "Local"} ·{" "}
                      {new Date(job.createdAt).toLocaleDateString()}
                    </p>
                    {job.error ? (
                      <p className="mt-1 text-xs text-destructive">
                        {job.error}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-2 ml-11 flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-sidebar-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    onClick={() => onReveal(job.id)}
                  >
                    <ExternalLink />
                    Reveal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2"
                    disabled={!canPrint || printBusyJobId === job.id}
                    onClick={() => onPrint(job.id)}
                  >
                    {printBusyJobId === job.id ? (
                      <Printer className="animate-pulse" />
                    ) : (
                      <Printer />
                    )}
                    Print
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

function StatusBadge({
  status,
}: {
  status: LabelJob["status"];
}): React.ReactElement {
  if (status === "printed") {
    return (
      <Badge variant="success" className="h-5 px-1.5 text-[10px]">
        <CheckCircle2 className="mr-1 size-3" />
        Printed
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
        Failed
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
      Ready
    </Badge>
  );
}
