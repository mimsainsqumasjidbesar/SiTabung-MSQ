import { BankDeposit, Student } from '../types';

export interface DepositCashSnapshot {
  cashBefore: number;
  cashAfter: number;
  priorDeposited: number;
  mainSavingsAtTime: number;
}

export interface StudentCashPosition {
  studentId: string;
  nis: string;
  studentName: string;
  classId: string;
  className: string;
  mainSavings: number;
  depositedBank: number;
  depositedThirdParty: number;
  totalDeposited: number;
  cashOnHand: number;
  depositCount: number;
}

/**
 * Computes the chronological cash-on-hand held by the teacher BEFORE and AFTER
 * each valid per-student bank/third-party deposit, without altering main student balances.
 *
 * Formula per valid deposit (ordered chronologically per student):
 *   cashBefore = mainSavingsSnapshot - priorDeposited
 *   cashAfter  = cashBefore - deposit.amount
 */
export function computeDepositCashSnapshots(
  bankDeposits: BankDeposit[],
): Record<string, DepositCashSnapshot> {
  const grouped = new Map<string, BankDeposit[]>();
  bankDeposits.forEach((b) => {
    if (b.status !== 'valid' || !b.studentId) return;
    const list = grouped.get(b.studentId) || [];
    list.push(b);
    grouped.set(b.studentId, list);
  });

  const result: Record<string, DepositCashSnapshot> = {};

  grouped.forEach((list) => {
    const sorted = [...list].sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
      if (createdCmp !== 0) return createdCmp;
      return a.id.localeCompare(b.id);
    });

    let priorDeposited = 0;
    sorted.forEach((b) => {
      const cashBefore = b.mainSavingsSnapshot - priorDeposited;
      const cashAfter = cashBefore - b.amount;
      result[b.id] = {
        cashBefore,
        cashAfter,
        priorDeposited,
        mainSavingsAtTime: b.mainSavingsSnapshot,
      };
      priorDeposited += b.amount;
    });
  });

  return result;
}

/**
 * Computes each student's ALL-TIME live cash position held by the teacher:
 *   cashOnHand = student.balance (Tabungan Utama, unchanged) - total valid deposits (all months)
 */
export function computeStudentCashPositions(
  students: Student[],
  bankDeposits: BankDeposit[],
): StudentCashPosition[] {
  const byStudent = new Map<
    string,
    { bank: number; thirdParty: number; count: number }
  >();

  bankDeposits.forEach((b) => {
    if (b.status !== 'valid' || !b.studentId) return;
    const entry = byStudent.get(b.studentId) || {
      bank: 0,
      thirdParty: 0,
      count: 0,
    };
    if (b.destinationType === 'bank') entry.bank += b.amount;
    else entry.thirdParty += b.amount;
    entry.count += 1;
    byStudent.set(b.studentId, entry);
  });

  return students
    .map((s) => {
      const entry = byStudent.get(s.id) || { bank: 0, thirdParty: 0, count: 0 };
      const totalDeposited = entry.bank + entry.thirdParty;
      return {
        studentId: s.id,
        nis: s.nis,
        studentName: s.fullName,
        classId: s.classId,
        className: s.className,
        mainSavings: s.balance,
        depositedBank: entry.bank,
        depositedThirdParty: entry.thirdParty,
        totalDeposited,
        cashOnHand: s.balance - totalDeposited,
        depositCount: entry.count,
      };
    })
    .sort((a, b) => {
      if (b.cashOnHand !== a.cashOnHand) return b.cashOnHand - a.cashOnHand;
      return a.studentName.localeCompare(b.studentName, 'id');
    });
}
