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

const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || 'azanali03056@gmail.com').trim();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_RE = /^[a-zA-Z0-9_\-]+$/;

function cleanStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function makeSlugId(raw: string): string {
  const s = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_\-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return s || 'item';
}

function preserveSlugId(raw: string): string {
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

function tsSeconds(ts: unknown): number {
  return (ts as Timestamp | undefined)?.seconds || 0;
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
  attachedSlugs: string[];
  referenceUrl: string;
  studioReply: string;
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
  dateLabel?: string;
}

export interface CaseStudyRecord {
  slug: string;
  client: string;
  title: string;
  year: number;
  city: string;
  disciplines: string[];
  dek: string;
  summary: string;
  role: string;
  markets: string;
  duration: string;
  team: string;
  imageUrl: string;
  outcomeNum: number;
  outcomeUnit: string;
  outcomeLabel: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalPostRecord {
  slug: string;
  title: string;
  topic: 'Strategy' | 'Photography' | 'Material' | 'Craft';
  city: 'New York' | 'Lisbon';
  dateLabel: string;
  readMin: number;
  author: string;
  dek: string;
  pullQuote: string;
  bodyText: string;
  imageUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

let currentUser: User | null = null;
let authReady = false;
let isAdminFlag = false;
let savedMap: Record<string, SavedItemRecord> = {};
let userProfile: StudioUserProfile | null = null;
let dynamicCases: CaseStudyRecord[] = [];
let dynamicJournals: JournalPostRecord[] = [];
let cmsLoaded = false;

type Listener = (state: CloudStateSnapshot) => void;
const listeners = new Set<Listener>();

export interface CloudStateSnapshot {
  authReady: boolean;
  cmsLoaded: boolean;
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
  dynamicCases: CaseStudyRecord[];
  dynamicJournals: JournalPostRecord[];
}

function getSnapshot(): CloudStateSnapshot {
  return {
    authReady,
    cmsLoaded,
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
    dynamicCases: dynamicCases.slice(),
    dynamicJournals: dynamicJournals.slice(),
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

async function getPublishedCaseStudies(): Promise<CaseStudyRecord[]> {
  const path = 'case_studies';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => d.data() as CaseStudyRecord)
      .sort((a, b) => (b.year - a.year) || (tsSeconds(b.createdAt) - tsSeconds(a.createdAt)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function getPublishedJournalPosts(): Promise<JournalPostRecord[]> {
  const path = 'journal_posts';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => d.data() as JournalPostRecord)
      .sort((a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function refreshCms(): Promise<void> {
  try {
    const [cases, journals] = await Promise.all([
      getPublishedCaseStudies(),
      getPublishedJournalPosts(),
    ]);
    dynamicCases = cases;
    dynamicJournals = journals;
  } catch (err) {
    console.warn('Studio CMS load warning:', err);
  } finally {
    cmsLoaded = true;
    emit();
  }
}

void refreshCms();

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
  return Boolean(savedMap[preserveSlugId(slug)]);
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
  const slug = preserveSlugId(item.slug);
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
      ? query(collection(db, path), where('projectSlug', '==', preserveSlugId(projectSlug)), limit(50))
      : query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items: CaseNoteRecord[] = snap.docs.map((d) => {
      const data = d.data() as Omit<CaseNoteRecord, 'id'>;
      return { id: d.id, ...data, dateLabel: formatTs(data.updatedAt || data.createdAt) };
    });
    return items.sort((a, b) => tsSeconds(b.updatedAt || b.createdAt) - tsSeconds(a.updatedAt || a.createdAt));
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
    projectSlug: preserveSlugId(projectSlug),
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

async function updateNote(noteId: string, _projectSlug: string, _projectTitle: string, text: string): Promise<void> {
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
function cleanSlugList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const s = preserveSlugId(String(item || ''));
    if (s && ID_RE.test(s) && !seen.has(s)) {
      seen.add(s);
      out.push(s.slice(0, 80));
    }
    if (out.length >= 8) break;
  }
  return out;
}

function cleanRefUrl(raw: unknown): string {
  const s = cleanStr(raw, 400);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return cleanStr('https://' + s, 400);
}

async function submitInquiry(input: {
  name: string;
  role: string;
  company: string;
  email: string;
  services: string[];
  budget: string;
  start: string;
  brief: string;
  attachedSlugs?: string[];
  referenceUrl?: string;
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
    attachedSlugs: cleanSlugList(input.attachedSlugs),
    referenceUrl: cleanRefUrl(input.referenceUrl),
    studioReply: '',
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
        const data = d.data() as Partial<InquiryRecord>;
        return {
          attachedSlugs: [],
          referenceUrl: '',
          studioReply: '',
          ...data,
          id: d.id,
          dateLabel: formatTs(data.createdAt),
        } as InquiryRecord;
      })
      .sort((a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function updateMyInquiry(
  inquiryId: string,
  patch: {
    brief: string;
    budget: string;
    start: string;
    attachedSlugs?: string[];
    referenceUrl?: string;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const path = `inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), {
      brief: cleanStr(patch.brief, 2500),
      budget: cleanStr(patch.budget, 60) || 'Not specified',
      start: cleanStr(patch.start, 60) || 'Flexible',
      attachedSlugs: cleanSlugList(patch.attachedSlugs),
      referenceUrl: cleanRefUrl(patch.referenceUrl),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
        const data = d.data() as Partial<InquiryRecord>;
        return {
          attachedSlugs: [],
          referenceUrl: '',
          studioReply: '',
          ...data,
          id: d.id,
          dateLabel: formatTs(data.createdAt),
        } as InquiryRecord;
      })
      .sort((a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function updateInquiryStatusAdmin(
  inquiryId: string,
  status: 'received' | 'in_review' | 'scheduled' | 'archived',
  assignedCity: 'New York' | 'Lisbon' | 'Both studios',
  studioReply?: string
): Promise<void> {
  const path = `inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), {
      status,
      assignedCity,
      studioReply: cleanStr(studioReply ?? '', 2000),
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

/* ---------- Public Comments API & Admin Moderation ---------- */
async function getComments(slug: string): Promise<CommentRecord[]> {
  const safeSlug = preserveSlugId(slug);
  const path = `discussions/${safeSlug}/comments`;
  try {
    const q = query(collection(db, path), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Omit<CommentRecord, 'id'>;
        return { id: d.id, ...data, dateLabel: formatTs(data.createdAt) };
      })
      .sort((a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function getAllCommentsAdmin(slugs: string[]): Promise<CommentRecord[]> {
  if (!auth.currentUser || !isAdminFlag) return [];
  const uniqueSlugs = Array.from(new Set(slugs.map(preserveSlugId).filter((s) => ID_RE.test(s)))).slice(0, 60);
  const results = await Promise.all(
    uniqueSlugs.map(async (slug) => {
      try {
        const snap = await getDocs(query(collection(db, 'discussions', slug, 'comments'), limit(20)));
        return snap.docs.map((d) => {
          const data = d.data() as Omit<CommentRecord, 'id'>;
          return { id: d.id, ...data, dateLabel: formatTs(data.createdAt) };
        });
      } catch {
        return [] as CommentRecord[];
      }
    })
  );
  return results.flat().sort((a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt));
}

async function addComment(slug: string, text: string): Promise<CommentRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('AUTH_REQUIRED');
  const safeSlug = preserveSlugId(slug);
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
  const safeSlug = preserveSlugId(slug);
  const path = `discussions/${safeSlug}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Newsletter API & Admin Export ---------- */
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
  try {
    const snap = await getDoc(doc(db, 'newsletter', user.uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<NewsletterRecord, 'id'>) };
  } catch {
    return null;
  }
}

async function getAllNewsletterAdmin(): Promise<NewsletterRecord[]> {
  if (!auth.currentUser || !isAdminFlag) return [];
  const path = 'newsletter';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Omit<NewsletterRecord, 'id'>;
        return { id: d.id, ...data, dateLabel: formatTs(data.createdAt) };
      })
      .sort((a, b) => tsSeconds(b.createdAt) - tsSeconds(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function deleteNewsletterAdmin(subId: string): Promise<void> {
  const path = `newsletter/${subId}`;
  try {
    await deleteDoc(doc(db, 'newsletter', subId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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

/* ---------- Studio CMS Admin API ---------- */
async function upsertCaseStudy(input: {
  slug?: string;
  client: string;
  title: string;
  year: number;
  city: string;
  disciplines: string[];
  dek: string;
  summary: string;
  role?: string;
  markets?: string;
  duration?: string;
  team?: string;
  imageUrl?: string;
  outcomeNum?: number;
  outcomeUnit?: string;
  outcomeLabel?: string;
}): Promise<CaseStudyRecord> {
  if (!auth.currentUser || !isAdminFlag) throw new Error('Admin access required.');
  const client = cleanStr(input.client, 100);
  const title = cleanStr(input.title, 160);
  if (!client || !title) throw new Error('Client and project title are required.');
  const slug = makeSlugId(input.slug || `${client}-${title}`);
  const disciplines = (input.disciplines || [])
    .map((d) => cleanStr(d, 40))
    .filter(Boolean)
    .slice(0, 4);
  if (!disciplines.length) throw new Error('Select at least one discipline.');
  const yearNum = Math.min(2100, Math.max(2000, Number(input.year) || new Date().getFullYear()));
  const dek = cleanStr(input.dek, 500);
  const summary = cleanStr(input.summary, 2000);
  if (!dek || !summary) throw new Error('Dek and project summary are required.');

  const path = `case_studies/${slug}`;
  const ref = doc(db, 'case_studies', slug);
  try {
    const existing = await getDoc(ref);
    const baseData = {
      slug,
      client,
      title,
      year: yearNum,
      city: cleanStr(input.city, 80) || 'New York',
      disciplines,
      dek,
      summary,
      role: cleanStr(input.role || disciplines.join(', '), 120),
      markets: cleanStr(input.markets || 'Global', 120),
      duration: cleanStr(input.duration || '6 months', 80),
      team: cleanStr(input.team || 'Carvalho & Reyes', 120),
      imageUrl: cleanStr(input.imageUrl || '', 500),
      outcomeNum: Number.isFinite(Number(input.outcomeNum)) ? Number(input.outcomeNum) : 100,
      outcomeUnit: cleanStr(input.outcomeUnit || '%', 16),
      outcomeLabel: cleanStr(input.outcomeLabel || 'Client outcome', 80),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, baseData);
    } else {
      await setDoc(ref, {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    }
    await refreshCms();
    return baseData as CaseStudyRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteCaseStudy(slug: string): Promise<void> {
  if (!auth.currentUser || !isAdminFlag) throw new Error('Admin access required.');
  const safeSlug = makeSlugId(slug);
  const path = `case_studies/${safeSlug}`;
  try {
    await deleteDoc(doc(db, 'case_studies', safeSlug));
    await refreshCms();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function upsertJournalPost(input: {
  slug?: string;
  title: string;
  topic: 'Strategy' | 'Photography' | 'Material' | 'Craft';
  city: 'New York' | 'Lisbon';
  dateLabel?: string;
  readMin?: number;
  author: string;
  dek: string;
  pullQuote?: string;
  bodyText: string;
  imageUrl?: string;
}): Promise<JournalPostRecord> {
  if (!auth.currentUser || !isAdminFlag) throw new Error('Admin access required.');
  const title = cleanStr(input.title, 160);
  const author = cleanStr(input.author, 100);
  const dek = cleanStr(input.dek, 500);
  const bodyText = cleanStr(input.bodyText, 6000);
  if (!title || !author || !dek || !bodyText) {
    throw new Error('Title, author, summary dek, and essay body are required.');
  }
  const slug = makeSlugId(input.slug || title);
  const allowedTopics = ['Strategy', 'Photography', 'Material', 'Craft'] as const;
  const topic = allowedTopics.includes(input.topic) ? input.topic : 'Strategy';
  const city: 'New York' | 'Lisbon' = input.city === 'Lisbon' ? 'Lisbon' : 'New York';
  const readMin = Math.min(60, Math.max(1, Math.round(Number(input.readMin) || 4)));
  const dateLabel =
    cleanStr(input.dateLabel, 40) ||
    new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const path = `journal_posts/${slug}`;
  const ref = doc(db, 'journal_posts', slug);
  try {
    const existing = await getDoc(ref);
    const baseData = {
      slug,
      title,
      topic,
      city,
      dateLabel,
      readMin,
      author,
      dek,
      pullQuote: cleanStr(input.pullQuote || dek, 400),
      bodyText,
      imageUrl: cleanStr(input.imageUrl || '', 500),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, baseData);
    } else {
      await setDoc(ref, {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    }
    await refreshCms();
    return baseData as JournalPostRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteJournalPost(slug: string): Promise<void> {
  if (!auth.currentUser || !isAdminFlag) throw new Error('Admin access required.');
  const safeSlug = makeSlugId(slug);
  const path = `journal_posts/${safeSlug}`;
  try {
    await deleteDoc(doc(db, 'journal_posts', safeSlug));
    await refreshCms();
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
  refreshCms,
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
  updateMyInquiry,
  getAllInquiriesAdmin,
  updateInquiryStatusAdmin,
  deleteInquiry,
  getComments,
  getAllCommentsAdmin,
  addComment,
  deleteComment,
  subscribeNewsletter,
  getMyNewsletterSub,
  getAllNewsletterAdmin,
  deleteNewsletterAdmin,
  updateMyNewsletterCity,
  unsubscribeNewsletter,
  getPublishedCaseStudies,
  upsertCaseStudy,
  deleteCaseStudy,
  getPublishedJournalPosts,
  upsertJournalPost,
  deleteJournalPost,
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
