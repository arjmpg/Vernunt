import { collection, getDocs, doc, setDoc } from 'firebase/firestore';
import { db, auth, getGoogleAccessToken, setGoogleAccessToken, triggerGoogleDriveSignIn } from '../utils/firebase.ts';
import firebaseConfig from '../../firebase-applet-config.json';
import { logSecurityThreat } from '../utils/security.ts';
import { authFetch } from '../utils/adminAuthHeaders.ts';

export type BackupType = 'MANUAL_PERMANENT' | 'DAILY_ROLLING' | 'FULL_CODEBASE' | 'MASTER_FULL_ARCHIVE';

export interface BackupMetadata {
  version: string;
  backupType: BackupType;
  createdAt: string;
  backupDate: string; // YYYY-MM-DD
  exportedBy: string;
  appName: string;
  isPermanent: boolean;
  note?: string;
  stats: {
    totalDocuments: number;
    usersCount: number;
    eventsCount: number;
    chatsCount: number;
    referralsCount: number;
    bannersCount: number;
    securityLogsCount: number;
    codebaseFilesCount?: number;
    codebaseLinesOfCode?: number;
  };
}

export interface CodebaseFileEntry {
  path: string;
  filename: string;
  extension: string;
  category: string;
  size: number;
  lines: number;
  content: string;
}

export interface CodebaseManifest {
  appName: string;
  version: string;
  exportedAt: string;
  totalFiles: number;
  totalLinesOfCode: number;
  totalBytes: number;
  fileCategories: Record<string, number>;
  nodeVersion: string;
  platform: string;
  summary: string;
}

export interface CodebaseBundle {
  success: boolean;
  manifest: CodebaseManifest;
  files: CodebaseFileEntry[];
}

export interface MasterArchiveSnapshot {
  archiveType: 'MASTER_FULL_APP_AND_CODEBASE';
  createdAt: string;
  version: string;
  appName: string;
  exportedBy: string;
  summary: {
    totalFiles: number;
    totalLinesOfCode: number;
    totalDocuments: number;
  };
  codebase: CodebaseBundle;
  database: FullAppBackupSnapshot;
}

export interface FullAppBackupSnapshot {
  metadata: BackupMetadata;
  database: {
    childProfiles: any[];
    users: any[];
    community_events: any[];
    chats: any[];
    referrals: any[];
    banners: any[];
    security_logs: any[];
    system_config: any[];
  };
  localStorageSnapshot?: Record<string, string>;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  size?: string;
  createdTime: string;
  modifiedTime: string;
  backupType: BackupType;
  isPermanent: boolean;
  note?: string;
  stats?: BackupMetadata['stats'];
  webViewLink?: string;
}

const BACKUP_FOLDER_NAME = 'Vernunt Playdates App Backups - Official';
const OAUTH_CLIENT_ID = (firebaseConfig as any).oAuthClientId || '';

/**
 * Rolling daily backup retention count:
 * Keep the 2 most recent distinct daily backups (e.g., Tomorrow + Day After Tomorrow)
 * and automatically delete Day 1 once Day 3's backup succeeds.
 */
export const MAX_DAILY_ROLLING_BACKUPS = 2;

export function getIstTodayDateString(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().split('T')[0];
  }
}

function extractDateKeyFromBackupName(name: string, fallbackIso?: string): string {
  const match = String(name || '').match(/(\d{4}-\d{2}-\d{2})/);
  if (match && match[1]) return match[1];
  return String(fallbackIso || '').slice(0, 10) || 'unknown';
}

/**
 * Designated Google Drive backup accounts requested by administrators:
 */
export const TARGET_GDRIVE_ACCOUNTS = [
  'vernunt@gmail.com',
  'dharshikmogalip@gmail.com',
  'arjunmpgupta@gmail.com',
];

/**
 * Automatically shares a Google Drive file or directory with vernunt@gmail.com and dharshikmogalip@gmail.com
 */
