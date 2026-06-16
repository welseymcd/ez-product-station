import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText, Loader2 } from "lucide-react";
import { useState } from "react";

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
import { usePrinterPageSettings } from "@/lib/printer-settings-state";
import { trpc } from "@/lib/trpc";
import type { LabelPageMargins } from "@shared/trpc";

export const Route = createFileRoute("/settings/printers/$printerName")({
  component: PrinterPageSettingsPage,
});

function PrinterPageSettingsPage(): React.ReactElement {
  const { printerName } = Route.useParams();
  const decodedPrinterName = decodeURIComponent(printerName);
  const [settings, updateSettings] = usePrinterPageSettings(decodedPrinterName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choosePdf(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const pdf = await trpc.printers.selectCalibrationPdf.mutate();
      if (pdf) {
        updateSettings({
          calibrationPdf: {
            fileName: pdf.fileName,
            fileUrl: pdf.fileUrl,
            dataUrl: pdf.dataUrl,
          },
        });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to open PDF");
    } finally {
      setBusy(false);
    }
  }

  function updateMargin(key: keyof LabelPageMargins, value: string): void {
    const parsed = Number(value);
    updateSettings({
      marginsInches: {
        ...settings.marginsInches,
        [key]: Number.isFinite(parsed) ? parsed : 0,
      },
    });
  }

  const contentWidth = Math.max(
    0.5,
    4 - settings.marginsInches.left - settings.marginsInches.right,
  );
  const contentHeight = Math.max(
    0.5,
    6 - settings.marginsInches.top - settings.marginsInches.bottom,
  );

  return (
    <main className="h-[calc(100vh-2.5rem)] overflow-hidden bg-background px-5 py-4">
      <div className="mx-auto grid h-full max-w-6xl gap-4 lg:grid-cols-[340px_1fr]">
        <section className="space-y-3 overflow-hidden">
          <Button type="button" variant="ghost" asChild>
            <Link to="/settings/printers">
              <ArrowLeft />
              Printer settings
            </Link>
          </Button>

          <Card className="border-0 bg-transparent shadow-none">
            <CardHeader className="p-4 pb-3">
              <CardTitle>Page Setup</CardTitle>
              <CardDescription className="line-clamp-3">
                Configure margins for {decodedPrinterName}. The label scales to
                fit inside the margins instead of being cropped.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 p-4 pt-0">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={busy}
                onClick={() => void choosePdf()}
              >
                {busy ? <Loader2 className="animate-spin" /> : <FileText />}
                Select PDF for setup
              </Button>

              {settings.calibrationPdf ? (
                <p className="truncate text-sm text-muted-foreground">
                  Using {settings.calibrationPdf.fileName}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Choose a real label PDF to visually tune placement.
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <MarginInput
                  label="Top"
                  value={settings.marginsInches.top}
                  onChange={(value) => updateMargin("top", value)}
                />
                <MarginInput
                  label="Right"
                  value={settings.marginsInches.right}
                  onChange={(value) => updateMargin("right", value)}
                />
                <MarginInput
                  label="Bottom"
                  value={settings.marginsInches.bottom}
                  onChange={(value) => updateMargin("bottom", value)}
                />
                <MarginInput
                  label="Left"
                  value={settings.marginsInches.left}
                  onChange={(value) => updateMargin("left", value)}
                />
              </div>

              {error ? (
                <p className="text-sm text-destructive">{error}</p>
              ) : null}
            </CardContent>
          </Card>
        </section>

        <section className="flex min-h-0 flex-col rounded-xl bg-card p-4 shadow-none">
          <div className="mb-3 shrink-0">
            <h2 className="font-semibold">4 × 6 preview</h2>
            <p className="text-sm text-muted-foreground">
              Printable area: {contentWidth.toFixed(2)} ×{" "}
              {contentHeight.toFixed(2)} in
            </p>
          </div>
          <div className="mx-auto min-h-0 flex-1 aspect-[4/6] max-h-full overflow-hidden rounded-lg border bg-white shadow-inner">
            <div
              className="relative h-full w-full bg-white"
              style={{
                paddingTop: `${(settings.marginsInches.top / 6) * 100}%`,
                paddingRight: `${(settings.marginsInches.right / 4) * 100}%`,
                paddingBottom: `${(settings.marginsInches.bottom / 6) * 100}%`,
                paddingLeft: `${(settings.marginsInches.left / 4) * 100}%`,
              }}
            >
              <div className="h-full w-full overflow-hidden rounded border border-primary/50 bg-muted/30">
                {settings.calibrationPdf ? (
                  <iframe
                    src={buildPdfPreviewUrl(
                      settings.calibrationPdf.dataUrl ??
                        settings.calibrationPdf.fileUrl,
                    )}
                    title="Label PDF preview"
                    className="h-full w-full border-0 bg-white"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
                    Select a PDF to preview scaled-to-fit output.
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function buildPdfPreviewUrl(url: string): string {
  const separator = url.includes("#") ? "&" : "#";
  return `${url}${separator}toolbar=0&navpanes=0&scrollbar=0&view=Fit`;
}

function MarginInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: string) => void;
}): React.ReactElement {
  return (
    <div className="space-y-2">
      <Label>{label} margin</Label>
      <Input
        type="number"
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
