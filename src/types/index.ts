export type UserRole = 'admin' | 'wali_kelas';
export type StudentStatus = 'aktif' | 'lulus' | 'pindah' | 'nonaktif';
export type TransactionType = 'deposit' | 'withdraw';
export type TransactionStatus = 'valid' | 'cancelled';
export type AppMode = 'firebase' | 'demo';

export type NavSection =
  | 'dashboard'
  | 'transactions'
  | 'bank_deposits'
  | 'recaps'
  | 'students'
  | 'teachers'
  | 'settings'
  | 'gas_integration';

export type RecapTab =
  | 'overall'
  | 'per_class'
  | 'per_student'
  | 'per_month'
  | 'student_ledger'
  | 'bank_deposits';

export type PrintReportKind =
  | 'overall'
  | 'per_class'
  | 'per_month'
  | 'student_ledger'
  | 'bank_deposits';

export interface MadrasahSettings {
  supervisingBody?: string;
  schoolName: string;
  nsm: string;
  npsn: string;
  address: string;
  academicYear: string;
  principalName: string;
  principalNip: string;
  treasurerName: string;
  treasurerNip: string;
  logoUrl: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ClassRoom {
  id: string;
  name: string;
  grade: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  academicYear: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  nip?: string;
  phone?: string;
  role: UserRole;
  requestedRole?: UserRole;
  taskDescription?: string;
  assignedClassId?: string;
  assignedClassName?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Student {
  id: string;
  nis: string;
  nisn?: string;
  fullName: string;
  gender: 'L' | 'P';
  classId: string;
  className: string;
  guardianName: string;
  guardianPhone?: string;
  status: StudentStatus;
  balance: number;
  totalDeposit: number;
  totalWithdraw: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SavingsTransaction {
  id: string;
  studentId: string;
  studentName: string;
  studentNis?: string;
  classId: string;
  className: string;
  type: TransactionType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  note: string;
  recordedBy: string;
  recordedByName: string;
  isOverdraftOverride?: boolean;
  overrideReason?: string;
  status: TransactionStatus;
  cancelledAt?: string | null;
  cancelledBy?: string;
  cancelReason?: string;
  createdAt?: string;
}

export type BankDepositDestinationType = 'bank' | 'pihak_ketiga';

export interface BankDeposit {
  id: string;
  studentId?: string;
  studentName?: string;
  studentNis?: string;
  classId: string; // specific classId or 'all' for legacy collective record
  className: string;
  destinationType: BankDepositDestinationType;
  destinationName: string;
  accountNumber?: string;
  referenceNumber?: string;
  amount: number;
  mainSavingsSnapshot: number; // read-only snapshot reference of student/class main savings when recorded
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  note: string;
  recordedBy: string;
  recordedByName: string;
  status: TransactionStatus;
  cancelledAt?: string | null;
  cancelledBy?: string;
  cancelReason?: string;
  createdAt?: string;
}

export interface GasConfig {
  webAppUrl: string;
  sharedToken: string;
}

export interface GasSyncResult {
  ok: boolean;
  message: string;
  timestamp: string;
  details?: Record<string, unknown>;
}