export async function shareFileWithTargetAccounts(
  accessToken: string,
  fileId: string
): Promise<{ success: boolean; sharedWith: string[]; errors: string[] }> {
  const sharedWith: string[] = [];
  const errors: string[] = [];

  for (const email of TARGET_GDRIVE_ACCOUNTS) {
    try {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=false`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          role: 'writer',
          type: 'user',
          emailAddress: email
        })
      });

      if (res.ok || res.status === 200 || res.status === 201) {
        sharedWith.push(email);
        console.log(`[Google Drive Backup] Shared file ${fileId} with ${email} (writer)`);
      } else {
        const errJson = await res.json().catch(() => ({}));
        if (errJson?.error?.message?.includes('already has') || res.status === 409) {
          sharedWith.push(email);
        } else {
          errors.push(`${email}: ${errJson?.error?.message || res.statusText}`);
        }
      }
    } catch (err: any) {
      errors.push(`${email}: ${err?.message || err}`);
    }
  }

  return { success: sharedWith.length > 0, sharedWith, errors };
}

/**
 * Ensures a valid Google Drive access token is available.
 * Tries cached token, Firebase Auth token, or Google Identity Services prompt.
 */
export async function getValidDriveAccessToken(interactive = true): Promise<string> {
  const cached = getGoogleAccessToken();
  if (cached) {
    // Quick probe to check if token is valid
    try {
      const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
        headers: { Authorization: `Bearer ${cached}` }
      });
      if (res.ok) {
        return cached;
      }
    } catch (e) {
      console.debug('Token probe note:', e);
    }
  }

  if (!interactive) {
    throw new Error('Google Drive is not connected. Please connect your Google Account.');
  }

  // Primary: Firebase Auth GoogleAuthProvider with drive.file scope (official Workspace pattern)
  try {
    const authResult = await triggerGoogleDriveSignIn();
    if (authResult?.accessToken) {
      return authResult.accessToken;
    }
  } catch (firebaseDriveErr: any) {
    const code = firebaseDriveErr?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google Drive sign-in popup was closed before completing.');
    }
    console.warn('[Google Drive Auth] Firebase popup note, falling back to GIS token client:', firebaseDriveErr);
  }

  // Fallback: Google Identity Services token client for incremental Drive scope
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !(window as any).google?.accounts?.oauth2) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        requestTokenViaGis(resolve, reject);
      };
      script.onerror = () => reject(new Error('Failed to load Google Identity Services SDK'));
      document.head.appendChild(script);
    } else {
      requestTokenViaGis(resolve, reject);
    }
  });
}

function requestTokenViaGis(resolve: (token: string) => void, reject: (err: any) => void) {
  try {
    const client = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: OAUTH_CLIENT_ID || '440135393217-b7dorboh9nqi4rh7q4v5jo28bg7susqv.apps.googleusercontent.com',
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: (tokenResponse: any) => {
        if (tokenResponse.error) {
          reject(new Error(tokenResponse.error_description || tokenResponse.error));
          return;
        }
        if (tokenResponse.access_token) {
          setGoogleAccessToken(tokenResponse.access_token);
          resolve(tokenResponse.access_token);
        } else {
          reject(new Error('No access token received from Google'));
        }
      },
    });
    client.requestAccessToken({ prompt: 'consent' });
  } catch (error) {
    reject(error);
  }
}

/**
 * Checks connection status and gets Google user information
 */
export async function getDriveAccountInfo(): Promise<{ email: string; name: string; photo?: string } | null> {
  try {
    const token = await getValidDriveAccessToken(false);
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      email: data.user?.emailAddress || auth.currentUser?.email || '',
      name: data.user?.displayName || auth.currentUser?.displayName || 'Google Drive User',
      photo: data.user?.photoLink || auth.currentUser?.photoURL || ''
    };
  } catch (_) {
    return null;
  }
}

/**
 * Finds or creates the dedicated Vernunt Backup folder in Google Drive
 */
export async function getOrCreateDriveBackupFolder(accessToken: string): Promise<string> {
  // Search for existing folder
  const query = encodeURIComponent(`name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  let folderId = '';
  if (searchRes.ok) {
    const searchData = await searchRes.json();
    if (searchData.files && searchData.files.length > 0) {
      folderId = searchData.files[0].id;
    }
  }

  if (!folderId) {
    // Create new folder
    const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: BACKUP_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
        description: 'Official backup archive directory for Vernunt Playdates platform data & cloud database records.'
      })
    });

    if (!createRes.ok) {
      const err = await createRes.text();
      throw new Error(`Failed to create Google Drive backup directory: ${err}`);
    }

    const folderData = await createRes.json();
    folderId = folderData.id;
  }

  // Ensure folder is shared with target administrator accounts: vernunt@gmail.com and dharshikmogalip@gmail.com
  shareFileWithTargetAccounts(accessToken, folderId).catch(err => {
    console.debug('Folder sharing note:', err);
  });

  return folderId;
}

/**
 * Collects a full live snapshot from Firestore collections and local storage state
 */
