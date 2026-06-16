import { initTRPC } from "@trpc/server";
import { z } from "zod";

export const printerInfoSchema = z.object({
  name: z.string(),
  displayName: z.string(),
  description: z.string().optional(),
  status: z.number().optional(),
  isDefault: z.boolean().optional(),
  isKnaonCandidate: z.boolean(),
});

export const bluetoothDeviceSchema = z.object({
  name: z.string(),
  address: z.string().optional(),
  type: z.string().optional(),
  isConnected: z.boolean(),
  isPrinter: z.boolean(),
  isKnaonCandidate: z.boolean(),
  rssi: z.string().optional(),
});

export const labelJobSchema = z.object({
  id: z.string(),
  source: z.enum(["etsy-url", "local-file"]),
  orderNumber: z.string().optional(),
  fileName: z.string(),
  filePath: z.string(),
  status: z.enum(["ready", "printed", "failed"]),
  createdAt: z.string(),
  printedAt: z.string().optional(),
  error: z.string().optional(),
});

export const labelPageMarginsSchema = z.object({
  top: z.number().min(0).max(1).default(0),
  right: z.number().min(0).max(1).default(0),
  bottom: z.number().min(0).max(1).default(0),
  left: z.number().min(0).max(1).default(0),
});

export const printSettingsSchema = z.object({
  printerName: z.string().min(1),
  copies: z.number().int().min(1).max(25).default(1),
  silent: z.boolean().default(true),
  marginsInches: labelPageMarginsSchema.optional(),
});

export const calibrationPdfSchema = z.object({
  fileName: z.string(),
  filePath: z.string(),
  fileUrl: z.string(),
  dataUrl: z.string(),
});

export type PrinterInfo = z.infer<typeof printerInfoSchema>;
export type BluetoothDevice = z.infer<typeof bluetoothDeviceSchema>;
export type LabelJob = z.infer<typeof labelJobSchema>;
export type LabelPageMargins = z.infer<typeof labelPageMarginsSchema>;
export type PrintSettings = z.infer<typeof printSettingsSchema>;
export type CalibrationPdf = z.infer<typeof calibrationPdfSchema>;

export interface TrpcContext {
  services: {
    labels: LabelService;
    printers: PrinterService;
  };
}

export interface LabelService {
  listJobs: () => Promise<LabelJob[]>;
  importFromEtsyUrl: (input: {
    url: string;
    orderNumber?: string;
  }) => Promise<LabelJob>;
  importLocalPdf: () => Promise<LabelJob | null>;
  revealJob: (id: string) => Promise<{ revealed: boolean }>;
}

export interface PrinterService {
  listPrinters: () => Promise<PrinterInfo[]>;
  listBluetoothDevices: () => Promise<BluetoothDevice[]>;
  printLabel: (input: {
    jobId: string;
    settings: PrintSettings;
  }) => Promise<LabelJob>;
  selectCalibrationPdf: () => Promise<CalibrationPdf | null>;
}

const t = initTRPC.context<TrpcContext>().create();

export const appRouter = t.router({
  labels: t.router({
    list: t.procedure.query(({ ctx }) => ctx.services.labels.listJobs()),
    importFromEtsyUrl: t.procedure
      .input(
        z.object({
          url: z.string().url(),
          orderNumber: z.string().trim().min(1).optional(),
        }),
      )
      .mutation(({ ctx, input }) =>
        ctx.services.labels.importFromEtsyUrl(input),
      ),
    importLocalPdf: t.procedure.mutation(({ ctx }) =>
      ctx.services.labels.importLocalPdf(),
    ),
    reveal: t.procedure
      .input(z.object({ id: z.string().min(1) }))
      .mutation(({ ctx, input }) => ctx.services.labels.revealJob(input.id)),
  }),
  printers: t.router({
    list: t.procedure.query(({ ctx }) => ctx.services.printers.listPrinters()),
    listBluetooth: t.procedure.query(({ ctx }) =>
      ctx.services.printers.listBluetoothDevices(),
    ),
    printLabel: t.procedure
      .input(
        z.object({
          jobId: z.string().min(1),
          settings: printSettingsSchema,
        }),
      )
      .mutation(({ ctx, input }) => ctx.services.printers.printLabel(input)),
    selectCalibrationPdf: t.procedure.mutation(({ ctx }) =>
      ctx.services.printers.selectCalibrationPdf(),
    ),
  }),
});

export type AppRouter = typeof appRouter;
