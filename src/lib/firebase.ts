import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import type { CustomVoicePreset, VoiceProjectRecord } from "../types/voice";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : `item_${Date.now()}`;
}

function timestampToIso(val: unknown): string {
  if (val && typeof val === "object" && "toDate" in val && typeof (val as Timestamp).toDate === "function") {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

export async function fetchCloudProjects(uid: string): Promise<VoiceProjectRecord[]> {
  const path = "projects";
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      orderBy("updatedAt", "desc"),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || "Untitled Project"),
        text: String(data.text || ""),
        engine: data.engine === "elevenlabs" ? "elevenlabs" : "gemini",
        voiceId: String(data.voiceId || "Kore"),
        voiceName: String(data.voiceName || "Kore"),
        language: String(data.language || "en-US"),
        modelId: String(data.modelId || "gemini-3.8-flash-lite-tts"),
        format: String(data.format || "mp3_44100_128"),
        durationSec: typeof data.durationSec === "number" ? data.durationSec : 0,
        category: data.category ? String(data.category) : undefined,
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
        syncedToCloud: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudProject(uid: string, project: VoiceProjectRecord): Promise<void> {
  const id = sanitizeId(project.id);
  const path = `projects/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      ownerId: uid,
      title: project.title.trim().slice(0, 120) || "Untitled Project",
      text: project.text.slice(0, 5000) || " ",
      engine: project.engine === "elevenlabs" ? "elevenlabs" : "gemini",
      voiceId: project.voiceId.slice(0, 64),
      voiceName: project.voiceName.slice(0, 100),
      language: project.language.slice(0, 20),
      modelId: project.modelId.slice(0, 64),
      format: project.format.slice(0, 40),
      durationSec: Math.max(0, Math.min(86400, Number(project.durationSec) || 0)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (project.category) {
      payload.category = project.category.slice(0, 40);
    }
    await setDoc(doc(db, "projects", id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameCloudProject(projectId: string, newTitle: string): Promise<void> {
  const id = sanitizeId(projectId);
  const path = `projects/${id}`;
  try {
    await updateDoc(doc(db, "projects", id), {
      title: newTitle.trim().slice(0, 120) || "Untitled Project",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudProject(projectId: string): Promise<void> {
  const id = sanitizeId(projectId);
  const path = `projects/${id}`;
  try {
    await deleteDoc(doc(db, "projects", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudVoicePresets(uid: string): Promise<CustomVoicePreset[]> {
  const path = "voicePresets";
  try {
    const q = query(
      collection(db, path),
      where("ownerId", "==", uid),
      orderBy("createdAt", "desc"),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || "Custom Voice"),
        description: String(data.description || ""),
        accent: data.accent ? String(data.accent) : undefined,
        tone: data.tone ? String(data.tone) : undefined,
        style: data.style ? String(data.style) : undefined,
        baseVoice: String(data.baseVoice || "Kore"),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudVoicePreset(uid: string, preset: CustomVoicePreset): Promise<void> {
  const id = sanitizeId(preset.id);
  const path = `voicePresets/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      ownerId: uid,
      name: preset.name.trim().slice(0, 80) || "Custom Voice",
      description: preset.description.trim().slice(0, 1000),
      baseVoice: preset.baseVoice.slice(0, 40) || "Kore",
      createdAt: serverTimestamp(),
    };
    if (preset.accent) payload.accent = preset.accent.slice(0, 40);
    if (preset.tone) payload.tone = preset.tone.slice(0, 40);
    if (preset.style) payload.style = preset.style.slice(0, 40);
    await setDoc(doc(db, "voicePresets", id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudVoicePreset(presetId: string): Promise<void> {
  const id = sanitizeId(presetId);
  const path = `voicePresets/${id}`;
  try {
    await deleteDoc(doc(db, "voicePresets", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