export async function collectFullAppSnapshot(backupType: BackupType, note?: string): Promise<FullAppBackupSnapshot> {
  const now = new Date();
  const todayDateStr = now.toISOString().split('T')[0];
  
  // 1. Fetch Firestore Collections safely
  const fetchCollection = async (collName: string) => {
    try {
      const snap = await getDocs(collection(db, collName));
      return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.warn(`Backup: Note reading collection "${collName}":`, err);
      return [];
    }
  };

  const [
    childProfiles,
    users,
    community_events,
    chats,
    referrals,
    banners,
    security_logs,
    system_config,
    products,
    orders,
    vendors,
    otp_verifications,
    daycares,
    specialists,
    reviews,
    coupons,
    affiliates
  ] = await Promise.all([
    fetchCollection('childProfiles'),
    fetchCollection('users'),
    fetchCollection('community_events'),
    fetchCollection('chats'),
    fetchCollection('referrals'),
    fetchCollection('banners'),
    fetchCollection('security_logs'),
    fetchCollection('system_config'),
    fetchCollection('products'),
    fetchCollection('orders'),
    fetchCollection('vendors'),
    fetchCollection('otp_verifications'),
    fetchCollection('daycares'),
    fetchCollection('specialists'),
    fetchCollection('reviews'),
    fetchCollection('coupons'),
    fetchCollection('affiliates')
  ]);

  // 2. Collect local state fallback
  const localStorageSnapshot: Record<string, string> = {};
  try {
    const keys = [
      'vernunt_user_profile',
      'vernunt_contacts_directory',
      'vernunt_custom_categories',
      'vernunt_platform_settings',
      'vernunt_local_events',
      'vernunt_cart_items',
      'vernunt_user_locality'
    ];
    keys.forEach(k => {
      const val = localStorage.getItem(k);
      if (val) localStorageSnapshot[k] = val;
    });
  } catch (e) {
    console.debug('Local storage collection note:', e);
  }

  const totalDocuments = 
    childProfiles.length + 
    users.length + 
    community_events.length + 
    chats.length + 
    referrals.length + 
    banners.length + 
    security_logs.length + 
    system_config.length +
    products.length +
    orders.length +
    vendors.length +
    otp_verifications.length +
    daycares.length +
    specialists.length +
    reviews.length +
    coupons.length +
    affiliates.length;

  const metadata: BackupMetadata = {
    version: '1.0.0',
    backupType,
    createdAt: now.toISOString(),
    backupDate: todayDateStr,
    exportedBy: auth.currentUser?.email || 'admin@vernunt.com',
    appName: 'Vernunt Playdates & Community',
    isPermanent: backupType === 'MANUAL_PERMANENT',
    note: note || (backupType === 'MANUAL_PERMANENT' ? 'Manual Full App Snapshot' : 'Daily Automated Rolling Backup'),
    stats: {
      totalDocuments,
      usersCount: childProfiles.length || users.length,
      eventsCount: community_events.length,
      chatsCount: chats.length,
      referralsCount: referrals.length,
      bannersCount: banners.length,
      securityLogsCount: security_logs.length
    }
  };

  return {
    metadata,
    database: {
      childProfiles,
      users,
      community_events,
      chats,
      referrals,
      banners,
      security_logs,
      system_config,
      products,
      orders,
      vendors,
      otp_verifications,
      daycares,
      specialists,
      reviews,
      coupons,
      affiliates
    } as any,
    localStorageSnapshot
  };
}

/**
 * Uploads a file to Google Drive using multipart upload and auto-shares with target accounts
 */
async function uploadJsonFileToDrive(
  accessToken: string,
  folderId: string,
  fileName: string,
  snapshot: FullAppBackupSnapshot,
  isPermanent: boolean
): Promise<any> {
  const fileContent = JSON.stringify(snapshot, null, 2);
  const metadata = {
    name: fileName,
    parents: [folderId],
    description: JSON.stringify({
      backupType: snapshot.metadata.backupType,
      isPermanent,
      createdAt: snapshot.metadata.createdAt,
      backupDate: snapshot.metadata.backupDate,
      totalDocuments: snapshot.metadata.stats.totalDocuments,
      targetAccounts: TARGET_GDRIVE_ACCOUNTS,
      note: snapshot.metadata.note
    }),
    mimeType: 'application/json'
  };

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    fileContent +
    closeDelimiter;

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,modifiedTime,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartRequestBody
  });

  if (!uploadRes.ok) {
    const errorTxt = await uploadRes.text();
    throw new Error(`Google Drive upload failed: ${errorTxt}`);
  }

  const fileData = await uploadRes.json();

  // Automatically share backup file with vernunt@gmail.com and dharshikmogalip@gmail.com
  shareFileWithTargetAccounts(accessToken, fileData.id).catch(err => {
    console.debug('Backup file auto-sharing note:', err);
  });

  return fileData;
}

