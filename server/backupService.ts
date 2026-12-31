import type { Express, Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { requireAdmin } from "./securityShield.ts";
import { getAdminFirestore } from "./firestoreAdmin.ts";

export interface BackupStatusInfo {
  enabled: boolean;
  frequency: string;
  cronExpression: string;
  cronEndpoint: string;
  retentionDays: number;
  retentionPolicy: string;
  scheduleDescription: string;
  targetAccounts: string[];
  driveAutoSyncConfigured: boolean;
  driveFolderIdConfigured: boolean;
  lastBackupAt: string | null;
  lastBackupDate: string | null;
  lastBackupSizeFormatted: string;
  lastBackupFile: string | null;
  lastDriveSyncAt: string | null;
  lastDriveFileId: string | null;
  lastDriveFileName: string | null;
  lastDrivePurgedFiles: string[];
  lastDriveError: string | null;
  totalLocalSnapshots: number;
  retainedLocalFiles: Array<{ fileName: string; dateStr: string; sizeFormatted: string; createdAt: string }>;
}

const TARGET_GDRIVE_ACCOUNTS = [
  "vernunt@gmail.com",
  "dharshikmogalip@gmail.com",
  "arjunmpgupta@gmail.com",
];

const BACKUP_DIR_NAME = ".system_backup_cache";
const DRIVE_BACKUP_FOLDER_NAME = "Vernunt Playdates App Backups - Official";
const MAX_DAILY_ROLLING_BACKUPS = 2; // Keep latest 2 daily backups (e.g., Tomorrow + Day After Tomorrow; delete Today)

function getIstDateParts(date: Date = new Date()): { dateStr: string; hour: number; minute: number } {
  const dateFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const timeFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const dateStr = dateFmt.format(date); // YYYY-MM-DD in IST
  const [hh, mm] = timeFmt.format(date).split(":");
  return {
    dateStr,
    hour: Number(hh) || 0,
    minute: Number(mm) || 0,
  };
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf-8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function getServiceAccountCredentials(): { clientEmail: string; privateKey: string } | null {
  const rawJson = String(process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: String(parsed.client_email).trim(),
          privateKey: String(parsed.private_key).replace(/\\n/g, "\n"),
        };
      }
    } catch {
      // fall through to discrete env vars
    }
  }

  const email = String(process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_EMAIL || "").trim();
  const key = String(process.env.GOOGLE_DRIVE_PRIVATE_KEY || "").trim();
  if (email && key) {
    return {
      clientEmail: email,
      privateKey: key.replace(/\\n/g, "\n"),
    };
  }
  return null;
}

async function mintServiceAccountDriveAccessToken(): Promise<string | null> {
  const creds = getServiceAccountCredentials();
  if (!creds) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: "https://www.googleapis.com/auth/drive.file",
      aud: "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.privateKey));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    const errTxt = await tokenRes.text().catch(() => tokenRes.statusText);
    throw new Error(`Google Drive service account token exchange failed (${tokenRes.status}): ${errTxt}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error("Google Drive token response missing access_token.");
  }
  return tokenData.access_token;
}

function extractDateKeyFromFileName(name: string, fallbackIso?: string): string {
  const match = String(name || "").match(/(\d{4}-\d{2}-\d{2})/);
  if (match && match[1]) return match[1];
  return String(fallbackIso || "").slice(0, 10) || "unknown";
}

async function getOrCreateServerDriveFolder(accessToken: string): Promise<string> {
  const configuredFolderId = String(process.env.GOOGLE_DRIVE_BACKUP_FOLDER_ID || "").trim();
  if (configuredFolderId) {
    return configuredFolderId;
  }

  const query = encodeURIComponent(
    `name = '${DRIVE_BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  let folderId = "";
  if (searchRes.ok) {
    const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (searchData.files && searchData.files.length > 0) {
      folderId = searchData.files[0].id;
    }
  }

  if (!folderId) {
    const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: DRIVE_BACKUP_FOLDER_NAME,
        mimeType: "application/vnd.google-apps.folder",
        description:
          "Official automated daily full-app & database backups for Vernunt (2-day rolling retention).",
      }),
    });
    if (!createRes.ok) {
      const errTxt = await createRes.text().catch(() => createRes.statusText);
      throw new Error(`Failed to create Google Drive backup folder: ${errTxt}`);
    }
    const created = (await createRes.json()) as { id: string };
    folderId = created.id;
  }

  for (const email of TARGET_GDRIVE_ACCOUNTS) {
    fetch(`https://www.googleapis.com/drive/v3/files/${folderId}/permissions?sendNotificationEmail=false`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: "writer", type: "user", emailAddress: email }),
    }).catch(() => {});
  }

  return folderId;
}

