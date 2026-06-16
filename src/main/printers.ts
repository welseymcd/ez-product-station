import { BrowserWindow, dialog } from "electron";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import type {
  BluetoothDevice,
  CalibrationPdf,
  LabelJob,
  PrinterInfo,
  PrinterService,
  PrintSettings,
} from "../shared/trpc";
import type { FileLabelService } from "./labels";

const FOUR_BY_SIX_IN_MICRONS = {
  width: 101_600,
  height: 152_400,
};

const FOUR_BY_SIX_IN_INCHES = {
  width: 4,
  height: 6,
};

const execFileAsync = promisify(execFile);
const KNAON_MATCHER = /\b(knaon|kaonan|y813bt|y41bt)\b/i;

export class ElectronPrinterService implements PrinterService {
  constructor(
    private readonly hostWindow: () => BrowserWindow | null,
    private readonly labels: FileLabelService,
  ) {}

  async listPrinters(): Promise<PrinterInfo[]> {
    const window = this.hostWindow();
    if (!window) {
      return [];
    }

    const printers = await window.webContents.getPrintersAsync();
    return printers.map((printer) => {
      const details = printer as typeof printer & {
        status?: number;
        isDefault?: boolean;
      };
      const displayName = printer.displayName || printer.name;
      const searchable = `${printer.name} ${displayName} ${printer.description}`;
      return {
        name: printer.name,
        displayName,
        description: printer.description,
        status: details.status,
        isDefault: details.isDefault,
        isKnaonCandidate: KNAON_MATCHER.test(searchable),
      };
    });
  }

  async listBluetoothDevices(): Promise<BluetoothDevice[]> {
    if (process.platform !== "darwin") {
      return [];
    }

    const { stdout } = await execFileAsync("system_profiler", [
      "SPBluetoothDataType",
      "-json",
    ]);
    return parseBluetoothDevices(stdout);
  }

  async selectCalibrationPdf(): Promise<CalibrationPdf | null> {
    const result = await dialog.showOpenDialog({
      title: "Choose a label PDF for page setup",
      filters: [{ name: "PDF labels", extensions: ["pdf"] }],
      properties: ["openFile"],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const filePath = result.filePaths[0];
    const bytes = await readFile(filePath);
    if (!bytes.subarray(0, 4).equals(Buffer.from("%PDF"))) {
      throw new Error("Selected file is not a PDF");
    }

    return {
      fileName: basename(filePath),
      filePath,
      fileUrl: pathToFileURL(filePath).toString(),
      dataUrl: `data:application/pdf;base64,${bytes.toString("base64")}`,
    };
  }

  async printLabel(input: {
    jobId: string;
    settings: PrintSettings;
  }): Promise<LabelJob> {
    const job = await this.labels.findJob(input.jobId);

    try {
      await printPdf(job.filePath, input.settings);
      return await this.labels.markPrinted(input.jobId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Print failed";
      await this.labels.markFailed(input.jobId, message);
      throw error;
    }
  }
}

function parseBluetoothDevices(json: string): BluetoothDevice[] {
  const parsed = JSON.parse(json) as BluetoothProfilerReport;
  const controllers = Array.isArray(parsed.SPBluetoothDataType)
    ? parsed.SPBluetoothDataType
    : [];

  return controllers.flatMap((controller) => [
    ...readBluetoothBucket(controller.device_connected, true),
    ...readBluetoothBucket(controller.device_not_connected, false),
  ]);
}

function readBluetoothBucket(
  bucket: BluetoothProfilerDeviceRecord[] | undefined,
  isConnected: boolean,
): BluetoothDevice[] {
  if (!Array.isArray(bucket)) {
    return [];
  }

  return bucket.flatMap((record) =>
    Object.entries(record).map(([name, details]) => {
      const searchable = `${name} ${details.device_minorType ?? ""}`;
      const isPrinter = /printer/i.test(details.device_minorType ?? "");
      return {
        name,
        address: details.device_address,
        type: details.device_minorType,
        isConnected,
        isPrinter,
        isKnaonCandidate: KNAON_MATCHER.test(searchable),
        rssi: details.device_rssi,
      };
    }),
  );
}

interface BluetoothProfilerReport {
  SPBluetoothDataType?: BluetoothProfilerController[];
}

interface BluetoothProfilerController {
  device_connected?: BluetoothProfilerDeviceRecord[];
  device_not_connected?: BluetoothProfilerDeviceRecord[];
}

type BluetoothProfilerDeviceRecord = Record<string, BluetoothProfilerDevice>;

interface BluetoothProfilerDevice {
  device_address?: string;
  device_minorType?: string;
  device_rssi?: string;
}

async function printPdf(
  filePath: string,
  settings: PrintSettings,
): Promise<void> {
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
    },
  });

  try {
    await window.loadURL(buildPrintableLabelUrl(filePath, settings));
    await new Promise<void>((resolve, reject) => {
      window.webContents.print(
        {
          silent: settings.silent,
          printBackground: true,
          deviceName: settings.printerName,
          copies: settings.copies,
          margins: { marginType: "none" },
          pageSize: FOUR_BY_SIX_IN_MICRONS,
        },
        (success, failureReason) => {
          if (success) {
            resolve();
            return;
          }
          reject(new Error(failureReason || "Print job failed"));
        },
      );
    });
  } finally {
    window.destroy();
  }
}

function buildPrintableLabelUrl(
  filePath: string,
  settings: PrintSettings,
): string {
  const margins = settings.marginsInches ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const contentWidth = Math.max(
    0.5,
    FOUR_BY_SIX_IN_INCHES.width - margins.left - margins.right,
  );
  const contentHeight = Math.max(
    0.5,
    FOUR_BY_SIX_IN_INCHES.height - margins.top - margins.bottom,
  );
  const pdfUrl = pathToFileURL(filePath).toString();
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: ${FOUR_BY_SIX_IN_INCHES.width}in ${FOUR_BY_SIX_IN_INCHES.height}in; margin: 0; }
    html, body { width: ${FOUR_BY_SIX_IN_INCHES.width}in; height: ${FOUR_BY_SIX_IN_INCHES.height}in; margin: 0; padding: 0; overflow: hidden; background: white; }
    .label-frame {
      position: absolute;
      left: ${margins.left}in;
      top: ${margins.top}in;
      width: ${contentWidth}in;
      height: ${contentHeight}in;
      overflow: hidden;
      background: white;
    }
    embed {
      width: 100%;
      height: 100%;
      border: 0;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <div class="label-frame"><embed src="${pdfUrl}" type="application/pdf" /></div>
</body>
</html>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}