/**
 * 1. MANUAL PERMANENT FULL BACKUP
 * Creates a permanent snapshot that will NEVER be deleted automatically by daily routines.
 */
export async function createManualPermanentBackup(note?: string): Promise<{ file: any; snapshot: FullAppBackupSnapshot }> {
  const accessToken = await getValidDriveAccessToken(true);
  const folderId = await getOrCreateDriveBackupFolder(accessToken);
  const snapshot = await collectFullAppSnapshot('MANUAL_PERMANENT', note);

  const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `Vernunt_MANUAL_PERMANENT_Backup_${timestampStr}.json`;

  const file = await uploadJsonFileToDrive(accessToken, folderId, fileName, snapshot, true);

  // Record security audit log
  await logSecurityThreat(
    'DRIVE_BACKUP_CREATED',
    `Manual Google Drive Permanent Backup Created: ${fileName} (${snapshot.metadata.stats.totalDocuments} documents preserved).`,
    'LOW',
    false
  );

  return { file, snapshot };
}

/**
 * Preview which existing Google Drive daily rolling backups will be kept vs. deleted
 * under the exact 2-day rolling retention policy when today's backup runs.
 */
export function previewDailyRollingRetention(
  existingFiles: DriveBackupFile[],
  todayDateStr: string = getIstTodayDateString()
): { keptFiles: DriveBackupFile[]; filesToDelete: DriveBackupFile[] } {
  const dailyFiles = existingFiles
    .filter(
      (f) =>
        f.backupType === 'DAILY_ROLLING' ||
        f.name?.includes('Vernunt_DAILY_FULL_APP_Backup_') ||
        f.name?.includes('Vernunt_DAILY_ROLLING_Backup_')
    )
    .sort((a, b) => new Date(b.createdTime).getTime() - new Date(a.createdTime).getTime());

  const keptDates = new Set<string>([todayDateStr]);
  const keptFiles: DriveBackupFile[] = [];
  const filesToDelete: DriveBackupFile[] = [];

  for (const f of dailyFiles) {
    const fDate = extractDateKeyFromBackupName(f.name, f.createdTime);
    if (fDate === todayDateStr) {
      // Earlier run from today will be replaced by the fresh backup for today
      filesToDelete.push(f);
    } else if (!keptDates.has(fDate) && keptDates.size < MAX_DAILY_ROLLING_BACKUPS) {
      keptDates.add(fDate);
      keptFiles.push(f);
    } else {
      filesToDelete.push(f);
    }
  }

  return { keptFiles, filesToDelete };
}

/**
 * 2. DAILY AUTOMATED ROLLING FULL-APP + DATA BACKUP (2-DAY ROLLING RETENTION)
 * Uploads today's FULL APP (complete codebase + server data + all Firestore collections)
 * so downloading & re-uploading restores the entire app + data live.
 * Keeps the 2 most recent daily backups (e.g., Tomorrow + Day After Tomorrow)
 * and automatically deletes Today's / older daily backups once a 3rd day is created.
 */
