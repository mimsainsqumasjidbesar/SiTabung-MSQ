import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  createSecondaryAuthAccount,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  AppMode,
  BankDeposit,
  BankDepositDestinationType,
  ClassRoom,
  MadrasahSettings,
  SavingsTransaction,
  Student,
  StudentStatus,
  TransactionType,
  UserProfile,
} from '../types';
import { buildSeedDataset, DEFAULT_SETTINGS } from '../data/seedData';
import { sanitizeId } from '../utils/formatters';

const DEMO_STORAGE_KEY = 'sitabung_msq_demo_db_v1';
const PUBLIC_BRANDING_CACHE_KEY = 'sitabung_msq_public_branding_v1';

export type PublicMadrasahBranding = Pick<
  MadrasahSettings,
  'supervisingBody' | 'schoolName' | 'academicYear' | 'logoUrl'
>;

export function loadCachedBranding(): Partial<PublicMadrasahBranding> {
  try {
    const raw = localStorage.getItem(PUBLIC_BRANDING_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PublicMadrasahBranding>;
    if (!parsed || typeof parsed !== 'object') return {};
    return {
      supervisingBody:
        typeof parsed.supervisingBody === 'string' ? parsed.supervisingBody : undefined,
      schoolName: typeof parsed.schoolName === 'string' ? parsed.schoolName : undefined,
      academicYear:
        typeof parsed.academicYear === 'string' ? parsed.academicYear : undefined,
      logoUrl: typeof parsed.logoUrl === 'string' ? parsed.logoUrl : undefined,
    };
  } catch {
    return {};
  }
}

export function saveCachedBranding(settings: Partial<PublicMadrasahBranding>): void {
  const payload: PublicMadrasahBranding = {
    supervisingBody: (settings.supervisingBody ?? '').trim().slice(0, 150),
    schoolName: (settings.schoolName ?? '').trim().slice(0, 150),
    academicYear: (settings.academicYear ?? '').trim().slice(0, 30),
    logoUrl: (settings.logoUrl ?? '').slice(0, 150000),
  };
  try {
    localStorage.setItem(PUBLIC_BRANDING_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Retry without logo if storage quota is exceeded by a large data URL
    try {
      localStorage.setItem(
        PUBLIC_BRANDING_CACHE_KEY,
        JSON.stringify({ ...payload, logoUrl: '' }),
      );
    } catch {
      // ignore storage errors
    }
  }
}

interface DemoDatabaseState {
  settings: MadrasahSettings;
  classes: ClassRoom[];
  users: UserProfile[];
  students: Student[];
  transactions: SavingsTransaction[];
  bankDeposits: BankDeposit[];
  bankDepositsPermissionDenied?: boolean;
}

function timestampToIso(val: unknown): string {
  if (!val) return '';
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return '';
}

export function loadDemoState(): DemoDatabaseState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDatabaseState;
      if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.classes)) {
        return {
          ...parsed,
          bankDeposits: Array.isArray(parsed.bankDeposits) ? parsed.bankDeposits : [],
        };
      }
    }
  } catch {
    // ignore corrupted cache
  }
  const seeded = buildSeedDataset();
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

export function saveDemoState(state: DemoDatabaseState): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
}

export function resetDemoState(): DemoDatabaseState {
  const seeded = buildSeedDataset();
  saveDemoState(seeded);
  return seeded;
}

