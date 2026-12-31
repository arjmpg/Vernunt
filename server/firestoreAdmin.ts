import fs from "fs";
import path from "path";
import { getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

const DEFAULT_PROJECT_ID = "gen-lang-client-0519197985";
const DEFAULT_DATABASE_ID = "ai-studio-vernunt-c6e46d49-7bd7-4206-a7d2-664cd30cdee5";

interface AppletFirebaseConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readAppletFirebaseConfig(): AppletFirebaseConfig {
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
      if (parsed && typeof parsed === "object") {
        return parsed as AppletFirebaseConfig;
      }
    }
  } catch (err) {
    console.warn("[FirestoreAdmin] Could not read firebase-applet-config.json, using compiled defaults:", err);
  }
  return {};
}

const appletConfig = readAppletFirebaseConfig();

export const FIREBASE_PROJECT_ID: string =
  process.env.FIREBASE_PROJECT_ID?.trim() ||
  (typeof appletConfig.projectId === "string" && appletConfig.projectId.trim()) ||
  DEFAULT_PROJECT_ID;

export const FIREBASE_DATABASE_ID: string =
  process.env.FIREBASE_DATABASE_ID?.trim() ||
  (typeof appletConfig.firestoreDatabaseId === "string" &&
    appletConfig.firestoreDatabaseId.trim() &&
    appletConfig.firestoreDatabaseId.trim() !== "(default)"
      ? appletConfig.firestoreDatabaseId.trim()
      : DEFAULT_DATABASE_ID);

let cachedFirestore: Firestore | null = null;

/**
 * Returns the Firebase Admin Firestore instance bound explicitly to Vernunt's
 * named Firestore Enterprise database (never `(default)`).
 *
 * Compatible with firebase-admin v14+ modular API (`firebase-admin/firestore`)
 * where `admin.firestore()` is no longer exposed on the default export.
 */
export function getAdminFirestore(adminAppOrModule?: any): Firestore {
  if (cachedFirestore) return cachedFirestore;

  let app: App;
  const existingApps = getApps();
  if (adminAppOrModule && typeof adminAppOrModule === "object" && "name" in adminAppOrModule && "options" in adminAppOrModule) {
    app = adminAppOrModule as App;
  } else if (existingApps.length > 0) {
    app = getApp();
  } else {
    app = initializeApp({ projectId: FIREBASE_PROJECT_ID });
  }

  const db =
    FIREBASE_DATABASE_ID && FIREBASE_DATABASE_ID !== "(default)"
      ? getFirestore(app, FIREBASE_DATABASE_ID)
      : getFirestore(app);

  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // settings() may throw if Firestore was already initialized in this process
  }

  cachedFirestore = db;
  return db;
}