export async function createDailyRollingBackup(
  interactiveAuth: boolean = true
): Promise<{
  file: any;
  snapshot: FullAppBackupSnapshot;
  purgedFiles: string[];
  includesCodebase: boolean;
  codebaseFilesCount: number;
}> {
  const accessToken = await getValidDriveAccessToken(interactiveAuth);
  const folderId = await getOrCreateDriveBackupFolder(accessToken);

  const todayStr = getIstTodayDateString();
  const [databaseSnapshot, codebaseBundle] = await Promise.all([
    collectFullAppSnapshot(
      'DAILY_ROLLING',
      'Daily Automated Full App + Data Backup (2-Day Rolling Retention)'
    ),
    fetchCodebaseBundle().catch((err) => {
      console.warn('[Daily Drive Backup] Codebase bundle fallback note:', err);
      return null;
    }),
  ]);

  databaseSnapshot.metadata.backupDate = todayStr;
  if (codebaseBundle) {
    databaseSnapshot.metadata.stats.codebaseFilesCount = codebaseBundle.manifest.totalFiles;
    databaseSnapshot.metadata.stats.codebaseLinesOfCode = codebaseBundle.manifest.totalLinesOfCode;
  }

  const fileName = `Vernunt_DAILY_FULL_APP_Backup_${todayStr}.json`;

  const payloadToUpload = codebaseBundle
    ? {
        archiveType: 'MASTER_FULL_APP_AND_CODEBASE',
        backupType: 'DAILY_ROLLING',
        retentionPolicy: 'KEEP_LATEST_2_DAYS',
        createdAt: databaseSnapshot.metadata.createdAt,
        backupDate: todayStr,
        version: '1.0.0',
        appName: 'Vernunt Playdates & Community',
        exportedBy: auth.currentUser?.email || 'admin@vernunt.com',
        summary: {
          totalFiles: codebaseBundle.manifest.totalFiles,
          totalLinesOfCode: codebaseBundle.manifest.totalLinesOfCode,
          totalDocuments: databaseSnapshot.metadata.stats.totalDocuments,
        },
        codebase: codebaseBundle,
        database: databaseSnapshot,
      }
    : databaseSnapshot;

  // Step A: Upload today's fresh FULL APP + DATA backup
  const fileContent = JSON.stringify(payloadToUpload, null, 2);
  const uploadMeta = {
    name: fileName,
    parents: [folderId],
    description: JSON.stringify({
      backupType: 'DAILY_ROLLING',
      archiveType: codebaseBundle ? 'MASTER_FULL_APP_AND_CODEBASE' : 'DATABASE_ONLY',
      isPermanent: false,
      retentionDays: MAX_DAILY_ROLLING_BACKUPS,
      createdAt: databaseSnapshot.metadata.createdAt,
      backupDate: todayStr,
      totalDocuments: databaseSnapshot.metadata.stats.totalDocuments,
      totalFiles: codebaseBundle?.manifest.totalFiles || 0,
      totalLinesOfCode: codebaseBundle?.manifest.totalLinesOfCode || 0,
      targetAccounts: TARGET_GDRIVE_ACCOUNTS,
      note: 'Automated Daily Full App + Data Backup (2-Day Rolling Retention)',
    }),
    mimeType: 'application/json',
  };

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;
  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(uploadMeta) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    fileContent +
    closeDelimiter;

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartRequestBody,
    }
  );

  if (!uploadRes.ok) {
    const errorTxt = await uploadRes.text();
    throw new Error(`Google Drive daily full backup upload failed: ${errorTxt}`);
  }

  const file = await uploadRes.json();

  // Share uploaded daily backup with target owner accounts
  shareFileWithTargetAccounts(accessToken, file.id).catch((err) => {
    console.debug('Daily backup share note:', err);
  });

  // Step B: 2-DAY ROLLING RETENTION CLEANUP
  // Keep ONLY the newest 2 distinct daily backups (e.g., Tomorrow + Day After Tomorrow)
  // and delete Today's / older daily backups once a 3rd day is saved!
  const purgedFiles: string[] = [];
  try {
    const query = encodeURIComponent(
      `'${folderId}' in parents and (name contains 'Vernunt_DAILY_FULL_APP_Backup_' or name contains 'Vernunt_DAILY_ROLLING_Backup_') and trashed = false`
    );
    const listRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,createdTime)&orderBy=createdTime desc&pageSize=100`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (listRes.ok) {
      const data = await listRes.json();
      const files: Array<{ id: string; name: string; createdTime?: string }> = data.files || [];

      const keptDates = new Set<string>([todayStr]);
      const keepIds = new Set<string>([file.id]);

      for (const existing of files) {
        if (keepIds.has(existing.id)) continue;
        const fDate = extractDateKeyFromBackupName(existing.name, existing.createdTime);
        if (!keptDates.has(fDate) && keptDates.size < MAX_DAILY_ROLLING_BACKUPS) {
          keptDates.add(fDate);
          keepIds.add(existing.id);
        }
      }

      for (const oldFile of files) {
        if (!keepIds.has(oldFile.id)) {
          try {
            const delRes = await fetch(`https://www.googleapis.com/drive/v3/files/${oldFile.id}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (delRes.ok || delRes.status === 204) {
              purgedFiles.push(oldFile.name || oldFile.id);
            }
          } catch (delErr) {
            console.warn(`Backup Cleaner: Failed to delete older rolling backup ${oldFile.id}:`, delErr);
          }
        }
      }
    }
  } catch (cleanErr) {
    console.warn('Backup Cleaner: Note during 2-day rolling purge cycle:', cleanErr);
  }

  // Update local daily checkpoint
  try {
    localStorage.setItem('vernunt_last_daily_drive_backup_date', todayStr);
    localStorage.setItem('vernunt_last_daily_drive_backup_time', new Date().toISOString());
  } catch (e) {
    console.debug('Checkpoint write note:', e);
  }

  // Record audit log
  await logSecurityThreat(
    'DRIVE_BACKUP_CREATED',
    `Daily Full-App Rolling Google Drive Backup Executed: "${fileName}" (${codebaseBundle?.manifest.totalFiles || 0} app files, ${databaseSnapshot.metadata.stats.totalDocuments} records). Kept latest 2 days; purged ${purgedFiles.length} expired daily backup(s).`,
    'LOW',
    false
  );

  return {
    file,
    snapshot: databaseSnapshot,
    purgedFiles,
    includesCodebase: Boolean(codebaseBundle),
    codebaseFilesCount: codebaseBundle?.manifest.totalFiles || 0,
  };
}