async function uploadDailyBackupToGoogleDrive(
  accessToken: string,
  fileName: string,
  jsonContent: string,
  metaSummary: {
    backupDate: string;
    createdAt: string;
    totalFiles: number;
    totalLinesOfCode: number;
    totalDocuments: number;
    trigger: string;
  }
): Promise<{ fileId: string; fileName: string; webViewLink?: string; purgedFiles: string[] }> {
  const folderId = await getOrCreateServerDriveFolder(accessToken);

  const fileMetadata = {
    name: fileName,
    parents: [folderId],
    mimeType: "application/json",
    description: JSON.stringify({
      backupType: "DAILY_ROLLING",
      archiveType: "MASTER_FULL_APP_AND_CODEBASE",
      isPermanent: false,
      retentionDays: MAX_DAILY_ROLLING_BACKUPS,
      createdAt: metaSummary.createdAt,
      backupDate: metaSummary.backupDate,
      totalFiles: metaSummary.totalFiles,
      totalLinesOfCode: metaSummary.totalLinesOfCode,
      totalDocuments: metaSummary.totalDocuments,
      trigger: metaSummary.trigger,
      note: "Automated Daily Full App + Data Backup (2-Day Rolling Retention)",
    }),
  };

  const boundary = "-------vernuntDailyBackup314159265";
  const multipartBody =
    `\r\n--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(fileMetadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!uploadRes.ok) {
    const errTxt = await uploadRes.text().catch(() => uploadRes.statusText);
    throw new Error(`Google Drive upload failed (${uploadRes.status}): ${errTxt}`);
  }

  const uploaded = (await uploadRes.json()) as { id: string; name: string; webViewLink?: string };

  // Share uploaded backup file with target owner accounts
  for (const email of TARGET_GDRIVE_ACCOUNTS) {
    fetch(`https://www.googleapis.com/drive/v3/files/${uploaded.id}/permissions?sendNotificationEmail=false`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: "writer", type: "user", emailAddress: email }),
    }).catch(() => {});
  }

  // 2-DAY ROLLING RETENTION CLEANUP:
  // Keep only the 2 most recent distinct daily backups (e.g., Tomorrow + Day After Tomorrow)
  // and automatically delete Today's / older daily backups once a 3rd day is created.
  const purgedFiles: string[] = [];
  try {
    const query = encodeURIComponent(
      `'${folderId}' in parents and (name contains 'Vernunt_DAILY_FULL_APP_Backup_' or name contains 'Vernunt_DAILY_ROLLING_Backup_') and trashed = false`
    );
    const listRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,createdTime)&orderBy=createdTime desc&pageSize=100`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (listRes.ok) {
      const listData = (await listRes.json()) as {
        files?: Array<{ id: string; name: string; createdTime?: string }>;
      };
      const allDailyFiles = listData.files || [];

      const keptDates = new Set<string>([metaSummary.backupDate]);
      const keepIds = new Set<string>([uploaded.id]);

      for (const f of allDailyFiles) {
        if (keepIds.has(f.id)) continue;
        const fDate = extractDateKeyFromFileName(f.name, f.createdTime);
        if (!keptDates.has(fDate) && keptDates.size < MAX_DAILY_ROLLING_BACKUPS) {
          keptDates.add(fDate);
          keepIds.add(f.id);
        }
      }

      for (const f of allDailyFiles) {
        if (!keepIds.has(f.id)) {
          try {
            const delRes = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (delRes.ok || delRes.status === 204) {
              purgedFiles.push(f.name || f.id);
            }
          } catch (delErr) {
            console.warn(`[Backup Service] Could not delete expired Drive backup ${f.name}:`, delErr);
          }
        }
      }
    }
  } catch (pruneErr) {
    console.warn("[Backup Service] Drive 2-day rolling prune note:", pruneErr);
  }

  return {
    fileId: uploaded.id,
    fileName: uploaded.name,
    webViewLink: uploaded.webViewLink,
    purgedFiles,
  };
}

function verifyCronSecret(req: Request): boolean {
  const configuredSecret = String(process.env.BACKUP_CRON_SECRET || "").trim();
  if (!configuredSecret) return false;

  const authHeader = String(req.headers.authorization || "");
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const headerSecret = String(req.headers["x-cron-secret"] || "").trim();
  const candidate = headerSecret || bearer;
  if (!candidate) return false;

  const a = Buffer.from(configuredSecret, "utf-8");
  const b = Buffer.from(candidate, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function registerBackupRoutes(app: Express, getFirebaseAdmin: () => Promise<any>) {
  const rootDir = process.cwd();
  const backupDir = path.join(rootDir, BACKUP_DIR_NAME);
  const latestPointerPath = path.join(backupDir, "latest_nightly_backup.json");

  if (!fs.existsSync(backupDir)) {
    try {
      fs.mkdirSync(backupDir, { recursive: true });
    } catch (e) {
      console.warn("[Backup Service] Could not create backup cache directory:", e);
    }
  }

  // Scan and gather all source files + server data/ JSON stores into a complete codebase bundle
  const generateCodebaseBundle = () => {
    const ignoredDirs = new Set([
      "node_modules",
      "dist",
      ".git",
      ".system_generated",
      ".aistudio",
      "uploads",
      "dist",
      "android",
      "ios",
      "assets",
      ".next",
      ".cache",
      BACKUP_DIR_NAME,
    ]);

    const ignoredFiles = new Set([
      "vernunt-app.zip",
      "package-lock.json",
      ".DS_Store",
    ]);

    const filesList: Array<{
      path: string;
      filename: string;
      extension: string;
      category: string;
      size: number;
      lines: number;
      content: string;
    }> = [];

    let totalLinesOfCode = 0;
    let totalBytes = 0;
    const categoriesCount: Record<string, number> = {};

    const getCategory = (filePath: string): string => {
      if (filePath.startsWith("data/")) return "Server Data & Ledgers";
      if (filePath.includes("components/")) return "UI Component";
      if (filePath.includes("services/")) return "Service & Backend Layer";
      if (filePath.includes("utils/")) return "Utility & Security";
      if (filePath.includes("types")) return "TypeScript Definition";
      if (filePath.endsWith(".css")) return "Styling & Layout";
      if (filePath === "server.ts" || filePath.startsWith("server/")) return "Express Server";
      if (filePath.endsWith(".json") || filePath.endsWith(".rules")) return "Configuration & Rules";
      if (filePath.endsWith(".html")) return "HTML Entry Point";
      return "Source Code";
    };

    const scanDir = (currentPath: string, relativePrefix: string = "") => {
      const entries = fs.readdirSync(currentPath, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.name.startsWith(".") && entry.name !== ".env.example") {
          continue;
        }

        const relativePath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name;
        const fullPath = path.join(currentPath, entry.name);

        if (entry.isDirectory()) {
          if (!ignoredDirs.has(entry.name)) {
            scanDir(fullPath, relativePath);
          }
        } else if (entry.isFile()) {
          if (
            ignoredFiles.has(entry.name) ||
            entry.name.endsWith(".zip") ||
            entry.name.endsWith(".tar.gz")
          ) {
            continue;
          }

          try {
            const stats = fs.statSync(fullPath);
            // Skip large assets (> 512 KB) so JSON backup remains compact & never exhausts container RAM
            if (stats.size > 512 * 1024) continue;

            const ext = path.extname(entry.name).toLowerCase();
            const isBinary = [
              ".png",
              ".jpg",
              ".jpeg",
              ".webp",
              ".gif",
              ".ico",
              ".woff",
              ".woff2",
              ".ttf",
              ".mp3",
              ".wav",
              ".pdf",
            ].includes(ext);

            let fileContent = "";
            let lineCount = 0;

            if (isBinary) {
              const buffer = fs.readFileSync(fullPath);
              fileContent = `data:application/octet-stream;base64,${buffer.toString("base64")}`;
              lineCount = 1;
            } else {
              fileContent = fs.readFileSync(fullPath, "utf-8");
              lineCount = fileContent.split("\n").length;
            }

            const category = getCategory(relativePath);
            categoriesCount[category] = (categoriesCount[category] || 0) + 1;

            totalLinesOfCode += lineCount;
            totalBytes += stats.size;

            filesList.push({
              path: relativePath,
              filename: entry.name,
              extension: ext,
              category,
              size: stats.size,
              lines: lineCount,
              content: fileContent,
            });
          } catch (err) {
            console.warn(`[Codebase Scanner] Could not read file ${relativePath}:`, err);
          }
        }
      }
    };

    scanDir(rootDir);
    filesList.sort((a, b) => a.path.localeCompare(b.path));

    return {
      manifest: {
        appName: "Vernunt Playdates & Community",
        version: "1.0.0",
        exportedAt: new Date().toISOString(),
        totalFiles: filesList.length,
        totalLinesOfCode,
        totalBytes,
        fileCategories: categoriesCount,
        nodeVersion: process.version,
        platform: process.platform,
        summary: `Complete full-app source & server data tree containing ${filesList.length} files and ${totalLinesOfCode} lines of code.`,
      },
      files: filesList,
    };
  };

  // List retained local daily snapshots sorted newest-first
  const getRetainedLocalSnapshots = () => {
    if (!fs.existsSync(backupDir)) return [];
    return fs
      .readdirSync(backupDir)
      .filter(
        (f) =>
          (f.startsWith("Vernunt_DAILY_FULL_APP_Backup_") ||
            f.startsWith("Vernunt_NIGHTLY_BACKUP_")) &&
          f.endsWith(".json")
      )
      .map((f) => {
        const fullPath = path.join(backupDir, f);
        const stat = fs.statSync(fullPath);
        return {
          fileName: f,
          dateStr: extractDateKeyFromFileName(f, stat.mtime.toISOString()),
          sizeBytes: stat.size,
          sizeFormatted: `${(stat.size / 1024 / 1024).toFixed(2)} MB`,
          createdAt: stat.mtime.toISOString(),
          mtimeMs: stat.mtimeMs,
        };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
  };

  // Enforce 2-day rolling retention locally (keep newest 2 distinct calendar days; delete Day 1 when Day 3 arrives)
  const pruneLocalRollingBackups = (keepFileName: string, keepDateStr: string): string[] => {
    const purgedLocal: string[] = [];
    try {
      const snapshots = getRetainedLocalSnapshots();
      const keptDates = new Set<string>([keepDateStr]);
      const keepFiles = new Set<string>([keepFileName]);

      for (const snap of snapshots) {
        if (keepFiles.has(snap.fileName)) continue;
        if (!keptDates.has(snap.dateStr) && keptDates.size < MAX_DAILY_ROLLING_BACKUPS) {
          keptDates.add(snap.dateStr);
          keepFiles.add(snap.fileName);
        }
      }

      for (const snap of snapshots) {
        if (!keepFiles.has(snap.fileName)) {
          try {
            fs.unlinkSync(path.join(backupDir, snap.fileName));
            purgedLocal.push(snap.fileName);
          } catch (unlinkErr) {
            console.warn(`[Backup Service] Could not prune local backup ${snap.fileName}:`, unlinkErr);
          }
        }
      }
    } catch (cleanErr) {
      console.debug("[Backup Service] Local 2-day prune note:", cleanErr);
    }
    return purgedLocal;
  };

  // Generate automated daily full-app + data backup, keep latest 2 days locally, and sync to Google Drive
  const generateNightlyBackup = async (
    trigger: string = "SCHEDULED_DAILY_CRON",
    overrideDriveAccessToken?: string
  ) => {
    try {
      const now = new Date();
      const { dateStr } = getIstDateParts(now);
      const fileName = `Vernunt_DAILY_FULL_APP_Backup_${dateStr}.json`;
      const filePath = path.join(backupDir, fileName);

      const codebaseBundle = generateCodebaseBundle();

      // Read Firestore database collections via Admin SDK if available
      const admin = await getFirebaseAdmin();
      const databaseCollections: Record<string, any[]> = {};
      let totalDocs = 0;

      if (admin) {
        try {
          const db = getAdminFirestore(admin);
          const targetCollections = [
            "childProfiles",
            "users",
            "community_events",
            "chats",
            "referrals",
            "banners",
            "security_logs",
            "system_config",
            "products",
            "orders",
            "vendors",
            "otp_verifications",
            "daycares",
            "specialists",
            "reviews",
            "coupons",
            "affiliates",
          ];

          for (const collName of targetCollections) {
            try {
              const snap = await db.collection(collName).get();
              databaseCollections[collName] = snap.docs.map((d: any) => ({
                id: d.id,
                ...d.data(),
              }));
              totalDocs += databaseCollections[collName].length;
            } catch {
              databaseCollections[collName] = [];
            }
          }
        } catch (dbErr) {
          console.warn("[Backup Service] Firestore read note during backup:", dbErr);
        }
      }

      const masterSnapshot = {
        archiveType: "MASTER_FULL_APP_AND_CODEBASE",
        backupType: "DAILY_ROLLING",
        retentionPolicy: "KEEP_LATEST_2_DAYS",
        createdAt: now.toISOString(),
        backupDate: dateStr,
        version: "1.0.0",
        appName: "Vernunt Playdates & Community",
        exportedBy: "automated-daily-cron@vernunt.com",
        trigger,
        targetAccounts: TARGET_GDRIVE_ACCOUNTS,
        summary: {
          totalFiles: codebaseBundle.manifest.totalFiles,
          totalLinesOfCode: codebaseBundle.manifest.totalLinesOfCode,
          totalDocuments: totalDocs,
        },
        codebase: codebaseBundle,
        database: databaseCollections,
      };

      const serialized = JSON.stringify(masterSnapshot);
      fs.writeFileSync(filePath, serialized, "utf-8");

      // Enforce 2-day rolling retention locally
      const purgedLocalFiles = pruneLocalRollingBackups(fileName, dateStr);

      // Upload automatically to Google Drive if a Service Account or Admin Drive OAuth token is available
      let driveSyncResult: {
        synced: boolean;
        fileId: string | null;
        fileName: string | null;
        webViewLink?: string;
        purgedFiles: string[];
        error: string | null;
      } = {
        synced: false,
        fileId: null,
        fileName: null,
        purgedFiles: [],
        error: null,
      };

      try {
        const driveToken =
          (overrideDriveAccessToken && overrideDriveAccessToken.trim()) ||
          (await mintServiceAccountDriveAccessToken());

        if (driveToken) {
          const uploaded = await uploadDailyBackupToGoogleDrive(driveToken, fileName, serialized, {
            backupDate: dateStr,
            createdAt: now.toISOString(),
            totalFiles: codebaseBundle.manifest.totalFiles,
            totalLinesOfCode: codebaseBundle.manifest.totalLinesOfCode,
            totalDocuments: totalDocs,
            trigger,
          });
          driveSyncResult = {
            synced: true,
            fileId: uploaded.fileId,
            fileName: uploaded.fileName,
            webViewLink: uploaded.webViewLink,
            purgedFiles: uploaded.purgedFiles,
            error: null,
          };
          console.log(
            `[Backup Service] Uploaded daily full-app backup "${uploaded.fileName}" to Google Drive (purged ${uploaded.purgedFiles.length} backup(s) older than 2 days).`
          );
        }
      } catch (driveErr: any) {
        driveSyncResult.error = driveErr?.message || String(driveErr);
        console.warn("[Backup Service] Google Drive auto-upload note:", driveSyncResult.error);
      }

      // Preserve previous Drive sync metadata if this run was local-only
      let prevPointer: any = {};
      if (fs.existsSync(latestPointerPath)) {
        try {
          prevPointer = JSON.parse(fs.readFileSync(latestPointerPath, "utf-8"));
        } catch {
          prevPointer = {};
        }
      }

      fs.writeFileSync(
        latestPointerPath,
        JSON.stringify(
          {
            fileName,
            createdAt: now.toISOString(),
            dateStr,
            sizeBytes: fs.statSync(filePath).size,
            totalFiles: codebaseBundle.manifest.totalFiles,
            totalDocuments: totalDocs,
            targetAccounts: TARGET_GDRIVE_ACCOUNTS,
            purgedLocalFiles,
            lastDriveSyncAt: driveSyncResult.synced ? now.toISOString() : prevPointer.lastDriveSyncAt || null,
            lastDriveFileId: driveSyncResult.synced ? driveSyncResult.fileId : prevPointer.lastDriveFileId || null,
            lastDriveFileName: driveSyncResult.synced ? driveSyncResult.fileName : prevPointer.lastDriveFileName || null,
            lastDrivePurgedFiles: driveSyncResult.synced
              ? driveSyncResult.purgedFiles
              : prevPointer.lastDrivePurgedFiles || [],
            lastDriveError: driveSyncResult.error,
          },
          null,
          2
        ),
        "utf-8"
      );

      console.log(
        `[Backup Service] Daily full-app backup ready: ${fileName} (${codebaseBundle.manifest.totalFiles} files, ${totalDocs} cloud DB docs, ${purgedLocalFiles.length} local expired pruned).`
      );
      return {
        success: true,
        fileName,
        dateStr,
        purgedLocalFiles,
        driveSync: driveSyncResult,
        masterSnapshot,
      };
    } catch (err: any) {
      console.error("[Backup Service] Daily backup creation error:", err);
      return { success: false, error: err?.message || String(err) };
    }
  };

  // 1. GET /api/backup/status - Returns status of automated daily cron & 2-day rolling backups (Admin Only)
  app.get("/api/backup/status", requireAdmin(), (_req: Request, res: Response) => {
    try {
      let latestInfo: any = null;
      if (fs.existsSync(latestPointerPath)) {
        try {
          latestInfo = JSON.parse(fs.readFileSync(latestPointerPath, "utf-8"));
        } catch {
          // ignore corrupted pointer
        }
      }

      const retainedSnapshots = getRetainedLocalSnapshots();
      const status: BackupStatusInfo = {
        enabled: true,
        frequency: "Daily at 02:00 AM IST (Keep Latest 2 Days)",
        cronExpression: "0 2 * * * (Asia/Kolkata)",
        cronEndpoint: "/api/cron/daily-backup",
        retentionDays: MAX_DAILY_ROLLING_BACKUPS,
        retentionPolicy:
          "2-Day Rolling Retention: Keeps the 2 most recent daily full backups (Day 1 deleted automatically once Day 3 succeeds).",
        scheduleDescription:
          "Automated daily full app + data backup at 02:00 AM IST with 2-day rolling cleanup on Google Drive and local cache.",
        targetAccounts: TARGET_GDRIVE_ACCOUNTS,
        driveAutoSyncConfigured: Boolean(getServiceAccountCredentials()),
        driveFolderIdConfigured: Boolean(String(process.env.GOOGLE_DRIVE_BACKUP_FOLDER_ID || "").trim()),
        lastBackupAt: latestInfo?.createdAt || null,
        lastBackupDate: latestInfo?.dateStr || null,
        lastBackupSizeFormatted: latestInfo?.sizeBytes
          ? `${(latestInfo.sizeBytes / 1024 / 1024).toFixed(2)} MB`
          : "N/A",
        lastBackupFile: latestInfo?.fileName || null,
        lastDriveSyncAt: latestInfo?.lastDriveSyncAt || null,
        lastDriveFileId: latestInfo?.lastDriveFileId || null,
        lastDriveFileName: latestInfo?.lastDriveFileName || null,
        lastDrivePurgedFiles: Array.isArray(latestInfo?.lastDrivePurgedFiles)
          ? latestInfo.lastDrivePurgedFiles
          : [],
        lastDriveError: latestInfo?.lastDriveError || null,
        totalLocalSnapshots: retainedSnapshots.length,
        retainedLocalFiles: retainedSnapshots.map(({ fileName, dateStr, sizeFormatted, createdAt }) => ({
          fileName,
          dateStr,
          sizeFormatted,
          createdAt,
        })),
      };

      return res.json({ success: true, status });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || String(err) });
    }
  });

  // 2. POST /api/backup/run-nightly - Trigger daily full backup + optional Drive upload immediately (Admin Only)
  app.post("/api/backup/run-nightly", requireAdmin(), async (req: Request, res: Response) => {
    try {
      const headerDriveToken = String(req.headers["x-google-drive-token"] || "").trim() || undefined;
      const result = await generateNightlyBackup("MANUAL_ADMIN_CRON_TRIGGER", headerDriveToken);
      if (!result.success) {
        return res.status(500).json(result);
      }
      return res.json({
        success: true,
        message: result.driveSync?.synced
          ? `Full App & Data backup "${result.fileName}" uploaded to Google Drive (2-day rolling retention applied; purged ${result.driveSync.purgedFiles.length} older backup(s)).`
          : `Full App & Data backup "${result.fileName}" saved on server (2-day rolling retention applied).`,
        fileName: result.fileName,
        dateStr: result.dateStr,
        summary: result.masterSnapshot?.summary,
        driveSync: result.driveSync,
        purgedLocalFiles: result.purgedLocalFiles,
        targetAccounts: TARGET_GDRIVE_ACCOUNTS,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || String(err) });
    }
  });

  // 2b. POST /api/cron/daily-backup - Dedicated Daily Cron Job Webhook (Cron Secret OR Admin Auth)
  app.post("/api/cron/daily-backup", async (req: Request, res: Response, next) => {
    if (verifyCronSecret(req)) {
      try {
        const result = await generateNightlyBackup("EXTERNAL_CRON_WEBHOOK");
        if (!result.success) {
          return res.status(500).json(result);
        }
        return res.json({
          success: true,
          trigger: "EXTERNAL_CRON_WEBHOOK",
          fileName: result.fileName,
          dateStr: result.dateStr,
          summary: result.masterSnapshot?.summary,
          driveSync: result.driveSync,
          purgedLocalFiles: result.purgedLocalFiles,
          retentionDays: MAX_DAILY_ROLLING_BACKUPS,
        });
      } catch (err: any) {
        return res.status(500).json({ success: false, error: err?.message || String(err) });
      }
    }
    return requireAdmin()(req, res, async () => {
      try {
        const headerDriveToken = String(req.headers["x-google-drive-token"] || "").trim() || undefined;
        const result = await generateNightlyBackup("ADMIN_CRON_WEBHOOK", headerDriveToken);
        if (!result.success) {
          return res.status(500).json(result);
        }
        return res.json({
          success: true,
          trigger: "ADMIN_CRON_WEBHOOK",
          fileName: result.fileName,
          dateStr: result.dateStr,
          summary: result.masterSnapshot?.summary,
          driveSync: result.driveSync,
          purgedLocalFiles: result.purgedLocalFiles,
          retentionDays: MAX_DAILY_ROLLING_BACKUPS,
        });
      } catch (err: any) {
        return next(err);
      }
    });
  });

  // 3. GET /api/backup/download-latest - Direct download of latest full backup JSON (Admin Only)
  app.get("/api/backup/download-latest", requireAdmin(), (_req: Request, res: Response) => {
    try {
      if (!fs.existsSync(latestPointerPath)) {
        return res.status(404).json({
          success: false,
          error: "No backup archive available yet. Please click 'Run Daily Cron Backup Now'.",
        });
      }

      const pointer = JSON.parse(fs.readFileSync(latestPointerPath, "utf-8"));
      const safeFileName = path.basename(String(pointer.fileName || ""));
      const filePath = path.resolve(backupDir, safeFileName);
      if (!filePath.startsWith(path.resolve(backupDir) + path.sep) || !fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: "Backup file not found on disk." });
      }

      res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
      res.setHeader("Content-Type", "application/json");
      return fs.createReadStream(filePath).pipe(res);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || String(err) });
    }
  });

  // 3b. GET /api/backup/download/:fileName - Download a specific retained daily snapshot (Admin Only)
  app.get("/api/backup/download/:fileName", requireAdmin(), (req: Request, res: Response) => {
    try {
      const safeFileName = path.basename(String(req.params.fileName || ""));
      if (!safeFileName.endsWith(".json")) {
        return res.status(400).json({ success: false, error: "Invalid backup filename." });
      }
      const filePath = path.resolve(backupDir, safeFileName);
      if (!filePath.startsWith(path.resolve(backupDir) + path.sep) || !fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, error: "Backup snapshot not found." });
      }

      res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
      res.setHeader("Content-Type", "application/json");
      return fs.createReadStream(filePath).pipe(res);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || String(err) });
    }
  });

  // 4. POST /api/backup/restore - RESTORE FULL APP AND FULL DATA FROM UPLOADED BACKUP (Admin Only)
  app.post("/api/backup/restore", requireAdmin(), async (req: Request, res: Response) => {
    try {
      const payload = req.body;
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({ success: false, error: "Empty restore payload received." });
      }

      // Check format (Master archive vs Database snapshot)
      const isMasterArchive = payload.archiveType === "MASTER_FULL_APP_AND_CODEBASE";
      const codebase = isMasterArchive ? payload.codebase : payload.codebase || null;
      const database = isMasterArchive
        ? payload.database?.database || payload.database
        : payload.database || payload;

      let restoredFilesCount = 0;
      let restoredBytesCount = 0;
      let restoredDocsCount = 0;
      const fileErrors: string[] = [];
      const dbErrors: string[] = [];

      // Step A: Restore Codebase + Server data/ files if present in uploaded archive
      if (codebase && Array.isArray(codebase.files)) {
        const resolvedRoot = path.resolve(rootDir);
        console.log(`[Backup Restore] Restoring ${codebase.files.length} app & server data files from uploaded archive...`);
        for (const fileEntry of codebase.files) {
          try {
            // Strict path confinement against traversal & sensitive files
            const rawRel = String(fileEntry.path || "").replace(/\\/g, "/");
            if (!rawRel || rawRel.includes("..") || path.isAbsolute(rawRel)) {
              continue;
            }
            const fullTarget = path.resolve(resolvedRoot, rawRel);
            if (!fullTarget.startsWith(resolvedRoot + path.sep)) {
              continue;
            }

            // Never overwrite security modules, environment secrets, rules, or system directories
            const lowerRel = rawRel.toLowerCase();
            if (
              lowerRel.startsWith("node_modules/") ||
              lowerRel.startsWith(".git/") ||
              lowerRel.startsWith(".env") ||
              lowerRel.includes("/.env") ||
              lowerRel === "server/securityshield.ts" ||
              lowerRel === "firestore.rules"
            ) {
              continue;
            }

            const parentDir = path.dirname(fullTarget);
            if (!fs.existsSync(parentDir)) {
              fs.mkdirSync(parentDir, { recursive: true });
            }

            const contentStr = String(fileEntry.content ?? "");
            if (contentStr.startsWith("data:application/octet-stream;base64,")) {
              const base64Data = contentStr.replace(/^data:application\/octet-stream;base64,/, "");
              fs.writeFileSync(fullTarget, Buffer.from(base64Data, "base64"));
            } else {
              fs.writeFileSync(fullTarget, contentStr, "utf-8");
            }

            restoredFilesCount++;
            restoredBytesCount += fileEntry.size || contentStr.length;
          } catch (fileErr: any) {
            fileErrors.push(`${fileEntry.path}: ${fileErr.message || fileErr}`);
          }
        }
      }

      // Step B: Restore Database collections to live Firestore via Admin SDK
      if (database && typeof database === "object") {
        const admin = await getFirebaseAdmin();
        if (admin) {
          try {
            const db = getAdminFirestore(admin);
            for (const [collName, docs] of Object.entries(database)) {
              if (Array.isArray(docs)) {
                console.log(`[Backup Restore] Writing ${docs.length} documents into collection "${collName}"...`);
                const chunkSize = 400;
                for (let i = 0; i < docs.length; i += chunkSize) {
                  const chunk = docs.slice(i, i + chunkSize);
                  const batch = db.batch();

                  for (const docData of chunk) {
                    if (docData && docData.id) {
                      const { id, ...dataClean } = docData;
                      const ref = db.collection(collName).doc(String(id));
                      batch.set(ref, dataClean, { merge: true });
                      restoredDocsCount++;
                    }
                  }

                  await batch.commit();
                }
              }
            }
          } catch (adminDbErr: any) {
            console.error("[Backup Restore] Firebase Admin database restore error:", adminDbErr);
            dbErrors.push(adminDbErr?.message || String(adminDbErr));
          }
        }
      }

      console.log(
        `[Backup Restore] Restore completed: ${restoredFilesCount} files restored (${restoredBytesCount} bytes), ${restoredDocsCount} documents restored live.`
      );

      return res.json({
        success: true,
        restoredFilesCount,
        restoredBytesCount,
        restoredDocsCount,
        fileErrors,
        dbErrors,
        message: `Full application and data restored live! ${restoredFilesCount} app/data files and ${restoredDocsCount} database records synchronized.`,
      });
    } catch (err: any) {
      console.error("[Backup Restore Fatal Error]:", err);
      return res.status(500).json({ success: false, error: err?.message || String(err) });
    }
  });

  // =========================================================================
  // DAILY CRON JOB SCHEDULER (02:00 AM IST · 2-DAY ROLLING RETENTION)
  // =========================================================================
  const hasRunTodayIst = (): boolean => {
    if (!fs.existsSync(latestPointerPath)) return false;
    try {
      const info = JSON.parse(fs.readFileSync(latestPointerPath, "utf-8"));
      return info.dateStr === getIstDateParts().dateStr;
    } catch {
      return false;
    }
  };

  const isCloudRunRuntime = Boolean(process.env.K_SERVICE || process.env.K_REVISION);

  // Startup catch-up check runs only in persistent environments; on Cloud Run ephemeral instances
  // it would otherwise scan the workspace on every cold start and spike memory/CPU.
  if (!isCloudRunRuntime) {
    const startupTimer = setTimeout(async () => {
      try {
        if (!hasRunTodayIst()) {
          console.log("[Daily Backup Cron] Today's IST backup not yet created — running catch-up backup...");
          await generateNightlyBackup("STARTUP_DAILY_CRON_CATCHUP");
        }
      } catch (err) {
        console.warn("[Daily Backup Cron] Startup check note:", err);
      }
    }, 30000);
    if (typeof startupTimer.unref === "function") {
      startupTimer.unref();
    }
  }

  // Recurring daily cron ticker: checks every 15 minutes against 02:00 AM IST (Asia/Kolkata)
  const cronTicker = setInterval(async () => {
    try {
      const { dateStr, hour } = getIstDateParts();
      if (hour >= 2 && !hasRunTodayIst()) {
        console.log(`[Daily Backup Cron] Executing 02:00 AM IST scheduled full backup for ${dateStr}...`);
        await generateNightlyBackup("AUTOMATED_DAILY_CRON_0200_IST");
      }
    } catch (err) {
      console.warn("[Daily Backup Cron] Ticker error:", err);
    }
  }, 15 * 60 * 1000);
  if (typeof cronTicker.unref === "function") {
    cronTicker.unref();
  }
}