// ---------------------------------------------------------------------------
// Load All Accessible Data
// ---------------------------------------------------------------------------
export async function fetchWorkspaceData(
  mode: AppMode,
  currentUser: UserProfile,
): Promise<DemoDatabaseState> {
  if (mode === 'demo') {
    const state = loadDemoState();
    if (currentUser.role === 'wali_kelas' && currentUser.assignedClassId) {
      return {
        settings: state.settings,
        classes: state.classes.filter((c) => c.id === currentUser.assignedClassId),
        users: state.users.filter((u) => u.uid === currentUser.uid),
        students: state.students.filter((s) => s.classId === currentUser.assignedClassId),
        transactions: state.transactions.filter(
          (t) => t.classId === currentUser.assignedClassId,
        ),
        bankDeposits: (state.bankDeposits || []).filter(
          (b) => b.classId === currentUser.assignedClassId,
        ),
      };
    }
    return {
      ...state,
      bankDeposits: state.bankDeposits || [],
    };
  }

  // Firebase mode
  let settings: MadrasahSettings = { ...DEFAULT_SETTINGS };
  try {
    const settingsSnap = await getDoc(doc(db, 'settings', 'madrasah'));
    if (settingsSnap.exists()) {
      const d = settingsSnap.data();
      settings = {
        supervisingBody:
          d.supervisingBody !== undefined
            ? String(d.supervisingBody)
            : DEFAULT_SETTINGS.supervisingBody,
        schoolName: String(d.schoolName || DEFAULT_SETTINGS.schoolName),
        nsm: String(d.nsm || ''),
        npsn: String(d.npsn || ''),
        address: String(d.address || ''),
        academicYear: String(d.academicYear || DEFAULT_SETTINGS.academicYear),
        principalName: String(d.principalName || DEFAULT_SETTINGS.principalName),
        principalNip: String(d.principalNip || ''),
        treasurerName: String(d.treasurerName || DEFAULT_SETTINGS.treasurerName),
        treasurerNip: String(d.treasurerNip || ''),
        logoUrl: String(d.logoUrl || DEFAULT_SETTINGS.logoUrl),
        updatedAt: timestampToIso(d.updatedAt),
        updatedBy: String(d.updatedBy || ''),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/madrasah');
  }

  let classes: ClassRoom[] = [];
  try {
    const classQuery =
      currentUser.role === 'wali_kelas' && currentUser.assignedClassId
        ? query(
            collection(db, 'classes'),
            where('id', '==', currentUser.assignedClassId),
            limit(50),
          )
        : query(collection(db, 'classes'), limit(100));
    const snap = await getDocs(classQuery);
    classes = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        name: String(d.name || ''),
        grade: String(d.grade || ''),
        homeroomTeacherId: String(d.homeroomTeacherId || ''),
        homeroomTeacherName: String(d.homeroomTeacherName || ''),
        academicYear: String(d.academicYear || settings.academicYear),
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    });
    classes.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'classes');
  }

  let users: UserProfile[] = [currentUser];
  if (currentUser.role === 'admin') {
    try {
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(200)));
      users = usersSnap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid || docSnap.id),
          name: String(d.name || ''),
          email: String(d.email || ''),
          nip: String(d.nip || ''),
          phone: String(d.phone || ''),
          role: d.role === 'admin' ? 'admin' : 'wali_kelas',
          requestedRole: d.requestedRole === 'admin' ? 'admin' : 'wali_kelas',
          taskDescription: String(d.taskDescription || ''),
          assignedClassId: String(d.assignedClassId || ''),
          assignedClassName: String(d.assignedClassName || ''),
          isActive: Boolean(d.isActive),
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        };
      });
      users.sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? 1 : -1;
        if (!a.isActive && !b.isActive) {
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        }
        if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
        return a.name.localeCompare(b.name, 'id');
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }
  }

  let students: Student[] = [];
  try {
    const stuQuery =
      currentUser.role === 'wali_kelas' && currentUser.assignedClassId
        ? query(
            collection(db, 'students'),
            where('classId', '==', currentUser.assignedClassId),
            limit(500),
          )
        : query(collection(db, 'students'), limit(1000));
    const stuSnap = await getDocs(stuQuery);
    students = stuSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        nis: String(d.nis || ''),
        nisn: String(d.nisn || ''),
        fullName: String(d.fullName || ''),
        gender: d.gender === 'P' ? 'P' : 'L',
        classId: String(d.classId || ''),
        className: String(d.className || ''),
        guardianName: String(d.guardianName || ''),
        guardianPhone: String(d.guardianPhone || ''),
        status: (d.status as StudentStatus) || 'aktif',
        balance: Number(d.balance || 0),
        totalDeposit: Number(d.totalDeposit || 0),
        totalWithdraw: Number(d.totalWithdraw || 0),
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    });
    students.sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'students');
  }

  let transactions: SavingsTransaction[] = [];
  try {
    const txQuery =
      currentUser.role === 'wali_kelas' && currentUser.assignedClassId
        ? query(
            collection(db, 'transactions'),
            where('classId', '==', currentUser.assignedClassId),
            limit(1000),
          )
        : query(collection(db, 'transactions'), limit(2000));
    const txSnap = await getDocs(txQuery);
    transactions = txSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        studentId: String(d.studentId || ''),
        studentName: String(d.studentName || ''),
        studentNis: String(d.studentNis || ''),
        classId: String(d.classId || ''),
        className: String(d.className || ''),
        type: d.type === 'withdraw' ? 'withdraw' : 'deposit',
        amount: Number(d.amount || 0),
        balanceBefore: Number(d.balanceBefore || 0),
        balanceAfter: Number(d.balanceAfter || 0),
        date: String(d.date || ''),
        monthKey: String(d.monthKey || ''),
        note: String(d.note || ''),
        recordedBy: String(d.recordedBy || ''),
        recordedByName: String(d.recordedByName || ''),
        isOverdraftOverride: Boolean(d.isOverdraftOverride),
        overrideReason: String(d.overrideReason || ''),
        status: d.status === 'cancelled' ? 'cancelled' : 'valid',
        cancelledAt: d.cancelledAt ? timestampToIso(d.cancelledAt) : null,
        cancelledBy: String(d.cancelledBy || ''),
        cancelReason: String(d.cancelReason || ''),
        createdAt: timestampToIso(d.createdAt),
      };
    });
    transactions.sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'transactions');
  }

  let bankDeposits: BankDeposit[] = [];
  let bankDepositsPermissionDenied = false;
  try {
    const bdQuery =
      currentUser.role === 'wali_kelas' && currentUser.assignedClassId
        ? query(
            collection(db, 'bank_deposits'),
            where('classId', '==', currentUser.assignedClassId),
            limit(500),
          )
        : query(collection(db, 'bank_deposits'), limit(1000));
    const bdSnap = await getDocs(bdQuery);
    bankDeposits = bdSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        studentId: String(d.studentId || ''),
        studentName: String(d.studentName || ''),
        studentNis: String(d.studentNis || ''),
        classId: String(d.classId || ''),
        className: String(d.className || ''),
        destinationType:
          d.destinationType === 'pihak_ketiga' ? 'pihak_ketiga' : 'bank',
        destinationName: String(d.destinationName || ''),
        accountNumber: String(d.accountNumber || ''),
        referenceNumber: String(d.referenceNumber || ''),
        amount: Number(d.amount || 0),
        mainSavingsSnapshot: Number(d.mainSavingsSnapshot || 0),
        date: String(d.date || ''),
        monthKey: String(d.monthKey || ''),
        note: String(d.note || ''),
        recordedBy: String(d.recordedBy || ''),
        recordedByName: String(d.recordedByName || ''),
        status: d.status === 'cancelled' ? 'cancelled' : 'valid',
        cancelledAt: d.cancelledAt ? timestampToIso(d.cancelledAt) : null,
        cancelledBy: String(d.cancelledBy || ''),
        cancelReason: String(d.cancelReason || ''),
        createdAt: timestampToIso(d.createdAt),
      };
    });
    bankDeposits.sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (
      code === 'permission-denied' ||
      msg.includes('missing or insufficient permissions') ||
      msg.includes('permission_denied')
    ) {
      // Do not block the entire workspace if the external Firebase project's
      // Firestore rules haven't published the new bank_deposits match block yet.
      bankDepositsPermissionDenied = true;
      console.warn(
        '[SiTabung MSQ] Akses koleksi bank_deposits ditolak oleh Firestore Rules. Perbarui aturan keamanan di Firebase Console agar fitur Setor Bank / Pihak Ke-3 aktif.',
      );
    } else {
      handleFirestoreError(err, OperationType.LIST, 'bank_deposits');
    }
  }

  return {
    settings,
    classes,
    users,
    students,
    transactions,
    bankDeposits,
    bankDepositsPermissionDenied,
  };
}

// ---------------------------------------------------------------------------
// Bank & Third-Party Deposits (strictly separate from main student balances)
// ---------------------------------------------------------------------------
export interface BankDepositInput {
  studentId: string;
  studentName: string;
  studentNis?: string;
  classId: string;
  className: string;
  destinationType: BankDepositDestinationType;
  destinationName: string;
  accountNumber?: string;
  referenceNumber?: string;
  amount: number;
  mainSavingsSnapshot: number;
  date: string; // YYYY-MM-DD
  note: string;
}