/**
 * Lists all existing Vernunt backup files in Google Drive
 */
export async function listDriveBackups(): Promise<DriveBackupFile[]> {
  const accessToken = await getValidDriveAccessToken(false);
  const folderId = await getOrCreateDriveBackupFolder(accessToken);

  const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,size,createdTime,modifiedTime,description,webViewLink)&orderBy=createdTime desc`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok) {
    throw new Error('Failed to retrieve backup list from Google Drive');
  }

  const data = await res.json();
  const rawFiles: any[] = data.files || [];

  return rawFiles.map(f => {
    let parsedDesc: any = {};
    try {
      if (f.description) {
        parsedDesc = JSON.parse(f.description);
      }
    } catch (e) {
      console.debug('Drive description parse note:', e);
    }

    let detectedType: BackupType = 'MANUAL_PERMANENT';
    if (parsedDesc.backupType) {
      detectedType = parsedDesc.backupType;
    } else if (f.name?.includes('DAILY_FULL_APP') || f.name?.includes('DAILY_ROLLING')) {
      detectedType = 'DAILY_ROLLING';
    } else if (f.name?.includes('FULL_CODEBASE')) {
      detectedType = 'FULL_CODEBASE';
    } else if (f.name?.includes('MASTER_FULL_APP') || f.name?.includes('MASTER_ARCHIVE')) {
      detectedType = 'MASTER_FULL_ARCHIVE';
    }

    const isPermanent = parsedDesc.isPermanent ?? (detectedType !== 'DAILY_ROLLING');

    return {
      id: f.id,
      name: f.name,
      size: f.size ? formatBytes(parseInt(f.size, 10)) : 'Unknown',
      createdTime: f.createdTime,
      modifiedTime: f.modifiedTime,
      backupType: detectedType,
      isPermanent,
      note: parsedDesc.note,
      stats: parsedDesc.stats || {
        totalDocuments: parsedDesc.totalDocuments || 0,
        usersCount: 0,
        eventsCount: 0,
        chatsCount: 0,
        referralsCount: 0,
        bannersCount: 0,
        securityLogsCount: 0,
        codebaseFilesCount: parsedDesc.totalFiles,
        codebaseLinesOfCode: parsedDesc.totalLinesOfCode
      },
      webViewLink: f.webViewLink
    };
  });
}

/**
 * Downloads and parses a backup file content from Google Drive
 */
export async function fetchDriveBackupContent(fileId: string): Promise<FullAppBackupSnapshot> {
  const accessToken = await getValidDriveAccessToken(false);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok) {
    throw new Error('Failed to download backup snapshot from Google Drive');
  }

  return res.json();
}

/**
 * Deletes a specific backup file from Google Drive (Requires explicit confirmation)
 */
export async function deleteDriveBackupFile(fileId: string): Promise<void> {
  const accessToken = await getValidDriveAccessToken(true);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok && res.status !== 204) {
    const err = await res.text();
    throw new Error(`Failed to delete backup file: ${err}`);
  }
}

/**
 * Restores the entire database & local state from a backup snapshot, and syncs codebase live
 */
export async function restoreFullAppFromSnapshot(snapshot: FullAppBackupSnapshot | any): Promise<{ 
  restoredCount: number; 
  restoredFilesCount?: number;
  errors: string[] 
}> {
  const errors: string[] = [];
  let restoredCount = 0;
  let restoredFilesCount = 0;

  if (!snapshot) {
    throw new Error('Invalid backup file structure: missing payload.');
  }

  const isMasterArchive = snapshot.archiveType === 'MASTER_FULL_APP_AND_CODEBASE';
  const dbData = isMasterArchive ? (snapshot.database?.database || snapshot.database) : (snapshot.database || snapshot);
  const codebase = isMasterArchive ? snapshot.codebase : snapshot.codebase;

  // 1. Post to Server-side Restore Gateway to write codebase files to disk live
  try {
    const res = await authFetch('/api/backup/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot)
    });
    if (res.ok) {
      const data = await res.json();
      if (data.restoredFilesCount) restoredFilesCount = data.restoredFilesCount;
      if (data.restoredDocsCount) restoredCount += data.restoredDocsCount;
      if (data.fileErrors?.length) errors.push(...data.fileErrors);
      if (data.dbErrors?.length) errors.push(...data.dbErrors);
    }
  } catch (srvErr) {
    console.warn('[Restore] Server restore sync note, proceeding with client Firestore batch:', srvErr);
  }

  // 2. Client-side Firestore batch write across all collections
  if (dbData && typeof dbData === 'object') {
    for (const [collName, docs] of Object.entries(dbData)) {
      if (Array.isArray(docs)) {
        for (const docData of docs) {
          if (docData && docData.id) {
            try {
              const { id, ...dataWithoutId } = docData;
              await setDoc(doc(db, collName, id), dataWithoutId, { merge: true });
              restoredCount++;
            } catch (err: any) {
              errors.push(`Failed restoring ${collName}/${docData.id}: ${err?.message || err}`);
            }
          }
        }
      }
    }
  }

  // 3. Restore local storage keys if present
  const localSnap = snapshot.localStorageSnapshot || (isMasterArchive && snapshot.database?.localStorageSnapshot);
  if (localSnap && typeof localSnap === 'object') {
    try {
      Object.entries(localSnap).forEach(([k, v]) => {
        if (typeof v === 'string') localStorage.setItem(k, v);
      });
    } catch (e) {
      console.debug('Local storage restore note:', e);
    }
  }

  // Record audit log
  await logSecurityThreat(
    'DRIVE_BACKUP_RESTORED',
    `Full Database & App State Restored Live: Restored ${restoredCount} database records and ${restoredFilesCount} codebase files.`,
    'HIGH',
    false
  );

  return { restoredCount, restoredFilesCount, errors };
}

/**
 * Reads an uploaded .json backup file from local computer and restores full app & data live
 */
export async function restoreFullAppFromFile(file: File): Promise<{
  success: boolean;
  restoredCount: number;
  restoredFilesCount?: number;
  appName: string;
  version: string;
  createdAt: string;
  errors: string[];
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const text = e.target?.result as string;
        if (!text) throw new Error('Uploaded backup file is empty.');
        const parsed = JSON.parse(text);

        const result = await restoreFullAppFromSnapshot(parsed);
        resolve({
          success: true,
          restoredCount: result.restoredCount,
          restoredFilesCount: result.restoredFilesCount,
          appName: parsed.appName || parsed.metadata?.appName || 'Vernunt',
          version: parsed.version || parsed.metadata?.version || '1.0.0',
          createdAt: parsed.createdAt || parsed.metadata?.createdAt || new Date().toISOString(),
          errors: result.errors
        });
      } catch (err: any) {
        reject(new Error(`Failed to restore backup: ${err.message || 'Invalid JSON format'}`));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read uploaded backup file.'));
    reader.readAsText(file);
  });
}

/**
 * Fetches the complete source codebase bundle from the backend
 */
export async function fetchCodebaseBundle(): Promise<CodebaseBundle> {
  const res = await authFetch('/api/codebase/bundle');
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to bundle codebase: ${errText}`);
  }
  return res.json();
}

