import { app, dialog, shell } from "electron";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";

import type { LabelJob, LabelService } from "../shared/trpc";

const JOBS_FILE = "jobs.json";

export class FileLabelService implements LabelService {
  private readonly labelsDir = join(app.getPath("userData"), "labels");
  private readonly jobsPath = join(this.labelsDir, JOBS_FILE);

  async listJobs(): Promise<LabelJob[]> {
    return this.readJobs();
  }

  async importFromEtsyUrl(input: {
    url: string;
    orderNumber?: string;
  }): Promise<LabelJob> {
    await mkdir(this.labelsDir, { recursive: true });

    const response = await fetch(input.url);
    if (!response.ok) {
      throw new Error(`Etsy PDF download failed with HTTP ${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    const bytes = Buffer.from(await response.arrayBuffer());
    if (
      !contentType.includes("pdf") &&
      !bytes.subarray(0, 4).equals(Buffer.from("%PDF"))
    ) {
      throw new Error("Downloaded file is not a PDF");
    }

    const digest = createHash("sha256")
      .update(bytes)
      .digest("hex")
      .slice(0, 12);
    const orderPart =
      input.orderNumber?.replace(/[^a-zA-Z0-9-]/g, "-") ?? "etsy-label";
    const fileName = `${orderPart}-${digest}.pdf`;
    const filePath = join(this.labelsDir, fileName);
    await writeFile(filePath, bytes);

    return this.addJob({
      id: randomUUID(),
      source: "etsy-url",
      orderNumber: input.orderNumber,
      fileName,
      filePath,
      status: "ready",
      createdAt: new Date().toISOString(),
    });
  }

  async importLocalPdf(): Promise<LabelJob | null> {
    const result = await dialog.showOpenDialog({
      title: "Choose a shipping label PDF",
      filters: [{ name: "PDF labels", extensions: ["pdf"] }],
      properties: ["openFile"],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    await mkdir(this.labelsDir, { recursive: true });
    const sourcePath = result.filePaths[0];
    const bytes = await readFile(sourcePath);
    if (!bytes.subarray(0, 4).equals(Buffer.from("%PDF"))) {
      throw new Error("Selected file is not a PDF");
    }

    const extension = extname(sourcePath) || ".pdf";
    const baseName = basename(sourcePath, extension).replace(
      /[^a-zA-Z0-9-]/g,
      "-",
    );
    const fileName = `${baseName}-${randomUUID()}${extension}`;
    const filePath = join(this.labelsDir, fileName);
    await writeFile(filePath, bytes);

    return this.addJob({
      id: randomUUID(),
      source: "local-file",
      fileName,
      filePath,
      status: "ready",
      createdAt: new Date().toISOString(),
    });
  }

  async revealJob(id: string): Promise<{ revealed: boolean }> {
    const job = await this.findJob(id);
    shell.showItemInFolder(job.filePath);
    return { revealed: true };
  }

  async markPrinted(id: string): Promise<LabelJob> {
    return this.updateJob(id, {
      status: "printed",
      printedAt: new Date().toISOString(),
      error: undefined,
    });
  }

  async markFailed(id: string, error: string): Promise<LabelJob> {
    return this.updateJob(id, {
      status: "failed",
      error,
    });
  }

  async findJob(id: string): Promise<LabelJob> {
    const job = (await this.readJobs()).find(
      (candidate) => candidate.id === id,
    );
    if (!job) {
      throw new Error(`Label job ${id} was not found`);
    }
    return job;
  }

  private async addJob(job: LabelJob): Promise<LabelJob> {
    const jobs = await this.readJobs();
    await this.writeJobs([job, ...jobs]);
    return job;
  }

  private async updateJob(
    id: string,
    patch: Partial<Pick<LabelJob, "status" | "printedAt" | "error">>,
  ): Promise<LabelJob> {
    const jobs = await this.readJobs();
    const index = jobs.findIndex((job) => job.id === id);
    if (index === -1) {
      throw new Error(`Label job ${id} was not found`);
    }

    const updated = { ...jobs[index], ...patch };
    jobs[index] = updated;
    await this.writeJobs(jobs);
    return updated;
  }

  private async readJobs(): Promise<LabelJob[]> {
    try {
      const data = await readFile(this.jobsPath, "utf8");
      return JSON.parse(data) as LabelJob[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }
      throw error;
    }
  }

  private async writeJobs(jobs: LabelJob[]): Promise<void> {
    await mkdir(this.labelsDir, { recursive: true });
    await writeFile(this.jobsPath, JSON.stringify(jobs, null, 2));
  }
}