export async function recordBankDeposit(
  mode: AppMode,
  actor: UserProfile,
  input: BankDepositInput,
): Promise<BankDeposit> {
  if (!input.studentId || !input.studentName.trim()) {
    throw new Error('Siswa wajib dipilih untuk mencatat setoran bank/pihak ketiga.');
  }
  const cleanAmount = Math.round(Number(input.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 1000000000) {
    throw new Error('Nominal setoran ke bank/pihak ketiga harus lebih dari Rp 0.');
  }
  const cleanDestination = input.destinationName.trim().slice(0, 120);
  if (cleanDestination.length < 2) {
    throw new Error('Nama bank atau pihak ketiga wajib diisi minimal 2 huruf.');
  }
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const monthKey = cleanDate.slice(0, 7);

  // Wali kelas is strictly scoped to their assigned class
  const classId =
    actor.role === 'wali_kelas' && actor.assignedClassId
      ? sanitizeId(actor.assignedClassId)
      : sanitizeId(input.classId);
  const className =
    actor.role === 'wali_kelas' && actor.assignedClassName
      ? actor.assignedClassName.trim().slice(0, 60)
      : input.className.trim().slice(0, 60);

  const safeSnapshot = Math.max(0, Math.round(Number(input.mainSavingsSnapshot) || 0));
  const id = sanitizeId(`bd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const recordedBy = mode === 'firebase' ? auth.currentUser?.uid || actor.uid : actor.uid;

  const newRecord: BankDeposit = {
    id,
    studentId: sanitizeId(input.studentId),
    studentName: input.studentName.trim().slice(0, 120),
    studentNis: (input.studentNis || '').trim().slice(0, 30),
    classId,
    className,
    destinationType: input.destinationType === 'pihak_ketiga' ? 'pihak_ketiga' : 'bank',
    destinationName: cleanDestination,
    accountNumber: (input.accountNumber || '').trim().slice(0, 60),
    referenceNumber: (input.referenceNumber || '').trim().slice(0, 60),
    amount: cleanAmount,
    mainSavingsSnapshot: safeSnapshot,
    date: cleanDate,
    monthKey,
    note: input.note.trim().slice(0, 300),
    recordedBy: recordedBy.slice(0, 128),
    recordedByName: actor.name.trim().slice(0, 120),
    status: 'valid',
    cancelledAt: null,
    cancelledBy: '',
    cancelReason: '',
  };

  if (mode === 'demo') {
    const state = loadDemoState();
    const recordWithTime: BankDeposit = {
      ...newRecord,
      createdAt: new Date().toISOString(),
    };
    state.bankDeposits = [recordWithTime, ...(state.bankDeposits || [])];
    saveDemoState(state);
    return recordWithTime;
  }

  const path = `bank_deposits/${id}`;
  try {
    await setDoc(doc(db, 'bank_deposits', id), {
      ...newRecord,
      createdAt: serverTimestamp(),
    });
    return {
      ...newRecord,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function cancelBankDeposit(
  mode: AppMode,
  actor: UserProfile,
  depositId: string,
  reason: string,
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Alasan pembatalan wajib diisi minimal 3 karakter.');
  }

  if (mode === 'demo') {
    const state = loadDemoState();
    const idx = (state.bankDeposits || []).findIndex((b) => b.id === depositId);
    if (idx < 0) throw new Error('Catatan setoran bank/pihak ketiga tidak ditemukan.');
    const target = state.bankDeposits[idx];
    if (
      actor.role === 'wali_kelas' &&
      actor.assignedClassId &&
      target.classId !== actor.assignedClassId
    ) {
      throw new Error('Anda hanya dapat membatalkan setoran untuk kelas binaan Anda sendiri.');
    }
    if (target.status === 'cancelled') {
      throw new Error('Catatan setoran ini sudah pernah dibatalkan.');
    }
    state.bankDeposits[idx] = {
      ...target,
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
      cancelledBy: actor.uid,
      cancelReason: cleanReason,
    };
    saveDemoState(state);
    return;
  }

  const path = `bank_deposits/${depositId}`;
  try {
    await updateDoc(doc(db, 'bank_deposits', depositId), {
      status: 'cancelled',
      cancelledAt: serverTimestamp(),
      cancelledBy: auth.currentUser?.uid || actor.uid,
      cancelReason: cleanReason,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Settings Mutations
// ---------------------------------------------------------------------------
export async function saveMadrasahSettings(
  mode: AppMode,
  actor: UserProfile,
  payload: MadrasahSettings,
): Promise<void> {
  if (mode === 'demo') {
    const state = loadDemoState();
    state.settings = {
      ...payload,
      updatedAt: new Date().toISOString(),
      updatedBy: actor.uid,
    };
    saveDemoState(state);
    return;
  }

  const path = 'settings/madrasah';
  try {
    await setDoc(doc(db, 'settings', 'madrasah'), {
      supervisingBody: (payload.supervisingBody ?? '').trim().slice(0, 150),
      schoolName: payload.schoolName.trim().slice(0, 150),
      nsm: payload.nsm.trim().slice(0, 50),
      npsn: payload.npsn.trim().slice(0, 50),
      address: payload.address.trim().slice(0, 300),
      academicYear: payload.academicYear.trim().slice(0, 30),
      principalName: payload.principalName.trim().slice(0, 120),
      principalNip: (payload.principalNip || '').trim().slice(0, 50),
      treasurerName: payload.treasurerName.trim().slice(0, 120),
      treasurerNip: (payload.treasurerNip || '').trim().slice(0, 50),
      logoUrl: (payload.logoUrl || '').slice(0, 150000),
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser?.uid || actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// ClassRoom Mutations
// ---------------------------------------------------------------------------
export async function upsertClassRoom(
  mode: AppMode,
  cls: ClassRoom,
  isNew: boolean,
): Promise<ClassRoom> {
  const id = sanitizeId(cls.id || `kelas_${cls.name.toLowerCase()}`);
  if (mode === 'demo') {
    const state = loadDemoState();
    const now = new Date().toISOString();
    const next: ClassRoom = {
      ...cls,
      id,
      createdAt: cls.createdAt || now,
      updatedAt: now,
    };
    const idx = state.classes.findIndex((c) => c.id === id);
    if (idx >= 0) state.classes[idx] = next;
    else state.classes.push(next);
    saveDemoState(state);
    return next;
  }

  const path = `classes/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'classes', id), {
        id,
        name: cls.name.trim().slice(0, 60),
        grade: cls.grade.trim().slice(0, 20),
        homeroomTeacherId: (cls.homeroomTeacherId || '').slice(0, 128),
        homeroomTeacherName: (cls.homeroomTeacherName || '').slice(0, 120),
        academicYear: cls.academicYear.trim().slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'classes', id), {
        name: cls.name.trim().slice(0, 60),
        grade: cls.grade.trim().slice(0, 20),
        homeroomTeacherId: (cls.homeroomTeacherId || '').slice(0, 128),
        homeroomTeacherName: (cls.homeroomTeacherName || '').slice(0, 120),
        academicYear: cls.academicYear.trim().slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...cls, id };
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeClassRoom(mode: AppMode, classId: string): Promise<void> {
  if (mode === 'demo') {
    const state = loadDemoState();
    state.classes = state.classes.filter((c) => c.id !== classId);
    saveDemoState(state);
    return;
  }
  try {
    await deleteDoc(doc(db, 'classes', classId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `classes/${classId}`);
  }
}

// ---------------------------------------------------------------------------
// Student Mutations
// ---------------------------------------------------------------------------
export async function saveStudent(
  mode: AppMode,
  actor: UserProfile,
  studentInput: Omit<Student, 'id' | 'totalDeposit' | 'totalWithdraw'> & {
    id?: string;
    initialBalance?: number;
  },
  isNew: boolean,
): Promise<Student> {
  const id = sanitizeId(studentInput.id || `stu_${studentInput.nis}_${Date.now().toString(36)}`);
  const initialBal = isNew ? Math.max(0, Number(studentInput.initialBalance || 0)) : Number(studentInput.balance || 0);

  if (mode === 'demo') {
    const state = loadDemoState();
    const now = new Date().toISOString();
    if (isNew) {
      const created: Student = {
        id,
        nis: studentInput.nis.trim(),
        nisn: (studentInput.nisn || '').trim(),
        fullName: studentInput.fullName.trim(),
        gender: studentInput.gender,
        classId: studentInput.classId,
        className: studentInput.className,
        guardianName: studentInput.guardianName.trim(),
        guardianPhone: (studentInput.guardianPhone || '').trim(),
        status: studentInput.status,
        balance: initialBal,
        totalDeposit: initialBal,
        totalWithdraw: 0,
        createdAt: now,
        updatedAt: now,
      };
      state.students.push(created);
      if (initialBal > 0) {
        const today = now.slice(0, 10);
        state.transactions.unshift({
          id: `tx_${Date.now().toString(36)}`,
          studentId: id,
          studentName: created.fullName,
          studentNis: created.nis,
          classId: created.classId,
          className: created.className,
          type: 'deposit',
          amount: initialBal,
          balanceBefore: 0,
          balanceAfter: initialBal,
          date: today,
          monthKey: today.slice(0, 7),
          note: 'Saldo awal pendaftaran siswa',
          recordedBy: actor.uid,
          recordedByName: actor.name,
          isOverdraftOverride: false,
          overrideReason: '',
          status: 'valid',
          cancelledAt: null,
          cancelledBy: '',
          cancelReason: '',
          createdAt: now,
        });
      }
      saveDemoState(state);
      return created;
    } else {
      const idx = state.students.findIndex((s) => s.id === id);
      if (idx === -1) throw new Error('Data siswa tidak ditemukan.');
      const existing = state.students[idx];
      const updated: Student = {
        ...existing,
        nis: studentInput.nis.trim(),
        nisn: (studentInput.nisn || '').trim(),
        fullName: studentInput.fullName.trim(),
        gender: studentInput.gender,
        classId: studentInput.classId,
        className: studentInput.className,
        guardianName: studentInput.guardianName.trim(),
        guardianPhone: (studentInput.guardianPhone || '').trim(),
        status: studentInput.status,
        updatedAt: now,
      };
      state.students[idx] = updated;
      saveDemoState(state);
      return updated;
    }
  }

  // Firebase mode
  const stuRef = doc(db, 'students', id);
  try {
    if (isNew) {
      const batch = writeBatch(db);
      batch.set(stuRef, {
        id,
        nis: studentInput.nis.trim().slice(0, 30),
        nisn: (studentInput.nisn || '').trim().slice(0, 30),
        fullName: studentInput.fullName.trim().slice(0, 120),
        gender: studentInput.gender,
        classId: studentInput.classId,
        className: studentInput.className.slice(0, 60),
        guardianName: studentInput.guardianName.trim().slice(0, 120),
        guardianPhone: (studentInput.guardianPhone || '').trim().slice(0, 30),
        status: studentInput.status,
        balance: initialBal,
        totalDeposit: initialBal,
        totalWithdraw: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (initialBal > 0) {
        const txId = sanitizeId(`tx_init_${id}_${Date.now().toString(36)}`);
        const today = new Date().toISOString().slice(0, 10);
        batch.set(doc(db, 'transactions', txId), {
          id: txId,
          studentId: id,
          studentName: studentInput.fullName.trim().slice(0, 120),
          studentNis: studentInput.nis.trim().slice(0, 30),
          classId: studentInput.classId,
          className: studentInput.className.slice(0, 60),
          type: 'deposit',
          amount: initialBal,
          balanceBefore: 0,
          balanceAfter: initialBal,
          date: today,
          monthKey: today.slice(0, 7),
          note: 'Saldo awal pendaftaran siswa',
          recordedBy: auth.currentUser?.uid || actor.uid,
          recordedByName: actor.name.slice(0, 120),
          isOverdraftOverride: false,
          overrideReason: '',
          status: 'valid',
          cancelledAt: null,
          cancelledBy: '',
          cancelReason: '',
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return {
        id,
        nis: studentInput.nis.trim(),
        nisn: (studentInput.nisn || '').trim(),
        fullName: studentInput.fullName.trim(),
        gender: studentInput.gender,
        classId: studentInput.classId,
        className: studentInput.className,
        guardianName: studentInput.guardianName.trim(),
        guardianPhone: (studentInput.guardianPhone || '').trim(),
        status: studentInput.status,
        balance: initialBal,
        totalDeposit: initialBal,
        totalWithdraw: 0,
      };
    } else {
      const updatePayload: Record<string, unknown> = {
        nis: studentInput.nis.trim().slice(0, 30),
        nisn: (studentInput.nisn || '').trim().slice(0, 30),
        fullName: studentInput.fullName.trim().slice(0, 120),
        gender: studentInput.gender,
        guardianName: studentInput.guardianName.trim().slice(0, 120),
        guardianPhone: (studentInput.guardianPhone || '').trim().slice(0, 30),
        status: studentInput.status,
        updatedAt: serverTimestamp(),
      };
      if (actor.role === 'admin') {
        updatePayload.classId = studentInput.classId;
        updatePayload.className = studentInput.className.slice(0, 60);
      }
      await updateDoc(stuRef, updatePayload);
      return {
        ...(studentInput as Student),
        id,
      };
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `students/${id}`);
  }
}

export async function removeStudent(mode: AppMode, studentId: string): Promise<void> {
  if (mode === 'demo') {
    const state = loadDemoState();
    state.students = state.students.filter((s) => s.id !== studentId);
    saveDemoState(state);
    return;
  }
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `students/${studentId}`);
  }
}

// ---------------------------------------------------------------------------
// Bulk Import Students & Teachers
// ---------------------------------------------------------------------------
export interface ImportedStudentRow {
  nis: string;
  nisn: string;
  fullName: string;
  gender: 'L' | 'P';
  className: string;
  guardianName: string;
  guardianPhone: string;
  status: StudentStatus;
  initialBalance: number;
}

export interface ImportedTeacherRow {
  name: string;
  email: string;
  nip: string;
  phone: string;
  role: 'admin' | 'wali_kelas';
  assignedClassName: string;
  isActive: boolean;
}

export async function bulkImportTeachers(
  mode: AppMode,
  actor: UserProfile,
  rows: ImportedTeacherRow[],
  existingClasses: ClassRoom[],
  academicYear: string,
): Promise<number> {
  const classMap = new Map<string, ClassRoom>();
  existingClasses.forEach((c) => classMap.set(c.name.trim().toLowerCase(), c));

  const missingClasses: ClassRoom[] = [];
  for (const r of rows) {
    if (r.role === 'wali_kelas' && r.assignedClassName) {
      const key = r.assignedClassName.trim().toLowerCase();
      if (!classMap.has(key)) {
        const id = sanitizeId(`kelas_${key}`);
        const gradeDigit = r.assignedClassName.match(/\d+/)?.[0] || '1';
        const newCls: ClassRoom = {
          id,
          name: r.assignedClassName.trim(),
          grade: `Kelas ${gradeDigit}`,
          homeroomTeacherId: '',
          homeroomTeacherName: '',
          academicYear,
        };
        classMap.set(key, newCls);
        missingClasses.push(newCls);
      }
    }
  }

  if (mode === 'demo') {
    const state = loadDemoState();
    const now = new Date().toISOString();
    missingClasses.forEach((c) => state.classes.push({ ...c, createdAt: now, updatedAt: now }));
    rows.forEach((r, idx) => {
      const cls = r.role === 'wali_kelas' && r.assignedClassName ? classMap.get(r.assignedClassName.trim().toLowerCase()) : null;
      const uid = sanitizeId(`teacher_${r.email}_${idx}`);
      state.users.push({
        uid,
        name: r.name,
        email: r.email,
        nip: r.nip,
        phone: r.phone,
        role: r.role,
        requestedRole: r.role,
        taskDescription: r.role === 'admin' ? 'Admin / Bendahara Madrasah · Pengelola Keuangan' : `Wali Kelas ${cls?.name || r.assignedClassName}`,
        assignedClassId: cls?.id || '',
        assignedClassName: cls?.name || (r.role === 'wali_kelas' ? r.assignedClassName : 'Semua Kelas'),
        isActive: r.isActive,
      });
    });
    saveDemoState(state);
    return rows.length;
  }

  let count = 0;
  for (const r of rows) {
    const cls = r.role === 'wali_kelas' && r.assignedClassName ? classMap.get(r.assignedClassName.trim().toLowerCase()) : null;
    try {
      const password = 'Password123!';
      const uid = await createSecondaryAuthAccount(r.email.trim().toLowerCase(), password);
      const cleanTask = r.role === 'admin' ? 'Admin / Bendahara Madrasah · Pengelola Keuangan' : `Wali Kelas ${cls?.name || r.assignedClassName}`;
      await setDoc(doc(db, 'users', uid), {
        uid,
        name: r.name.trim().slice(0, 120),
        email: r.email.trim().toLowerCase().slice(0, 150),
        nip: (r.nip || '').trim().slice(0, 50),
        phone: (r.phone || '').trim().slice(0, 30),
        role: r.role,
        requestedRole: r.role,
        taskDescription: cleanTask,
        assignedClassId: r.role === 'wali_kelas' ? (cls?.id || '').slice(0, 64) : '',
        assignedClassName: r.role === 'wali_kelas' ? (cls?.name || r.assignedClassName || '').slice(0, 60) : 'Semua Kelas',
        isActive: r.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    } catch (err) {
      console.error('Failed to import teacher:', r.email, err);
    }
  }
  return count;
}

export async function bulkImportStudents(
  mode: AppMode,
  actor: UserProfile,
  rows: ImportedStudentRow[],
  existingClasses: ClassRoom[],
  academicYear: string,
): Promise<number> {
  if (actor.role === 'wali_kelas' && actor.assignedClassName) {
    for (const r of rows) {
      if (r.className.trim().toLowerCase() !== actor.assignedClassName.trim().toLowerCase()) {
        throw new Error(
          `Wali kelas ${actor.name} hanya dapat mengimport siswa untuk kelas binaan ${actor.assignedClassName} (ditemukan kelas ${r.className}).`,
        );
      }
    }
  }

  // Ensure all referenced class names exist or create them first
  const classMap = new Map<string, ClassRoom>();
  existingClasses.forEach((c) => classMap.set(c.name.trim().toLowerCase(), c));

  const missingClasses: ClassRoom[] = [];
  for (const r of rows) {
    const key = r.className.trim().toLowerCase();
    if (!classMap.has(key)) {
      const id = sanitizeId(`kelas_${key}`);
      const gradeDigit = r.className.match(/\d+/)?.[0] || '1';
      const newCls: ClassRoom = {
        id,
        name: r.className.trim(),
        grade: `Kelas ${gradeDigit}`,
        homeroomTeacherId: '',
        homeroomTeacherName: '',
        academicYear,
      };
      classMap.set(key, newCls);
      missingClasses.push(newCls);
    }
  }

  if (mode === 'demo') {
    const state = loadDemoState();
    const now = new Date().toISOString();
    missingClasses.forEach((c) => state.classes.push({ ...c, createdAt: now, updatedAt: now }));
    rows.forEach((r, idx) => {
      const cls = classMap.get(r.className.trim().toLowerCase())!;
      const id = sanitizeId(`stu_${r.nis}_${Date.now().toString(36)}_${idx}`);
      const bal = Math.max(0, r.initialBalance || 0);
      state.students.push({
        id,
        nis: r.nis,
        nisn: r.nisn,
        fullName: r.fullName,
        gender: r.gender,
        classId: cls.id,
        className: cls.name,
        guardianName: r.guardianName,
        guardianPhone: r.guardianPhone,
        status: r.status,
        balance: bal,
        totalDeposit: bal,
        totalWithdraw: 0,
        createdAt: now,
        updatedAt: now,
      });
      if (bal > 0) {
        const today = now.slice(0, 10);
        state.transactions.unshift({
          id: `tx_imp_${id}`,
          studentId: id,
          studentName: r.fullName,
          studentNis: r.nis,
          classId: cls.id,
          className: cls.name,
          type: 'deposit',
          amount: bal,
          balanceBefore: 0,
          balanceAfter: bal,
          date: today,
          monthKey: today.slice(0, 7),
          note: 'Saldo awal import Excel',
          recordedBy: actor.uid,
          recordedByName: actor.name,
          status: 'valid',
          createdAt: now,
        });
      }
    });
    saveDemoState(state);
    return rows.length;
  }

  // Firebase mode: commit missing classes first, then chunk students in batches of 150
  try {
    if (missingClasses.length > 0) {
      const clsBatch = writeBatch(db);
      for (const c of missingClasses) {
        clsBatch.set(doc(db, 'classes', c.id), {
          id: c.id,
          name: c.name.slice(0, 60),
          grade: c.grade.slice(0, 20),
          homeroomTeacherId: '',
          homeroomTeacherName: '',
          academicYear: academicYear.slice(0, 30),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await clsBatch.commit();
    }

    const today = new Date().toISOString().slice(0, 10);
    const chunkSize = 150;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const slice = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      slice.forEach((r, idx) => {
        const cls = classMap.get(r.className.trim().toLowerCase())!;
        const id = sanitizeId(`stu_${r.nis}_${Date.now().toString(36)}_${i + idx}`);
        const bal = Math.max(0, r.initialBalance || 0);
        batch.set(doc(db, 'students', id), {
          id,
          nis: r.nis.slice(0, 30),
          nisn: r.nisn.slice(0, 30),
          fullName: r.fullName.slice(0, 120),
          gender: r.gender,
          classId: cls.id,
          className: cls.name.slice(0, 60),
          guardianName: r.guardianName.slice(0, 120),
          guardianPhone: r.guardianPhone.slice(0, 30),
          status: r.status,
          balance: bal,
          totalDeposit: bal,
          totalWithdraw: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (bal > 0) {
          const txId = sanitizeId(`tx_imp_${id}`);
          batch.set(doc(db, 'transactions', txId), {
            id: txId,
            studentId: id,
            studentName: r.fullName.slice(0, 120),
            studentNis: r.nis.slice(0, 30),
            classId: cls.id,
            className: cls.name.slice(0, 60),
            type: 'deposit',
            amount: bal,
            balanceBefore: 0,
            balanceAfter: bal,
            date: today,
            monthKey: today.slice(0, 7),
            note: 'Saldo awal import Excel',
            recordedBy: auth.currentUser?.uid || actor.uid,
            recordedByName: actor.name.slice(0, 120),
            isOverdraftOverride: false,
            overrideReason: '',
            status: 'valid',
            cancelledAt: null,
            cancelledBy: '',
            cancelReason: '',
            createdAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();
    }
    return rows.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'students');
  }
}

// ---------------------------------------------------------------------------
// Atomic Savings Transactions (Deposit / Withdraw / Admin Cancel)
// ---------------------------------------------------------------------------
export async function recordSavingsTransaction(
  mode: AppMode,
  actor: UserProfile,
  input: {
    studentId: string;
    type: TransactionType;
    amount: number;
    date: string;
    note: string;
    isOverdraftOverride?: boolean;
    overrideReason?: string;
  },
): Promise<SavingsTransaction> {
  if (input.amount <= 0) {
    throw new Error('Nominal transaksi harus lebih besar dari Rp 0.');
  }
  const monthKey = input.date.slice(0, 7);
  const txId = sanitizeId(`tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);

  if (mode === 'demo') {
    const state = loadDemoState();
    const stuIdx = state.students.findIndex((s) => s.id === input.studentId);
    if (stuIdx === -1) throw new Error('Siswa tidak ditemukan.');
    const stu = state.students[stuIdx];

    if (actor.role === 'wali_kelas' && stu.classId !== actor.assignedClassId) {
      throw new Error('Anda hanya dapat mencatat transaksi untuk siswa di kelas binaan Anda.');
    }

    const balanceBefore = stu.balance;
    const balanceAfter =
      input.type === 'deposit' ? balanceBefore + input.amount : balanceBefore - input.amount;

    if (balanceAfter < 0) {
      if (actor.role !== 'admin' || !input.isOverdraftOverride || !input.overrideReason?.trim()) {
        throw new Error(
          'Saldo siswa tidak mencukupi untuk penarikan ini. Penarikan melebihi saldo hanya dapat dilakukan dengan izin override Admin.',
        );
      }
    }

    const now = new Date().toISOString();
    const tx: SavingsTransaction = {
      id: txId,
      studentId: stu.id,
      studentName: stu.fullName,
      studentNis: stu.nis,
      classId: stu.classId,
      className: stu.className,
      type: input.type,
      amount: input.amount,
      balanceBefore,
      balanceAfter,
      date: input.date,
      monthKey,
      note: input.note.trim() || (input.type === 'deposit' ? 'Setoran tabungan' : 'Penarikan tabungan'),
      recordedBy: actor.uid,
      recordedByName: actor.name,
      isOverdraftOverride: Boolean(input.isOverdraftOverride),
      overrideReason: (input.overrideReason || '').trim(),
      status: 'valid',
      cancelledAt: null,
      cancelledBy: '',
      cancelReason: '',
      createdAt: now,
    };

    state.students[stuIdx] = {
      ...stu,
      balance: balanceAfter,
      totalDeposit: stu.totalDeposit + (input.type === 'deposit' ? input.amount : 0),
      totalWithdraw: stu.totalWithdraw + (input.type === 'withdraw' ? input.amount : 0),
      updatedAt: now,
    };
    state.transactions.unshift(tx);
    saveDemoState(state);
    return tx;
  }

  // Firebase atomic transaction
  const stuRef = doc(db, 'students', input.studentId);
  const txRef = doc(db, 'transactions', txId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const stuSnap = await tx.get(stuRef);
      if (!stuSnap.exists()) {
        throw new Error('Data siswa tidak ditemukan di database.');
      }
      const stuData = stuSnap.data();
      const currentBalance = Number(stuData.balance || 0);
      const currentDeposit = Number(stuData.totalDeposit || 0);
      const currentWithdraw = Number(stuData.totalWithdraw || 0);

      const balanceAfter =
        input.type === 'deposit'
          ? currentBalance + input.amount
          : currentBalance - input.amount;

      if (balanceAfter < 0) {
        if (actor.role !== 'admin' || !input.isOverdraftOverride || !input.overrideReason?.trim()) {
          throw new Error(
            'Saldo tidak mencukupi. Penarikan melebihi saldo hanya diizinkan oleh Admin dengan alasan override.',
          );
        }
      }

      const uid = auth.currentUser?.uid || actor.uid;
      const cleanNote =
        input.note.trim().slice(0, 300) ||
        (input.type === 'deposit' ? 'Setoran tabungan' : 'Penarikan tabungan');

      tx.update(stuRef, {
        balance: balanceAfter,
        totalDeposit: currentDeposit + (input.type === 'deposit' ? input.amount : 0),
        totalWithdraw: currentWithdraw + (input.type === 'withdraw' ? input.amount : 0),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txId,
        studentId: input.studentId,
        studentName: String(stuData.fullName || '').slice(0, 120),
        studentNis: String(stuData.nis || '').slice(0, 30),
        classId: String(stuData.classId || ''),
        className: String(stuData.className || '').slice(0, 60),
        type: input.type,
        amount: input.amount,
        balanceBefore: currentBalance,
        balanceAfter,
        date: input.date,
        monthKey,
        note: cleanNote,
        recordedBy: uid,
        recordedByName: actor.name.slice(0, 120),
        isOverdraftOverride: Boolean(input.isOverdraftOverride),
        overrideReason: (input.overrideReason || '').trim().slice(0, 300),
        status: 'valid',
        cancelledAt: null,
        cancelledBy: '',
        cancelReason: '',
        createdAt: serverTimestamp(),
      });

      return {
        id: txId,
        studentId: input.studentId,
        studentName: String(stuData.fullName || ''),
        studentNis: String(stuData.nis || ''),
        classId: String(stuData.classId || ''),
        className: String(stuData.className || ''),
        type: input.type,
        amount: input.amount,
        balanceBefore: currentBalance,
        balanceAfter,
        date: input.date,
        monthKey,
        note: cleanNote,
        recordedBy: uid,
        recordedByName: actor.name,
        isOverdraftOverride: Boolean(input.isOverdraftOverride),
        overrideReason: (input.overrideReason || '').trim(),
        status: 'valid' as const,
        cancelledAt: null,
        cancelledBy: '',
        cancelReason: '',
        createdAt: new Date().toISOString(),
      };
    });

    return result;
  } catch (err) {
    if (err instanceof Error && err.message.includes('Saldo tidak mencukupi')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `transactions/${txId}`);
  }
}

export async function cancelSavingsTransaction(
  mode: AppMode,
  actor: UserProfile,
  txId: string,
  cancelReason: string,
): Promise<void> {
  if (actor.role !== 'admin' && actor.role !== 'wali_kelas') {
    throw new Error('Hanya Admin atau Wali Kelas yang dapat membatalkan transaksi.');
  }
  if (!cancelReason.trim() || cancelReason.trim().length < 3) {
    throw new Error('Alasan pembatalan wajib diisi minimal 3 karakter.');
  }

  if (mode === 'demo') {
    const state = loadDemoState();
    const txIdx = state.transactions.findIndex((t) => t.id === txId);
    if (txIdx === -1) throw new Error('Transaksi tidak ditemukan.');
    const targetTx = state.transactions[txIdx];
    if (targetTx.status === 'cancelled') {
      throw new Error('Transaksi ini sudah dibatalkan sebelumnya.');
    }
    if (actor.role === 'wali_kelas' && targetTx.classId !== actor.assignedClassId) {
      throw new Error('Wali kelas hanya dapat membatalkan transaksi untuk kelas binaan yang diampu.');
    }

    const stuIdx = state.students.findIndex((s) => s.id === targetTx.studentId);
    if (stuIdx !== -1) {
      const stu = state.students[stuIdx];
      const reversedBalance =
        targetTx.type === 'deposit' ? stu.balance - targetTx.amount : stu.balance + targetTx.amount;
      state.students[stuIdx] = {
        ...stu,
        balance: reversedBalance,
        totalDeposit:
          targetTx.type === 'deposit'
            ? Math.max(0, stu.totalDeposit - targetTx.amount)
            : stu.totalDeposit,
        totalWithdraw:
          targetTx.type === 'withdraw'
            ? Math.max(0, stu.totalWithdraw - targetTx.amount)
            : stu.totalWithdraw,
        updatedAt: new Date().toISOString(),
      };
    }

    state.transactions[txIdx] = {
      ...targetTx,
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
      cancelledBy: actor.uid,
      cancelReason: cancelReason.trim(),
    };
    saveDemoState(state);
    return;
  }

  const txRef = doc(db, 'transactions', txId);
  try {
    await runTransaction(db, async (trx) => {
      const txSnap = await trx.get(txRef);
      if (!txSnap.exists()) throw new Error('Transaksi tidak ditemukan.');
      const txData = txSnap.data();
      if (txData.status === 'cancelled') {
        throw new Error('Transaksi sudah dibatalkan sebelumnya.');
      }
      if (actor.role === 'wali_kelas' && txData.classId !== actor.assignedClassId) {
        throw new Error('Wali kelas hanya dapat membatalkan transaksi untuk kelas binaan yang diampu.');
      }

      const stuRef = doc(db, 'students', String(txData.studentId));
      const stuSnap = await trx.get(stuRef);
      if (stuSnap.exists()) {
        const stuData = stuSnap.data();
        const amt = Number(txData.amount || 0);
        const curBal = Number(stuData.balance || 0);
        const curDep = Number(stuData.totalDeposit || 0);
        const curWit = Number(stuData.totalWithdraw || 0);

        const nextBal = txData.type === 'deposit' ? curBal - amt : curBal + amt;
        trx.update(stuRef, {
          balance: nextBal,
          totalDeposit: txData.type === 'deposit' ? Math.max(0, curDep - amt) : curDep,
          totalWithdraw: txData.type === 'withdraw' ? Math.max(0, curWit - amt) : curWit,
          updatedAt: serverTimestamp(),
        });
      }

      trx.update(txRef, {
        status: 'cancelled',
        cancelledAt: serverTimestamp(),
        cancelledBy: auth.currentUser?.uid || actor.uid,
        cancelReason: cancelReason.trim().slice(0, 300),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Transaksi')) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${txId}`);
  }
}

// ---------------------------------------------------------------------------
// Teacher / User Profile Management
// ---------------------------------------------------------------------------
export async function createOrUpdateTeacher(
  mode: AppMode,
  input: {
    uid?: string;
    name: string;
    email: string;
    password?: string;
    nip?: string;
    phone?: string;
    role: 'admin' | 'wali_kelas';
    requestedRole?: 'admin' | 'wali_kelas';
    taskDescription?: string;
    assignedClassId?: string;
    assignedClassName?: string;
    isActive: boolean;
  },
  isNew: boolean,
): Promise<UserProfile> {
  const defaultTask =
    input.role === 'admin'
      ? 'Admin / Bendahara Madrasah · Pengelola Keuangan & Master Data'
      : `Wali Kelas ${input.assignedClassName || ''} · Pencatat Tabungan Kelas`;
  const cleanTask = (input.taskDescription || defaultTask).trim().slice(0, 200);

  if (mode === 'demo') {
    const state = loadDemoState();
    const now = new Date().toISOString();
    const uid = input.uid || sanitizeId(`demo_usr_${Date.now().toString(36)}`);
    const profile: UserProfile = {
      uid,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      nip: (input.nip || '').trim(),
      phone: (input.phone || '').trim(),
      role: input.role,
      requestedRole: input.requestedRole || input.role,
      taskDescription: cleanTask,
      assignedClassId: input.role === 'wali_kelas' ? input.assignedClassId || '' : '',
      assignedClassName:
        input.role === 'wali_kelas' ? input.assignedClassName || '' : 'Semua Kelas',
      isActive: input.isActive,
      createdAt: now,
      updatedAt: now,
    };
    const idx = state.users.findIndex((u) => u.uid === uid);
    if (idx >= 0) state.users[idx] = { ...state.users[idx], ...profile };
    else state.users.push(profile);
    saveDemoState(state);
    return profile;
  }

  let uid = input.uid || '';
  if (isNew) {
    if (!input.password || input.password.length < 6) {
      throw new Error('Password awal minimal 6 karakter.');
    }
    uid = await createSecondaryAuthAccount(input.email.trim().toLowerCase(), input.password);
  }

  const path = `users/${uid}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid), {
        uid,
        name: input.name.trim().slice(0, 120),
        email: input.email.trim().toLowerCase().slice(0, 150),
        nip: (input.nip || '').trim().slice(0, 50),
        phone: (input.phone || '').trim().slice(0, 30),
        role: input.role,
        requestedRole: input.requestedRole || input.role,
        taskDescription: cleanTask,
        assignedClassId: input.role === 'wali_kelas' ? (input.assignedClassId || '').slice(0, 64) : '',
        assignedClassName:
          input.role === 'wali_kelas' ? (input.assignedClassName || '').slice(0, 60) : 'Semua Kelas',
        isActive: input.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid), {
        name: input.name.trim().slice(0, 120),
        email: input.email.trim().toLowerCase().slice(0, 150),
        nip: (input.nip || '').trim().slice(0, 50),
        phone: (input.phone || '').trim().slice(0, 30),
        role: input.role,
        requestedRole: input.requestedRole || input.role,
        taskDescription: cleanTask,
        assignedClassId: input.role === 'wali_kelas' ? (input.assignedClassId || '').slice(0, 64) : '',
        assignedClassName:
          input.role === 'wali_kelas' ? (input.assignedClassName || '').slice(0, 60) : 'Semua Kelas',
        isActive: input.isActive,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      uid,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      nip: (input.nip || '').trim(),
      phone: (input.phone || '').trim(),
      role: input.role,
      requestedRole: input.requestedRole || input.role,
      taskDescription: cleanTask,
      assignedClassId: input.role === 'wali_kelas' ? input.assignedClassId || '' : '',
      assignedClassName:
        input.role === 'wali_kelas' ? input.assignedClassName || '' : 'Semua Kelas',
      isActive: input.isActive,
    };
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export interface PendingRegistrationDraft {
  name: string;
  email: string;
  nip: string;
  phone: string;
  requestedRole: 'admin' | 'wali_kelas';
  taskDescription: string;
  assignedClassId: string;
  assignedClassName: string;
}

const PENDING_REG_KEY = 'sitabung_msq_pending_registration_v1';

export function savePendingRegistrationDraft(draft: PendingRegistrationDraft): void {
  localStorage.setItem(PENDING_REG_KEY, JSON.stringify(draft));
}

export function getPendingRegistrationDraft(email?: string | null): PendingRegistrationDraft | null {
  try {
    const raw = localStorage.getItem(PENDING_REG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingRegistrationDraft;
    if (email && parsed.email.toLowerCase() !== email.toLowerCase()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingRegistrationDraft(): void {
  localStorage.removeItem(PENDING_REG_KEY);
}

const inFlightRegistrationWrites = new Map<string, Promise<UserProfile>>();

/**
 * Idempotently persists a self-registered teacher's pending profile to Firestore `users/{uid}`
 * so it immediately appears in Admin's "Manajemen Akun Guru, Wali Kelas & Tugasnya" queue,
 * even before email verification is completed.
 */
export function registerPendingTeacherProfile(
  uid: string,
  draft: PendingRegistrationDraft,
): Promise<UserProfile> {
  const existingPromise = inFlightRegistrationWrites.get(uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<UserProfile> => {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const d = snap.data();
      clearPendingRegistrationDraft();
      return {
        uid,
        name: String(d.name || draft.name),
        email: String(d.email || draft.email),
        nip: String(d.nip || ''),
        phone: String(d.phone || ''),
        role: d.role === 'admin' ? 'admin' : 'wali_kelas',
        requestedRole: d.requestedRole === 'admin' ? 'admin' : 'wali_kelas',
        taskDescription: String(d.taskDescription || ''),
        assignedClassId: String(d.assignedClassId || ''),
        assignedClassName: String(d.assignedClassName || ''),
        isActive: Boolean(d.isActive),
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    }

    const rawName = draft.name.trim();
    const safeName = (rawName.length >= 2 ? rawName : 'Guru Baru').slice(0, 120);
    const safeEmail = draft.email.trim().toLowerCase().slice(0, 150);
    const requestedRole: 'admin' | 'wali_kelas' =
      draft.requestedRole === 'admin' ? 'admin' : 'wali_kelas';
    const assignedClassId =
      requestedRole === 'wali_kelas' ? draft.assignedClassId.trim().slice(0, 64) : '';
    const assignedClassName =
      requestedRole === 'wali_kelas'
        ? (draft.assignedClassName.trim() || '1A').slice(0, 60)
        : 'Semua Kelas';
    const defaultTask =
      requestedRole === 'admin'
        ? 'Bendahara / Admin Madrasah · Pengelola Keuangan & Rekap Tabungan'
        : `Wali Kelas ${assignedClassName} · Pencatat Tabungan & Buku Mutasi Kelas ${assignedClassName}`;

    const pendingDoc: UserProfile = {
      uid,
      name: safeName,
      email: safeEmail,
      nip: draft.nip.trim().slice(0, 50),
      phone: draft.phone.trim().slice(0, 30),
      role: 'wali_kelas',
      requestedRole,
      taskDescription: (draft.taskDescription.trim() || defaultTask).slice(0, 200),
      assignedClassId,
      assignedClassName,
      isActive: false,
    };

    try {
      await setDoc(userRef, {
        ...pendingDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      clearPendingRegistrationDraft();
      return pendingDoc;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
      throw err;
    }
  })();

  inFlightRegistrationWrites.set(uid, task);
  task.finally(() => {
    inFlightRegistrationWrites.delete(uid);
  });
  return task;
}

export function registerDemoAccount(draft: PendingRegistrationDraft): UserProfile {
  const state = loadDemoState();
  const now = new Date().toISOString();
  const uid = sanitizeId(`demo_reg_${Date.now().toString(36)}`);

  let assignedClassId = '';
  let assignedClassName = 'Semua Kelas';

  if (draft.requestedRole === 'wali_kelas') {
    const cleanName = draft.assignedClassName.trim() || '1A';
    const existingClass = state.classes.find(
      (c) =>
        c.id === draft.assignedClassId ||
        c.name.trim().toLowerCase() === cleanName.toLowerCase(),
    );
    if (existingClass) {
      assignedClassId = existingClass.id;
      assignedClassName = existingClass.name;
    } else {
      assignedClassId = sanitizeId(draft.assignedClassId || `kelas_${cleanName.toLowerCase()}`);
      assignedClassName = cleanName.slice(0, 60);
      const gradeDigit = cleanName.match(/\d+/)?.[0] || '1';
      state.classes.push({
        id: assignedClassId,
        name: assignedClassName,
        grade: `Kelas ${gradeDigit}`,
        homeroomTeacherId: uid,
        homeroomTeacherName: draft.name.trim(),
        academicYear: state.settings.academicYear,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  const profile: UserProfile = {
    uid,
    name: draft.name.trim(),
    email: draft.email.trim().toLowerCase(),
    nip: draft.nip.trim(),
    phone: draft.phone.trim(),
    role: draft.requestedRole,
    requestedRole: draft.requestedRole,
    taskDescription: draft.taskDescription.trim(),
    assignedClassId,
    assignedClassName,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  state.users.push(profile);
  saveDemoState(state);
  return profile;
}

export async function deleteTeacherProfile(mode: AppMode, uid: string): Promise<void> {
  if (mode === 'demo') {
    const state = loadDemoState();
    state.users = state.users.filter((u) => u.uid !== uid);
    saveDemoState(state);
    return;
  }
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// ---------------------------------------------------------------------------
// Seed Initial Data into Live Firestore (Explicit Admin Action)
// ---------------------------------------------------------------------------
export async function seedInitialDataToFirestore(actor: UserProfile): Promise<void> {
  const seed = buildSeedDataset();
  const uid = auth.currentUser?.uid || actor.uid;

  try {
    // 1. Settings & Classes
    const batch1 = writeBatch(db);
    batch1.set(doc(db, 'settings', 'madrasah'), {
      supervisingBody: seed.settings.supervisingBody || '',
      schoolName: seed.settings.schoolName,
      nsm: seed.settings.nsm,
      npsn: seed.settings.npsn,
      address: seed.settings.address,
      academicYear: seed.settings.academicYear,
      principalName: seed.settings.principalName,
      principalNip: seed.settings.principalNip,
      treasurerName: seed.settings.treasurerName,
      treasurerNip: seed.settings.treasurerNip,
      logoUrl: seed.settings.logoUrl,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });

    for (const c of seed.classes) {
      batch1.set(doc(db, 'classes', c.id), {
        id: c.id,
        name: c.name,
        grade: c.grade,
        homeroomTeacherId: c.homeroomTeacherId || '',
        homeroomTeacherName: c.homeroomTeacherName || '',
        academicYear: c.academicYear,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();

    // 2. Students
    const batch2 = writeBatch(db);
    for (const s of seed.students) {
      batch2.set(doc(db, 'students', s.id), {
        id: s.id,
        nis: s.nis,
        nisn: s.nisn || '',
        fullName: s.fullName,
        gender: s.gender,
        classId: s.classId,
        className: s.className,
        guardianName: s.guardianName,
        guardianPhone: s.guardianPhone || '',
        status: s.status,
        balance: s.balance,
        totalDeposit: s.totalDeposit,
        totalWithdraw: s.totalWithdraw,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch2.commit();

    // 3. Transactions (must run after students exist)
    const batch3 = writeBatch(db);
    for (const t of seed.transactions) {
      batch3.set(doc(db, 'transactions', t.id), {
        id: t.id,
        studentId: t.studentId,
        studentName: t.studentName,
        studentNis: t.studentNis || '',
        classId: t.classId,
        className: t.className,
        type: t.type,
        amount: t.amount,
        balanceBefore: t.balanceBefore,
        balanceAfter: t.balanceAfter,
        date: t.date,
        monthKey: t.monthKey,
        note: t.note,
        recordedBy: uid,
        recordedByName: actor.name,
        isOverdraftOverride: false,
        overrideReason: '',
        status: 'valid',
        cancelledAt: null,
        cancelledBy: '',
        cancelReason: '',
        createdAt: serverTimestamp(),
      });
    }
    await batch3.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedInitialData');
  }
}