/**
 * 3. FULL CODEBASE EXPORT TO GOOGLE DRIVE
 * Packages the entire application source code (components, services, configs, server)
 * and uploads it directly to the user's Google Drive backup folder.
 */
export async function exportCodebaseToGoogleDrive(
  isPermanent: boolean = true,
  note?: string
): Promise<{ file: any; bundle: CodebaseBundle }> {
  const accessToken = await getValidDriveAccessToken(true);
  const folderId = await getOrCreateDriveBackupFolder(accessToken);
  const bundle = await fetchCodebaseBundle();

  const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `Vernunt_FULL_CODEBASE_v1.0.0_${timestampStr}.json`;

  const fileContent = JSON.stringify(bundle, null, 2);
  const metadata = {
    name: fileName,
    parents: [folderId],
    description: JSON.stringify({
      backupType: 'FULL_CODEBASE',
      isPermanent,
      createdAt: bundle.manifest.exportedAt,
      totalFiles: bundle.manifest.totalFiles,
      totalLinesOfCode: bundle.manifest.totalLinesOfCode,
      totalBytes: bundle.manifest.totalBytes,
      note: note || 'Full Codebase Source Snapshot'
    }),
    mimeType: 'application/json'
  };

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    fileContent +
    closeDelimiter;

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,modifiedTime,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartRequestBody
  });

  if (!uploadRes.ok) {
    const errorTxt = await uploadRes.text();
    throw new Error(`Google Drive codebase upload failed: ${errorTxt}`);
  }

  const file = await uploadRes.json();

  // Record audit log
  await logSecurityThreat(
    'DRIVE_BACKUP_CREATED',
    `Full Codebase exported to Google Drive: "${fileName}" (${bundle.manifest.totalFiles} files, ${bundle.manifest.totalLinesOfCode} lines of code).`,
    'LOW',
    false
  );

  return { file, bundle };
}

