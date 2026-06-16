import { app, BrowserWindow, Menu, ipcMain } from "electron";
import type { MenuItemConstructorOptions } from "electron";
import { join } from "node:path";

import type { TrpcIpcRequest } from "../shared/ipc";
import { OPEN_PRINTER_SETTINGS_CHANNEL, TRPC_IPC_CHANNEL } from "../shared/ipc";
import { appRouter } from "../shared/trpc";
import { FileLabelService } from "./labels";
import { ElectronPrinterService } from "./printers";

let mainWindow: BrowserWindow | null = null;

const labels = new FileLabelService();
const printers = new ElectronPrinterService(() => mainWindow, labels);

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 920,
    minHeight: 640,
    title: "",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 12, y: 12 },
    backgroundColor: "#181818",
    webPreferences: {
      preload: join(__dirname, "../preload/index.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle(TRPC_IPC_CHANNEL, async (_event, request: TrpcIpcRequest) => {
  const caller = appRouter.createCaller({
    services: {
      labels,
      printers,
    },
  });

  try {
    const procedurePath = Array.isArray(request.operation.path)
      ? request.operation.path
      : request.operation.path.split(".");

    const procedure = procedurePath.reduce<unknown>(
      (target: unknown, segment: string) => {
        if (
          target === null ||
          (typeof target !== "object" && typeof target !== "function")
        ) {
          return undefined;
        }

        return (target as Record<string, unknown>)[segment];
      },
      caller,
    );

    if (typeof procedure !== "function") {
      throw new Error(`Unknown tRPC procedure: ${procedurePath.join(".")}`);
    }

    const result = await procedure(request.operation.input);
    return { ok: true, result };
  } catch (error) {
    return {
      ok: false,
      error: {
        message: error instanceof Error ? error.message : "Unknown error",
      },
    };
  }
});

app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (!isAllowedPopupUrl(url)) {
      return { action: "deny" };
    }

    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        width: 560,
        height: 720,
        minWidth: 420,
        minHeight: 520,
        title: "Shipping Dashboard Browser Sign In",
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      },
    };
  });
});

void app.whenReady().then(() => {
  createWindow();
  installApplicationMenu();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

function installApplicationMenu(): void {
  const menu = Menu.buildFromTemplate([
    ...(process.platform === "darwin"
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "quit" },
            ],
          } as MenuItemConstructorOptions,
        ]
      : []),
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "pasteAndMatchStyle" },
        { role: "delete" },
        { role: "selectAll" },
      ],
    },
    {
      label: "Settings",
      submenu: [
        {
          label: "Printers",
          accelerator: "CommandOrControl+,",
          click: () => {
            mainWindow?.webContents.send(OPEN_PRINTER_SETTINGS_CHANNEL);
          },
        },
      ],
    },
    {
      label: "View",
      submenu: [{ role: "reload" }, { role: "toggleDevTools" }],
    },
  ]);

  Menu.setApplicationMenu(menu);
}

function isAllowedPopupUrl(url: string): boolean {
  if (url === "about:blank") {
    return true;
  }

  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
