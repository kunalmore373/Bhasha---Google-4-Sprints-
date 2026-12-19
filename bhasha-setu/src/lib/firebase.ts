import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp,
  type Firestore,
} from "firebase/firestore";
import { getAuth, signInAnonymously } from "firebase/auth";
import type { FormChecklistRecord } from "./types";
import { sanitizeChecklistForStorage } from "./piiGuard";

const LOCAL_STORAGE_KEY = "bhasha_setu_checklists_v1";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

function getDb(): Firestore | null {
  if (!isFirebaseConfigured()) return null;
  if (!appInstance) {
    appInstance = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!dbInstance) {
    dbInstance = getFirestore(appInstance);
  }
  return dbInstance;
}

async function ensureAnonymousAuth(): Promise<void> {
  if (!appInstance) return;
  try {
    const auth = getAuth(appInstance);
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
  } catch {
    // Allow graceful fallback if Anonymous Auth isn't enabled yet
  }
}

function readLocalRecords(): FormChecklistRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalRecords(records: FormChecklistRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    // Keep latest 10 records and strip large media from older items if quota is tight
    const trimmed = records.slice(0, 10);
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    try {
      // Retry without heavy base64 images/audio on older items
      const lightweight = records.slice(0, 5).map((r, idx) =>
        idx === 0
          ? r
          : {
              ...r,
              originalFrameDataUrl: null,
              ghostFillImageDataUrl: null,
              audioBriefDataUrl: null,
            },
      );
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(lightweight));
    } catch {
      // Storage full; ignore silently
    }
  }
}

export async function saveChecklistRecord(
  record: FormChecklistRecord,
): Promise<{ id: string; persistedToCloud: boolean }> {
  const { sanitized, redactions } = sanitizeChecklistForStorage(record);
  const cleanRecord: FormChecklistRecord = {
    ...sanitized,
    piiRedactedCount: (record.piiRedactedCount || 0) + redactions,
  };

  // Always save locally first for instant offline access (rural PWA requirement)
  const existing = readLocalRecords().filter((r) => r.id !== cleanRecord.id);
  writeLocalRecords([cleanRecord, ...existing]);

  const db = getDb();
  if (!db) {
    return { id: cleanRecord.id, persistedToCloud: false };
  }

  try {
    await ensureAnonymousAuth();
    // Never store raw camera frames or multi-MB audio blobs in Firestore (DPDP privacy + 1MB doc cap)
    const cloudPayload = {
      ...cleanRecord,
      originalFrameDataUrl: null,
      ghostFillImageDataUrl: null,
      audioBriefDataUrl: null,
      updatedAtServer: serverTimestamp(),
    };
    await setDoc(doc(collection(db, "checklists"), cleanRecord.id), cloudPayload, { merge: true });
    return { id: cleanRecord.id, persistedToCloud: true };
  } catch (err) {
    console.warn("Firestore save fallback to local offline cache:", err);
    return { id: cleanRecord.id, persistedToCloud: false };
  }
}

export async function loadChecklistRecord(id: string): Promise<FormChecklistRecord | null> {
  // Check local offline cache first (retains ghost-fill visual & offline audio WAV!)
  const localMatch = readLocalRecords().find((r) => r.id === id);

  const db = getDb();
  if (!db) return localMatch ?? null;

  try {
    await ensureAnonymousAuth();
    const snap = await getDoc(doc(collection(db, "checklists"), id));
    if (snap.exists()) {
      const cloudData = snap.data() as FormChecklistRecord;
      return {
        ...cloudData,
        originalFrameDataUrl: localMatch?.originalFrameDataUrl ?? null,
        ghostFillImageDataUrl: localMatch?.ghostFillImageDataUrl ?? null,
        audioBriefDataUrl: localMatch?.audioBriefDataUrl ?? null,
      };
    }
  } catch (err) {
    console.warn("Firestore read fallback to local offline cache:", err);
  }
  return localMatch ?? null;
}

export async function listRecentChecklists(): Promise<FormChecklistRecord[]> {
  const local = readLocalRecords();
  const db = getDb();
  if (!db) return local;

  try {
    await ensureAnonymousAuth();
    const q = query(collection(db, "checklists"), orderBy("createdAt", "desc"), limit(8));
    const snap = await getDocs(q);
    const cloudItems: FormChecklistRecord[] = snap.docs.map(
      (d) => d.data() as FormChecklistRecord,
    );
    const byId = new Map<string, FormChecklistRecord>();
    for (const item of cloudItems) byId.set(item.id, item);
    for (const item of local) byId.set(item.id, { ...byId.get(item.id), ...item });
    return Array.from(byId.values()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch {
    return local;
  }
}