/**
 * 4. MASTER FULL ARCHIVE (CODEBASE + FULL DATABASE STATE)
 * Combines the entire source codebase AND all Firestore collections into a monolithic disaster recovery snapshot.
 */
export async function exportMasterArchiveToGoogleDrive(
  note?: string
): Promise<{ file: any; masterSnapshot: MasterArchiveSnapshot }> {
  const accessToken = await getValidDriveAccessToken(true);
  const folderId = await getOrCreateDriveBackupFolder(accessToken);

  // Fetch both codebase and database simultaneously
  const [bundle, databaseSnapshot] = await Promise.all([
    fetchCodebaseBundle(),
    collectFullAppSnapshot('MANUAL_PERMANENT', note || 'Master Full App & Codebase Snapshot')
  ]);

  const masterSnapshot: MasterArchiveSnapshot = {
    archiveType: 'MASTER_FULL_APP_AND_CODEBASE',
    createdAt: new Date().toISOString(),
    version: '1.0.0',
    appName: 'Vernunt Playdates & Community',
    exportedBy: auth.currentUser?.email || 'admin@vernunt.com',
    summary: {
      totalFiles: bundle.manifest.totalFiles,
      totalLinesOfCode: bundle.manifest.totalLinesOfCode,
      totalDocuments: databaseSnapshot.metadata.stats.totalDocuments
    },
    codebase: bundle,
    database: databaseSnapshot
  };

  const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `Vernunt_MASTER_FULL_APP_AND_CODE_${timestampStr}.json`;

  const fileContent = JSON.stringify(masterSnapshot, null, 2);
  const metadata = {
    name: fileName,
    parents: [folderId],
    description: JSON.stringify({
      backupType: 'MASTER_FULL_ARCHIVE',
      isPermanent: true,
      createdAt: masterSnapshot.createdAt,
      totalFiles: masterSnapshot.summary.totalFiles,
      totalLinesOfCode: masterSnapshot.summary.totalLinesOfCode,
      totalDocuments: masterSnapshot.summary.totalDocuments,
      note: note || 'Master Full App & Codebase Disaster Recovery Snapshot'
    }),
    mimeType: 'application/json'
  };

  const boundary = '-------314159265358979323846';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json\r\n\r\n' +
    fileContent +
    closeDelimiter;

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,modifiedTime,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartRequestBody
  });

  if (!uploadRes.ok) {
    const errorTxt = await uploadRes.text();
    throw new Error(`Google Drive master upload failed: ${errorTxt}`);
  }

  const file = await uploadRes.json();

  // Automatically share master archive with vernunt@gmail.com and dharshikmogalip@gmail.com
  shareFileWithTargetAccounts(accessToken, file.id).catch(err => {
    console.debug('Master backup share note:', err);
  });

  // Record audit log
  await logSecurityThreat(
    'DRIVE_BACKUP_CREATED',
    `Master Archive exported to Google Drive: "${fileName}" (${bundle.manifest.totalFiles} code files, ${databaseSnapshot.metadata.stats.totalDocuments} database records).`,
    'LOW',
    false
  );

  return { file, masterSnapshot };
}

/**
 * Export codebase bundle as local JSON download
 */
export function downloadCodebaseLocally(bundle: CodebaseBundle, filename?: string) {
  const fname = filename || `Vernunt_Codebase_v1.0.0_${new Date().toISOString().slice(0, 10)}.json`;
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(bundle, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", fname);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

/**
 * Export master archive as local JSON download
 */
export function downloadMasterArchiveLocally(archive: MasterArchiveSnapshot, filename?: string) {
  const fname = filename || `Vernunt_MASTER_APP_AND_CODE_${new Date().toISOString().slice(0, 10)}.json`;
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(archive, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", fname);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

/**
 * Export backup as local JSON download
 */
export function downloadBackupLocally(snapshot: FullAppBackupSnapshot, filename: string) {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(snapshot, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", filename);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}
