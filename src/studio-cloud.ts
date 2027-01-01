import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

const ADMIN_EMAIL = 'azanali03056@gmail.com';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_RE = /^[a-zA-Z0-9_\-]+$/;

function cleanStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function makeSlugId(raw: string): string {
  const s = String(raw || '').trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 80);
  return s || 'item';
}

function formatTs(ts: unknown): string {
  if (!ts) return '';
  if (typeof (ts as Timestamp).toDate === 'function') {
    const d = (ts as Timestamp).toDate();
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return '';
}

export interface StudioUserProfile {
  uid: string;
  displayName: string;
  email: string;
  company: string;
  role: string;
  preferredCity: 'New York' | 'Lisbon';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedItemRecord {
  ownerId: string;
  slug: string;
  kind: 'case' | 'journal';
  title: string;
  subtitle: string;
  media: string;
  createdAt?: unknown;
  dateLabel?: string;
}

export interface CaseNoteRecord {
  id: string;
  ownerId: string;
  projectSlug: string;
  projectTitle: string;
  text: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  dateLabel?: string;
}

export interface InquiryRecord {
  id: string;
  ownerId: string;
  name: string;
  role: string;
  company: string;
  email: string;
  services: string[];
  budget: string;
  start: string;
  brief: string;
  status: 'received' | 'in_review' | 'scheduled' | 'archived';
  assignedCity: 'New York' | 'Lisbon' | 'Both studios';
  createdAt?: unknown;
  updatedAt?: unknown;
  dateLabel?: string;
}

export interface CommentRecord {
  id: string;
  authorId: string;
  authorName: string;
  slug: string;
  text: string;
  createdAt?: unknown;
  dateLabel?: string;
}

export interface NewsletterRecord {
  id: string;
  ownerId: string;
  email: string;
  city: 'New York' | 'Lisbon' | 'Both';
  createdAt?: unknown;
}

let currentUser: User | null = null;
let authReady = false;
let isAdminFlag = false;
let savedMap: Record<string, SavedItemRecord> = {};
let userProfile: StudioUserProfile | null = null;

type Listener = (state: CloudStateSnapshot) => void;
const listeners = new Set<Listener>();

export interface CloudStateSnapshot {
  authReady: boolean;
  user: {
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    photoURL: string;
  } | null;
  profile: StudioUserProfile | null;
  isAdmin: boolean;
  savedSlugs: string[];
  savedItems: SavedItemRecord[];
}

function getSnapshot(): CloudStateSnapshot {
  return {
    authReady,
    user: currentUser
      ? {
          uid: currentUser.uid,
          email: currentUser.email || '',
          displayName: userProfile?.displayName || currentUser.displayName || (currentUser.email || '').split('@')[0] || 'Member',
          emailVerified: currentUser.emailVerified,
          photoURL: currentUser.photoURL || '',
        }
      : null,
    profile: userProfile,
    isAdmin: isAdminFlag,
    savedSlugs: Object.keys(savedMap),
    savedItems: Object.values(savedMap),
  };
}

function emit(): void {
  const snap = getSnapshot();
  listeners.forEach((cb) => {
    try {
      cb(snap);
    } catch {
      /* noop */
    }
  });
  window.dispatchEvent(new CustomEvent('studio-cloud-change', { detail: snap }));
}

function subscribe(cb: Listener): () => void {
  listeners.add(cb);
  cb(getSnapshot());
  return () => listeners.delete(cb);
}

async function checkAdmin(user: User): Promise<boolean> {
  if (user.email === ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function ensureUserProfile(user: User, preferredName?: string): Promise<StudioUserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as StudioUserProfile;
    }
    const fallbackName = cleanStr(
      preferredName || user.displayName || (user.email || '').split('@')[0] || 'Studio Guest',
      100
    );
    const email = cleanStr(user.email || '', 160);
    if (!EMAIL_RE.test(email)) {
      throw new Error('A valid email address is required for your studio profile.');
    }
    const profile: StudioUserProfile = {
      uid: user.uid,
      displayName: fallbackName,
      email,
      company: '',
      role: '',
      preferredCity: 'New York',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function loadSavedItems(uid: string): Promise<Record<string, SavedItemRecord>> {
  const path = `users/${uid}/saved`;
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const out: Record<string, SavedItemRecord> = {};
    snap.forEach((d) => {
      const data = d.data() as SavedItemRecord;
      out[data.slug] = { ...data, dateLabel: formatTs(data.createdAt) };
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function hydrateUser(user: User | null): Promise<void> {
  currentUser = user;
  if (!user) {
    isAdminFlag = false;
    userProfile = null;
    savedMap = {};
    authReady = true;
    emit();
    return;
  }
  try {
    const [adm, prof, saved] = await Promise.all([
      checkAdmin(user),
      ensureUserProfile(user),
      loadSavedItems(user.uid),
    ]);
    isAdminFlag = adm;
    userProfile = prof;
    savedMap = saved;
  } catch (err) {
    console.warn('Studio cloud hydration warning:', err);
  } finally {
    authReady = true;
    emit();
  }
}

onAuthStateChanged(auth, (user) => {
  void hydrateUser(user);
});

/* ---------- Auth API ---------- */
async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, googleProvider);
}

async function signUpWithEmail(email: string, password: string, displayName: string): Promise<{ verificationSent: boolean }> {
  const cleanEmail = cleanStr(email, 160);
  const cleanName = cleanStr(displayName, 100) || cleanEmail.split('@')[0];
  if (!EMAIL_RE.test(cleanEmail)) throw new Error('Enter a valid email address.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await updateProfile(cred.user, { displayName: cleanName });
  let verificationSent = false;
  try {
    await sendEmailVerification(cred.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }
  userProfile = await ensureUserProfile(cred.user, cleanName);
  currentUser = cred.user;
  emit();
  return { verificationSent };
}

async function signInWithEmail(email: string, password: string): Promise<void> {
  const cleanEmail = cleanStr(email, 160);
  if (!EMAIL_RE.test(cleanEmail)) throw new Error('Enter a valid email address.');
  if (!password) throw new Error('Enter your password.');
  await signInWithEmailAndPassword(auth, cleanEmail, password);
}

async function sendResetPassword(email: string): Promise<void> {
  const cleanEmail = cleanStr(email, 160);
  if (!EMAIL_RE.test(cleanEmail)) throw new Error('Enter a valid email address first.');
  await sendPasswordResetEmail(auth, cleanEmail);
}

async function resendVerification(): Promise<void> {
  if (!auth.currentUser) throw new Error('Sign in first.');
  await sendEmailVerification(auth.currentUser);
}

async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/* ---------- Profile API ---------- */
async function updateUserProfile(patch: {
  displayName: string;
  company: string;
  role: string;
  preferredCity: 'New York' | 'Lisbon';
}): Promise<StudioUserProfile> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to update your profile.');
  const displayName = cleanStr(patch.displayName, 100);
  if (!displayName) throw new Error('Display name is required.');
  const company = cleanStr(patch.company, 120);
  const role = cleanStr(patch.role, 100);
  const preferredCity: 'New York' | 'Lisbon' = patch.preferredCity === 'Lisbon' ? 'Lisbon' : 'New York';
  const email = cleanStr(userProfile?.email || user.email || '', 160);
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName,
      email,
      company,
      role,
      preferredCity,
      updatedAt: serverTimestamp(),
    });
    if (user.displayName !== displayName) {
      try {
        await updateProfile(user, { displayName });
      } catch {
        /* non-fatal */
      }
    }
    userProfile = {
      ...(userProfile || { uid: user.uid, email }),
      uid: user.uid,
      email,
      displayName,
      company,
      role,
      preferredCity,
    };
    emit();
    return userProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ---------- Saved Items API ---------- */
function isSaved(slug: string): boolean {
  return Boolean(savedMap[makeSlugId(slug)]);
}

async function toggleSavedItem(item: {
  slug: string;
  kind: 'case' | 'journal';
  title: string;
  subtitle: string;
  media: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const slug = makeSlugId(item.slug);
  const path = `users/${user.uid}/saved/${slug}`;
  const ref = doc(db, 'users', user.uid, 'saved', slug);
  try {
    if (savedMap[slug]) {
      await deleteDoc(ref);
      delete savedMap[slug];
      emit();
      return false;
    }
    const payload = {
      ownerId: user.uid,
      slug,
      kind: (item.kind === 'journal' ? 'journal' : 'case') as 'case' | 'journal',
      title: cleanStr(item.title, 160) || slug,
      subtitle: cleanStr(item.subtitle, 120),
      media: cleanStr(item.media, 120),
      createdAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    savedMap[slug] = { ...payload, dateLabel: 'Just now' };
    emit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------- Private Case Notes API ---------- */
async function getNotes(projectSlug?: string): Promise<CaseNoteRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = `users/${user.uid}/notes`;
  try {
    const q = projectSlug
      ? query(collection(db, path), where('projectSlug', '==', makeSlugId(projectSlug)), limit(50))
      : query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items: CaseNoteRecord[] = snap.docs.map((d) => {
      const data = d.data() as Omit<CaseNoteRecord, 'id'>;
      return { id: d.id, ...data, dateLabel: formatTs(data.updatedAt || data.createdAt) };
    });
    return items.sort((a, b) => {
      const ta = (a.updatedAt as Timestamp | undefined)?.seconds || 0;
      const tb = (b.updatedAt as Timestamp | undefined)?.seconds || 0;
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function addNote(projectSlug: string, projectTitle: string, text: string): Promise<CaseNoteRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const cleanText = cleanStr(text, 2000);
  if (!cleanText) throw new Error('Write a note before saving.');
  const path = `users/${user.uid}/notes`;
  const payload = {
    ownerId: user.uid,
    projectSlug: makeSlugId(projectSlug),
    projectTitle: cleanStr(projectTitle, 140) || projectSlug,
    text: cleanText,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload, dateLabel: 'Just now' };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function updateNote(noteId: string, projectSlug: string, projectTitle: string, text: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const cleanText = cleanStr(text, 2000);
  if (!cleanText) throw new Error('Note cannot be empty.');
  const path = `users/${user.uid}/notes/${noteId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'notes', noteId), {
      text: cleanText,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function deleteNote(noteId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const path = `users/${user.uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Project Inquiries API ---------- */
async function submitInquiry(input: {
  name: string;
  role: string;
  company: string;
  email: string;
  services: string[];
  budget: string;
  start: string;
  brief: string;
  assignedCity: 'New York' | 'Lisbon' | 'Both studios';
}): Promise<string> {
  const user = auth.currentUser;
  const email = cleanStr(input.email, 160);
  if (!EMAIL_RE.test(email)) throw new Error('Please enter a valid email address.');
  const services = (input.services || [])
    .map((s) => cleanStr(s, 60))
    .filter(Boolean)
    .slice(0, 8);
  if (!services.length) throw new Error('Please select at least one discipline.');
  const name = cleanStr(input.name, 120);
  if (!name) throw new Error('Please enter your name.');
  const allowedCities = ['New York', 'Lisbon', 'Both studios'] as const;
  const assignedCity = allowedCities.includes(input.assignedCity) ? input.assignedCity : 'Both studios';
  const payload = {
    ownerId: user ? user.uid : 'guest',
    name,
    role: cleanStr(input.role, 120),
    company: cleanStr(input.company, 120),
    email,
    services,
    budget: cleanStr(input.budget, 60) || 'Not specified',
    start: cleanStr(input.start, 60) || 'Flexible',
    brief: cleanStr(input.brief, 2500),
    status: 'received' as const,
    assignedCity,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const path = 'inquiries';
  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function getMyInquiries(): Promise<InquiryRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'inquiries';
  try {
    const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Omit<InquiryRecord, 'id'>;
        return { id: d.id, ...data, dateLabel: formatTs(data.createdAt) };
      })
      .sort((a, b) => {
        const ta = (a.createdAt as Timestamp | undefined)?.seconds || 0;
        const tb = (b.createdAt as Timestamp | undefined)?.seconds || 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function getAllInquiriesAdmin(): Promise<InquiryRecord[]> {
  if (!auth.currentUser || !isAdminFlag) return [];
  const path = 'inquiries';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Omit<InquiryRecord, 'id'>;
        return { id: d.id, ...data, dateLabel: formatTs(data.createdAt) };
      })
      .sort((a, b) => {
        const ta = (a.createdAt as Timestamp | undefined)?.seconds || 0;
        const tb = (b.createdAt as Timestamp | undefined)?.seconds || 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function updateInquiryStatusAdmin(
  inquiryId: string,
  status: 'received' | 'in_review' | 'scheduled' | 'archived',
  assignedCity: 'New York' | 'Lisbon' | 'Both studios'
): Promise<void> {
  const path = `inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), {
      status,
      assignedCity,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function deleteInquiry(inquiryId: string): Promise<void> {
  const path = `inquiries/${inquiryId}`;
  try {
    await deleteDoc(doc(db, 'inquiries', inquiryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Public Comments API ---------- */
async function getComments(slug: string): Promise<CommentRecord[]> {
  const safeSlug = makeSlugId(slug);
  const path = `discussions/${safeSlug}/comments`;
  try {
    const q = query(collection(db, path), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Omit<CommentRecord, 'id'>;
        return { id: d.id, ...data, dateLabel: formatTs(data.createdAt) };
      })
      .sort((a, b) => {
        const ta = (a.createdAt as Timestamp | undefined)?.seconds || 0;
        const tb = (b.createdAt as Timestamp | undefined)?.seconds || 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function addComment(slug: string, text: string): Promise<CommentRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const safeSlug = makeSlugId(slug);
  const cleanText = cleanStr(text, 1000);
  if (!cleanText) throw new Error('Write a note before posting.');
  const authorName = cleanStr(
    userProfile?.displayName || user.displayName || (user.email || '').split('@')[0] || 'Reader',
    100
  );
  const path = `discussions/${safeSlug}/comments`;
  const payload = {
    authorId: user.uid,
    authorName,
    slug: safeSlug,
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload, dateLabel: 'Just now' };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function deleteComment(slug: string, commentId: string): Promise<void> {
  const safeSlug = makeSlugId(slug);
  const path = `discussions/${safeSlug}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Newsletter API ---------- */
async function subscribeNewsletter(email: string, city: 'New York' | 'Lisbon' | 'Both'): Promise<void> {
  const user = auth.currentUser;
  const cleanEmail = cleanStr(email, 160);
  if (!EMAIL_RE.test(cleanEmail)) throw new Error('Please enter a valid email address.');
  const cleanCity: 'New York' | 'Lisbon' | 'Both' =
    city === 'New York' || city === 'Lisbon' ? city : 'Both';
  const path = 'newsletter';
  try {
    if (user) {
      await setDoc(doc(db, path, user.uid), {
        ownerId: user.uid,
        email: cleanEmail,
        city: cleanCity,
        createdAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, path), {
        ownerId: 'guest',
        email: cleanEmail,
        city: cleanCity,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function getMyNewsletterSub(): Promise<NewsletterRecord | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `newsletter/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'newsletter', user.uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<NewsletterRecord, 'id'>) };
  } catch {
    return null;
  }
}

async function updateMyNewsletterCity(email: string, city: 'New York' | 'Lisbon' | 'Both'): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const cleanEmail = cleanStr(email, 160);
  if (!EMAIL_RE.test(cleanEmail)) throw new Error('Please enter a valid email address.');
  const path = `newsletter/${user.uid}`;
  try {
    await updateDoc(doc(db, 'newsletter', user.uid), {
      email: cleanEmail,
      city,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function unsubscribeNewsletter(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const path = `newsletter/${user.uid}`;
  try {
    await deleteDoc(doc(db, 'newsletter', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/popup-closed-by-user')) return 'Sign-in window was closed before finishing.';
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) return 'Email or password did not match.';
  if (msg.includes('auth/user-not-found')) return 'No account exists with that email.';
  if (msg.includes('auth/email-already-in-use')) return 'An account already exists with that email. Try signing in.';
  if (msg.includes('auth/weak-password')) return 'Please choose a password of at least 6 characters.';
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email & password sign-in is not yet enabled in Firebase Console. Use Google Sign-In, or enable Email/Password under Authentication → Sign-in method.';
  }
  if (msg.includes('Quota exceeded')) {
    return 'Daily Firestore free-tier quota exceeded. It resets at midnight Pacific.';
  }
  if (msg.startsWith('{') && msg.includes('"operationType"')) {
    return 'Permission denied or connection issue. Please sign in and try again.';
  }
  return msg.replace(/^Firebase:\s*/i, '').replace(/\(auth\/[^)]+\)\.?/i, '').trim() || 'Something went wrong. Please try again.';
}

const StudioCloud = {
  getSnapshot,
  subscribe,
  signInWithGoogle,
  signUpWithEmail,
  signInWithEmail,
  sendResetPassword,
  resendVerification,
  signOutUser,
  updateUserProfile,
  isSaved,
  toggleSavedItem,
  getNotes,
  addNote,
  updateNote,
  deleteNote,
  submitInquiry,
  getMyInquiries,
  getAllInquiriesAdmin,
  updateInquiryStatusAdmin,
  deleteInquiry,
  getComments,
  addComment,
  deleteComment,
  subscribeNewsletter,
  getMyNewsletterSub,
  updateMyNewsletterCity,
  unsubscribeNewsletter,
  friendlyError,
  isValidId: (s: string) => ID_RE.test(s),
};

declare global {
  interface Window {
    StudioCloud: typeof StudioCloud;
  }
}

window.StudioCloud = StudioCloud;
window.dispatchEvent(new CustomEvent('studio-cloud-ready', { detail: StudioCloud }));

export default StudioCloud;
