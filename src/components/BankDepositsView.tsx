import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  Check,
  Copy,
  Download,
  Info,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { activeFirebaseProjectId } from '../lib/firebase';
import {
  BankDeposit,
  BankDepositDestinationType,
  ClassRoom,
  Student,
  UserProfile,
} from '../types';
import {
  formatDateId,
  formatMonthKey,
  formatRupiah,
} from '../utils/formatters';
import { exportBankDepositsToExcel } from '../utils/excelService';
import {
  computeDepositCashSnapshots,
  computeStudentCashPositions,
} from '../utils/bankDepositMetrics';
import { BankDepositInput } from '../services/dataService';
import { PrintPayload } from './PrintPreviewModal';

const BANK_DEPOSITS_RULES_SNIPPET = `    function isValidBankDeposit(data, depositId) {
      return data.keys().hasAll([
          'id', 'classId', 'className', 'destinationType', 'destinationName',
          'amount', 'mainSavingsSnapshot', 'date', 'monthKey', 'note',
          'recordedBy', 'recordedByName', 'status', 'createdAt'
        ])
        && data.keys().hasOnly([
          'id', 'studentId', 'studentName', 'studentNis',
          'classId', 'className', 'destinationType', 'destinationName',
          'accountNumber', 'referenceNumber', 'amount', 'mainSavingsSnapshot',
          'date', 'monthKey', 'note', 'recordedBy', 'recordedByName',
          'status', 'cancelledAt', 'cancelledBy', 'cancelReason', 'createdAt'
        ])
        && data.id == depositId && isValidId(data.id)
        && (!('studentId' in data) || (data.studentId is string && data.studentId.size() <= 64 && (data.studentId == '' || isValidId(data.studentId))))
        && (!('studentName' in data) || (data.studentName is string && data.studentName.size() <= 120))
        && (!('studentNis' in data) || (data.studentNis is string && data.studentNis.size() <= 30))
        && isValidId(data.classId) && data.classId.size() <= 64
        && data.className is string && data.className.size() >= 1 && data.className.size() <= 60
        && data.destinationType in ['bank', 'pihak_ketiga']
        && data.destinationName is string && data.destinationName.size() >= 2 && data.destinationName.size() <= 120
        && (!('accountNumber' in data) || (data.accountNumber is string && data.accountNumber.size() <= 60))
        && (!('referenceNumber' in data) || (data.referenceNumber is string && data.referenceNumber.size() <= 60))
        && (data.amount is int || data.amount is float) && data.amount > 0 && data.amount <= 1000000000
        && (data.mainSavingsSnapshot is int || data.mainSavingsSnapshot is float) && data.mainSavingsSnapshot >= 0 && data.mainSavingsSnapshot <= 10000000000
        && data.date is string && data.date.size() == 10 && data.date.matches('^\\\\d{4}-\\\\d{2}-\\\\d{2}$')
        && data.monthKey is string && data.monthKey.size() == 7 && data.monthKey.matches('^\\\\d{4}-\\\\d{2}$')
        && data.note is string && data.note.size() <= 300
        && data.recordedBy is string && data.recordedBy.size() >= 1 && data.recordedBy.size() <= 128
        && data.recordedByName is string && data.recordedByName.size() >= 1 && data.recordedByName.size() <= 120
        && data.status in ['valid', 'cancelled']
        && (!('cancelledAt' in data) || data.cancelledAt == null || data.cancelledAt is timestamp)
        && (!('cancelledBy' in data) || (data.cancelledBy is string && data.cancelledBy.size() <= 128))
        && (!('cancelReason' in data) || (data.cancelReason is string && data.cancelReason.size() <= 300))
        && data.createdAt is timestamp;
    }

    match /bank_deposits/{depositId} {
      allow get: if isValidId(depositId) && (isAdmin() || isAssignedClass(existing().classId));
      allow list: if isAdmin() || (isActiveWaliKelas() && existing().classId == userDoc().assignedClassId);
      allow create: if isValidId(depositId)
        && isValidBankDeposit(incoming(), depositId)
        && incoming().createdAt == request.time
        && incoming().recordedBy == request.auth.uid
        && incoming().status == 'valid'
        && (isAdmin() || isAssignedClass(incoming().classId))
        && (
          !('studentId' in incoming()) ||
          incoming().studentId == '' ||
          (
            exists(/databases/$(database)/documents/students/$(incoming().studentId)) &&
            get(/databases/$(database)/documents/students/$(incoming().studentId)).data.classId == incoming().classId
          )
        );
      allow update: if isValidId(depositId)
        && isValidBankDeposit(incoming(), depositId)
        && (isAdmin() || isAssignedClass(existing().classId))
        && existing().status == 'valid'
        && incoming().status == 'cancelled'
        && incoming().createdAt == existing().createdAt
        && incoming().classId == existing().classId
        && incoming().className == existing().className
        && incoming().destinationType == existing().destinationType
        && incoming().destinationName == existing().destinationName
        && incoming().amount == existing().amount
        && incoming().mainSavingsSnapshot == existing().mainSavingsSnapshot
        && incoming().date == existing().date
        && incoming().monthKey == existing().monthKey
        && incoming().note == existing().note
        && incoming().recordedBy == existing().recordedBy
        && incoming().cancelledAt == request.time
        && incoming().cancelledBy == request.auth.uid
        && ('cancelReason' in incoming()) && incoming().cancelReason.size() >= 3
        && incoming().diff(existing()).affectedKeys().hasOnly([
          'status', 'cancelledAt', 'cancelledBy', 'cancelReason'
        ]);
      allow delete: if false;
    }`;

interface BankDepositsViewProps {
  currentUser: UserProfile;
  classes: ClassRoom[];
  students: Student[];
  bankDeposits: BankDeposit[];
  permissionDenied?: boolean;
  onRefresh?: () => Promise<void>;
  onRecordBankDeposit: (input: BankDepositInput) => Promise<void>;
  onCancelBankDeposit: (depositId: string, reason: string) => Promise<void>;
  onOpenPrint: (payload: PrintPayload) => void;
}

const DESTINATION_SUGGESTIONS: Record<BankDepositDestinationType, string[]> = {
  bank: [
    'Bank Syariah Indonesia (BSI)',
    'BRI Unit',
    'Bank Mandiri',
    'Bank Jateng / BPD',
    'BNI Syariah',
  ],
  pihak_ketiga: [
    'Bendahara Utama Madrasah',
    'Bendahara Yayasan / PCM',
    'Koperasi Madrasah',
    'Kepala Madrasah',
  ],
};

export const BankDepositsView: React.FC<BankDepositsViewProps> = ({
  currentUser,
  classes,
  students,
  bankDeposits,
  permissionDenied = false,
  onRefresh,
  onRecordBankDeposit,
  onCancelBankDeposit,
  onOpenPrint,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [copiedRules, setCopiedRules] = useState(false);
  const [reloadingRules, setReloadingRules] = useState(false);

  const handleCopyRulesSnippet = async () => {
    try {
      await navigator.clipboard.writeText(BANK_DEPOSITS_RULES_SNIPPET);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 3000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleReload = async () => {
    if (!onRefresh || reloadingRules) return;
    setReloadingRules(true);
    try {
      await onRefresh();
    } finally {
      setReloadingRules(false);
    }
  };

  // Filters
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | BankDepositDestinationType>('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'cancelled'>('all');
  const [positionSearch, setPositionSearch] = useState('');
  const [onlyCashOnHand, setOnlyCashOnHand] = useState(false);
  const [showPositionTable, setShowPositionTable] = useState(true);

  // Create Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [formClassId, setFormClassId] = useState(
    !isAdmin && currentUser.assignedClassId
      ? currentUser.assignedClassId
      : classes[0]?.id || '',
  );
  const [formStudentId, setFormStudentId] = useState('');
  const [formStudentSearch, setFormStudentSearch] = useState('');
  const [destType, setDestType] = useState<BankDepositDestinationType>('bank');
  const [destName, setDestName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<BankDeposit | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    bankDeposits.forEach((b) => {
      if (b.monthKey) set.add(b.monthKey);
    });
    return Array.from(set).sort().reverse();
  }, [bankDeposits]);

  // Scoped main savings total (READ-ONLY reference from students table)
  const mainSavingsRef = useMemo(() => {
    const scopedStudents =
      classFilter === 'all'
        ? students
        : students.filter((s) => s.classId === classFilter);
    return scopedStudents.reduce((acc, s) => acc + s.balance, 0);
  }, [students, classFilter]);

  const filteredDeposits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bankDeposits.filter((b) => {
      if (classFilter !== 'all' && b.classId !== classFilter) return false;
      if (typeFilter !== 'all' && b.destinationType !== typeFilter) return false;
      if (monthFilter !== 'all' && b.monthKey !== monthFilter) return false;
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (q) {
        return (
          (b.studentName || '').toLowerCase().includes(q) ||
          (b.studentNis || '').toLowerCase().includes(q) ||
          b.destinationName.toLowerCase().includes(q) ||
          b.className.toLowerCase().includes(q) ||
          b.recordedByName.toLowerCase().includes(q) ||
          (b.referenceNumber || '').toLowerCase().includes(q) ||
          (b.accountNumber || '').toLowerCase().includes(q) ||
          b.note.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bankDeposits, classFilter, typeFilter, monthFilter, statusFilter, search]);

  // KPIs based on selected class filter (valid records only)
  const kpis = useMemo(() => {
    const validInClassScope = bankDeposits.filter((b) => {
      if (b.status !== 'valid') return false;
      if (classFilter !== 'all' && b.classId !== classFilter) return false;
      return true;
    });
    const bankTotal = validInClassScope
      .filter((b) => b.destinationType === 'bank')
      .reduce((acc, b) => acc + b.amount, 0);
    const thirdPartyTotal = validInClassScope
      .filter((b) => b.destinationType === 'pihak_ketiga')
      .reduce((acc, b) => acc + b.amount, 0);
    const totalDeposited = bankTotal + thirdPartyTotal;
    const remainingCash = mainSavingsRef - totalDeposited;
    return {
      bankTotal,
      thirdPartyTotal,
      totalDeposited,
      remainingCash,
      validCount: validInClassScope.length,
    };
  }, [bankDeposits, classFilter, mainSavingsRef]);

  // Chronological before/after cash snapshot for every valid per-student deposit record
  const cashSnapshots = useMemo(() => {
    return computeDepositCashSnapshots(bankDeposits);
  }, [bankDeposits]);

  // All-time live cash position held by teacher per student (never distorted by monthFilter)
  const scopedStudentPositions = useMemo(() => {
    const scopedStudents =
      classFilter === 'all'
        ? students
        : students.filter((s) => s.classId === classFilter);
    return computeStudentCashPositions(scopedStudents, bankDeposits);
  }, [students, bankDeposits, classFilter]);

  const filteredStudentPositions = useMemo(() => {
    const q = positionSearch.trim().toLowerCase();
    return scopedStudentPositions.filter((pos) => {
      if (onlyCashOnHand && pos.cashOnHand <= 0) return false;
      if (q) {
        return (
          pos.studentName.toLowerCase().includes(q) ||
          pos.nis.toLowerCase().includes(q) ||
          pos.className.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scopedStudentPositions, positionSearch, onlyCashOnHand]);

  const filteredPositionTotals = useMemo(() => {
    return filteredStudentPositions.reduce(
      (acc, p) => ({
        mainSavings: acc.mainSavings + p.mainSavings,
        totalDeposited: acc.totalDeposited + p.totalDeposited,
        cashOnHand: acc.cashOnHand + p.cashOnHand,
      }),
      { mainSavings: 0, totalDeposited: 0, cashOnHand: 0 },
    );
  }, [filteredStudentPositions]);

  const positionByStudentId = useMemo(() => {
    const map = new Map<string, number>();
    scopedStudentPositions.forEach((p) => map.set(p.studentId, p.cashOnHand));
    return map;
  }, [scopedStudentPositions]);

  // Active class in create modal
  const activeFormClassId = isAdmin
    ? formClassId
    : currentUser.assignedClassId || formClassId;

  const modalClassStudents = useMemo(() => {
    const q = formStudentSearch.trim().toLowerCase();
    return students
      .filter((s) => s.classId === activeFormClassId)
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  }, [students, activeFormClassId, formStudentSearch]);

  const selectedModalStudent = useMemo(() => {
    return students.find((s) => s.id === formStudentId) || null;
  }, [students, formStudentId]);

  // Modal live read-only reference for chosen student (all-time deposits)
  const modalStudentRef = useMemo(() => {
    if (!selectedModalStudent) {
      return { mainBalance: 0, deposited: 0, rawRemaining: 0, remaining: 0 };
    }
    const mainBalance = selectedModalStudent.balance;
    const deposited = bankDeposits
      .filter((b) => b.status === 'valid' && b.studentId === selectedModalStudent.id)
      .reduce((acc, b) => acc + b.amount, 0);
    const rawRemaining = mainBalance - deposited;
    return {
      mainBalance,
      deposited,
      rawRemaining,
      remaining: Math.max(0, rawRemaining),
    };
  }, [selectedModalStudent, bankDeposits]);

  const liveModalAmount = useMemo(() => {
    const parsed = Number(amountInput.replace(/[^0-9]/g, ''));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountInput]);

  const projectedCashAfter = modalStudentRef.rawRemaining - liveModalAmount;

  const studentRecapRows = useMemo(() => {
    const scopedStudents =
      classFilter === 'all'
        ? students
        : students.filter((s) => s.classId === classFilter);
    const validInPeriod = bankDeposits.filter((b) => {
      if (b.status !== 'valid') return false;
      if (classFilter !== 'all' && b.classId !== classFilter) return false;
      if (monthFilter !== 'all' && b.monthKey !== monthFilter) return false;
      return true;
    });

    return scopedStudents
      .map((s) => {
        const studentValid = validInPeriod.filter((b) => b.studentId === s.id);
        const bankTotal = studentValid
          .filter((b) => b.destinationType === 'bank')
          .reduce((acc, b) => acc + b.amount, 0);
        const thirdPartyTotal = studentValid
          .filter((b) => b.destinationType === 'pihak_ketiga')
          .reduce((acc, b) => acc + b.amount, 0);
        const totalDeposited = bankTotal + thirdPartyTotal;
        const allTimeRemaining = positionByStudentId.has(s.id)
          ? positionByStudentId.get(s.id)!
          : s.balance - totalDeposited;
        return {
          nis: s.nis,
          studentName: s.fullName,
          className: s.className,
          mainSavings: s.balance,
          bankTotal,
          thirdPartyTotal,
          totalDeposited,
          remainingCash: allTimeRemaining,
        };
      })
      .filter((r) => r.totalDeposited > 0 || r.mainSavings > 0)
      .sort((a, b) => {
        if (b.remainingCash !== a.remainingCash) return b.remainingCash - a.remainingCash;
        return a.studentName.localeCompare(b.studentName, 'id');
      });
  }, [students, bankDeposits, classFilter, monthFilter, positionByStudentId]);

  const classRecapRows = useMemo(() => {
    const rows = classes.map((c) => {
      const mainSavings = students
        .filter((s) => s.classId === c.id)
        .reduce((acc, s) => acc + s.balance, 0);
      const classValid = bankDeposits.filter(
        (b) =>
          b.status === 'valid' &&
          b.classId === c.id &&
          (monthFilter === 'all' || b.monthKey === monthFilter),
      );
      const bankTotal = classValid
        .filter((b) => b.destinationType === 'bank')
        .reduce((acc, b) => acc + b.amount, 0);
      const thirdPartyTotal = classValid
        .filter((b) => b.destinationType === 'pihak_ketiga')
        .reduce((acc, b) => acc + b.amount, 0);
      const totalDeposited = bankTotal + thirdPartyTotal;
      const classAllTimeDeposited = bankDeposits
        .filter((b) => b.status === 'valid' && b.classId === c.id)
        .reduce((acc, b) => acc + b.amount, 0);
      return {
        className: c.name,
        teacherName: c.homeroomTeacherName || '-',
        mainSavings,
        bankTotal,
        thirdPartyTotal,
        totalDeposited,
        remainingCash: mainSavings - classAllTimeDeposited,
      };
    });

    const globalValid = bankDeposits.filter(
      (b) =>
        b.status === 'valid' &&
        b.classId === 'all' &&
        (monthFilter === 'all' || b.monthKey === monthFilter),
    );
    if (globalValid.length > 0 && isAdmin) {
      const bankTotal = globalValid
        .filter((b) => b.destinationType === 'bank')
        .reduce((acc, b) => acc + b.amount, 0);
      const thirdPartyTotal = globalValid
        .filter((b) => b.destinationType === 'pihak_ketiga')
        .reduce((acc, b) => acc + b.amount, 0);
      rows.push({
        className: 'Semua Kelas (Kolektif Lama)',
        teacherName: currentUser.name,
        mainSavings: students.reduce((acc, s) => acc + s.balance, 0),
        bankTotal,
        thirdPartyTotal,
        totalDeposited: bankTotal + thirdPartyTotal,
        remainingCash: 0,
      });
    }
    return rows;
  }, [classes, students, bankDeposits, monthFilter, isAdmin, currentUser.name]);

  const openModal = () => {
    const defaultClassId =
      !isAdmin && currentUser.assignedClassId
        ? currentUser.assignedClassId
        : classFilter !== 'all'
          ? classFilter
          : classes[0]?.id || '';
    setFormClassId(defaultClassId);
    const firstStudent = students
      .filter((s) => s.classId === defaultClassId)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'))[0];
    setFormStudentId(firstStudent?.id || '');
    setFormStudentSearch('');
    setDestType('bank');
    setDestName('');
    setAccountNumber('');
    setReferenceNumber('');
    setAmountInput('');
    setDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setFormError(null);
    setModalOpen(true);
  };

  const openModalForStudent = (studentId: string, suggestedAmount: number) => {
    const target = students.find((s) => s.id === studentId);
    if (!target) return;
    setFormClassId(
      !isAdmin && currentUser.assignedClassId
        ? currentUser.assignedClassId
        : target.classId,
    );
    setFormStudentId(target.id);
    setFormStudentSearch('');
    setDestType('bank');
    setDestName('');
    setAccountNumber('');
    setReferenceNumber('');
    setAmountInput(suggestedAmount > 0 ? String(suggestedAmount) : '');
    setDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleFormClassChange = (nextClassId: string) => {
    setFormClassId(nextClassId);
    setFormStudentSearch('');
    const firstStudent = students
      .filter((s) => s.classId === nextClassId)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'))[0];
    setFormStudentId(firstStudent?.id || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const chosenStudent = students.find((s) => s.id === formStudentId);
    if (!chosenStudent) {
      setFormError('Pilih siswa terlebih dahulu.');
      return;
    }
    const parsedAmount = Number(amountInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Masukkan nominal setoran yang valid (lebih dari Rp 0).');
      return;
    }
    if (destName.trim().length < 2) {
      setFormError('Nama bank atau pihak ketiga wajib diisi minimal 2 huruf.');
      return;
    }

    const targetClassId = isAdmin
      ? chosenStudent.classId
      : currentUser.assignedClassId || chosenStudent.classId;
    const matchedClass = classes.find((c) => c.id === targetClassId);
    const targetClassName =
      matchedClass?.name || chosenStudent.className || currentUser.assignedClassName || targetClassId;

    setSaving(true);
    try {
      await onRecordBankDeposit({
        studentId: chosenStudent.id,
        studentName: chosenStudent.fullName,
        studentNis: chosenStudent.nis,
        classId: targetClassId,
        className: targetClassName,
        destinationType: destType,
        destinationName: destName.trim(),
        accountNumber: accountNumber.trim(),
        referenceNumber: referenceNumber.trim(),
        amount: parsedAmount,
        mainSavingsSnapshot: chosenStudent.balance,
        date,
        note: note.trim(),
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelError(null);
    if (cancelReason.trim().length < 3) {
      setCancelError('Alasan pembatalan wajib diisi minimal 3 karakter.');
      return;
    }
    setCancelling(true);
    try {
      await onCancelBankDeposit(cancelTarget.id, cancelReason.trim());
      setCancelTarget(null);
      setCancelReason('');
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : String(err));
    } finally {
      setCancelling(false);
    }
  };

  const handlePrint = () => {
    const scopeLabel =
      classFilter === 'all'
        ? isAdmin
          ? 'Seluruh Kelas'
          : `Kelas ${currentUser.assignedClassName || '-'}`
        : `Kelas ${classes.find((c) => c.id === classFilter)?.name || classFilter}`;
    const filteredValid = filteredDeposits.filter((b) => b.status === 'valid');
    onOpenPrint({
      kind: 'bank_deposits',
      title: 'LAPORAN PENYETORAN TABUNGAN PER SISWA KE BANK / PIHAK KETIGA',
      subtitle: `Cakupan: ${scopeLabel} · Periode: ${
        monthFilter === 'all' ? 'Semua Bulan' : formatMonthKey(monthFilter)
      } · Terpisah dari Saldo Tabungan Utama Siswa`,
      bankDepositStudentRows: studentRecapRows,
      bankDepositSummaryRows:
        classFilter === 'all'
          ? classRecapRows
          : classRecapRows.filter(
              (r) =>
                r.className === classes.find((c) => c.id === classFilter)?.name,
            ),
      bankDepositRows: filteredValid,
      bankDepositCashSnapshots: cashSnapshots,
    });
  };

  return (
    <div className="space-y-6">
      {/* Firestore Rules Missing Notice (when using an external Firebase project like sitabung-msq) */}
      {permissionDenied && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 leading-relaxed space-y-1">
              <p className="font-bold">
                Aturan Firestore untuk Koleksi <code>bank_deposits</code> Belum Dipublikasikan
              </p>
              <p>
                Aplikasi saat ini terhubung ke proyek Firebase{' '}
                <strong>{activeFirebaseProjectId}</strong>. Data tabungan utama tetap berjalan normal,
                tetapi aturan keamanan (Rules) di Firebase Console proyek tersebut belum mencakup
                koleksi baru <code>bank_deposits</code>.
              </p>
              <p>
                Salin blok aturan di bawah lalu tempelkan ke dalam{' '}
                <strong>
                  Firebase Console → {activeFirebaseProjectId} → Firestore Database → Rules
                </strong>
                , kemudian klik <strong>Publish</strong>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-8">
            <button
              type="button"
              onClick={() => void handleCopyRulesSnippet()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer"
            >
              {copiedRules ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Aturan Tersalin!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Salin Aturan bank_deposits
                </>
              )}
            </button>
            {onRefresh && (
              <button
                type="button"
                onClick={() => void handleReload()}
                disabled={reloadingRules}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100/60 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${reloadingRules ? 'animate-spin' : ''}`}
                />
                Coba Muat Ulang
              </button>
            )}
          </div>
        </div>
      )}

      {/* Separation Assurance Banner */}
      <div className="p-4 rounded-xl bg-[#E1F5FE]/70 border border-[#004aad]/20 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#004aad] shrink-0 mt-0.5" />
        <div className="text-xs text-slate-700 leading-relaxed">
          <p className="font-bold text-[#004aad]">
            Buku Catatan Terpisah per Siswa — Tidak Mengubah Tabungan Utama
          </p>
          <p className="mt-0.5">
            Halaman ini mencatat uang tabungan <strong>masing-masing siswa</strong> yang disetorkan
            guru/admin ke <strong>Bank</strong> atau <strong>Pihak Ketiga</strong>. Data mengambil
            referensi saldo dari Tabungan Utama siswa secara otomatis sebagai pembanding sisa kas,
            namun <strong>saldo tabungan utama siswa dan total tabungan utama tetap utuh</strong>.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tabungan Utama (Ref.)</span>
            <Wallet className="w-4 h-4 text-[#004aad]" />
          </div>
          <p className="text-2xl font-bold text-[#004aad] font-mono-num mt-2">
            {formatRupiah(mainSavingsRef)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Total saldo siswa (tidak berubah)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Disetor ke Bank</span>
            <Landmark className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 font-mono-num mt-2">
            {formatRupiah(kpis.bankTotal)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Akumulasi setoran valid ke bank
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Disetor ke Pihak Ketiga</span>
            <Building2 className="w-4 h-4 text-[#FF8C00]" />
          </div>
          <p className="text-2xl font-bold text-[#FF8C00] font-mono-num mt-2">
            {formatRupiah(kpis.thirdPartyTotal)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Titip simpan bendahara / koperasi / dll.
          </p>
        </div>

        <div className="bg-white border border-[#004aad]/25 rounded-xl p-5 bg-gradient-to-br from-white to-[#E1F5FE]/40">
          <div className="flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>Uang Dipegang Guru</span>
            <Wallet className="w-4 h-4 text-[#004aad]" />
          </div>
          <p
            className={`text-2xl font-bold font-mono-num mt-2 ${
              kpis.remainingCash < 0
                ? 'text-red-600'
                : kpis.remainingCash === 0
                  ? 'text-emerald-700'
                  : 'text-slate-900'
            }`}
          >
            {formatRupiah(kpis.remainingCash)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {kpis.remainingCash > 0
              ? 'Belum disetor (masih di tangan guru)'
              : kpis.remainingCash === 0
                ? 'Semua tabungan sudah disetor'
                : 'Melebihi total tabungan utama'}
          </p>
        </div>
      </div>

      {/* Live Per-Student Cash Held by Teacher */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Posisi Uang Dipegang Guru per Siswa (Belum Disetor)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perhitungan otomatis dari <strong>Tabungan Utama − Total Disetor</strong> per siswa.
              Jika siswa menabung lagi setelah setoran bank, selisihnya langsung muncul di kolom{' '}
              <strong>Di Tangan Guru</strong> tanpa mengubah saldo tabungan utama.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyCashOnHand}
                onChange={(e) => setOnlyCashOnHand(e.target.checked)}
                className="rounded border-slate-300 text-[#004aad] focus:ring-[#004aad]"
              />
              Hanya yang belum disetor
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={positionSearch}
                onChange={(e) => setPositionSearch(e.target.value)}
                placeholder="Cari siswa / NIS..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad] w-44"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowPositionTable((prev) => !prev)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              {showPositionTable ? 'Sembunyikan' : 'Tampilkan'}
            </button>
          </div>
        </div>

        {showPositionTable && (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Siswa & NIS</th>
                  <th className="py-2.5 px-4">Kelas</th>
                  <th className="py-2.5 px-4 text-right">Tabungan Utama (Tetap)</th>
                  <th className="py-2.5 px-4 text-right">Sudah Disetor</th>
                  <th className="py-2.5 px-4 text-right">Di Tangan Guru</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudentPositions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-xs text-slate-500">
                      Tidak ada siswa pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredStudentPositions.map((pos) => (
                    <tr key={pos.studentId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs">
                        <p className="font-semibold text-slate-900">{pos.studentName}</p>
                        <p className="text-[11px] font-mono-num text-slate-500">{pos.nis}</p>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{pos.className}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-xs font-medium text-[#004aad]">
                        {formatRupiah(pos.mainSavings)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-xs text-emerald-700">
                        {formatRupiah(pos.totalDeposited)}
                        {pos.depositCount > 0 && (
                          <span className="block text-[10px] text-slate-400">
                            Bank {formatRupiah(pos.depositedBank)} · Ke-3{' '}
                            {formatRupiah(pos.depositedThirdParty)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-xs">
                        <span
                          className={`font-bold ${
                            pos.cashOnHand > 0
                              ? 'text-[#FF8C00]'
                              : pos.cashOnHand === 0
                                ? 'text-emerald-700'
                                : 'text-red-600'
                          }`}
                        >
                          {formatRupiah(pos.cashOnHand)}
                        </span>
                        <span className="block text-[10px] text-slate-500 font-sans">
                          {pos.cashOnHand > 0
                            ? 'Belum disetor'
                            : pos.cashOnHand === 0
                              ? 'Sudah disetor semua'
                              : 'Melebihi saldo utama'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {pos.cashOnHand > 0 ? (
                          <button
                            type="button"
                            onClick={() => openModalForStudent(pos.studentId, pos.cashOnHand)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-md cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Setor
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredStudentPositions.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-50 border-t border-slate-200 font-bold text-xs">
                    <td colSpan={2} className="py-2.5 px-4 text-right text-slate-700">
                      TOTAL ({filteredStudentPositions.length} SISWA)
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-[#004aad]">
                      {formatRupiah(filteredPositionTotals.mainSavings)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-emerald-700">
                      {formatRupiah(filteredPositionTotals.totalDeposited)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-num ${
                        filteredPositionTotals.cashOnHand > 0
                          ? 'text-[#FF8C00]'
                          : filteredPositionTotals.cashOnHand < 0
                            ? 'text-red-600'
                            : 'text-emerald-700'
                      }`}
                    >
                      {formatRupiah(filteredPositionTotals.cashOnHand)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* Main Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Riwayat Penyetoran per Siswa ke Bank & Pihak Ketiga
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? 'Pantau seluruh penyetoran dana tabungan per siswa dari setiap kelas tanpa mengubah buku tabungan utama.'
                : `Catatan penyetoran dana tabungan per siswa untuk Kelas ${currentUser.assignedClassName || '-'}.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Catat Setor Bank / Pihak Ke-3
            </button>
            <button
              type="button"
              onClick={() =>
                exportBankDepositsToExcel(
                  filteredDeposits,
                  'Laporan_Setor_Bank_Per_Siswa_SiTabung_MSQ',
                  cashSnapshots,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak Laporan
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NIS, bank, pihak ketiga, no. bukti..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            />
          </div>

          {isAdmin && (
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            >
              <option value="all">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'all' | BankDepositDestinationType)
            }
            className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
          >
            <option value="all">Semua Tujuan</option>
            <option value="bank">Bank</option>
            <option value="pihak_ketiga">Pihak Ketiga</option>
          </select>

          <div className="flex gap-2">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="flex-1 px-2.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            >
              <option value="all">Semua Bulan</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthKey(m)}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'valid' | 'cancelled')
              }
              className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            >
              <option value="all">Semua Status</option>
              <option value="valid">Valid</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Siswa & Kelas</th>
                <th className="py-3 px-4">Tujuan (Bank / Pihak Ke-3)</th>
                <th className="py-3 px-4">No. Rek / Bukti</th>
                <th className="py-3 px-4 text-right">Nominal Setor</th>
                <th className="py-3 px-4 text-right">Kas Guru (Sebelum → Setelah)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredDeposits.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-sm text-slate-500">
                    Belum ada catatan penyetoran ke bank atau pihak ketiga pada filter ini.
                  </td>
                </tr>
              ) : (
                filteredDeposits.map((b) => (
                  <tr
                    key={b.id}
                    className={`hover:bg-slate-50/70 ${
                      b.status === 'cancelled' ? 'opacity-60 bg-slate-50/50' : ''
                    }`}
                  >
                    <td className="py-3 px-4 text-xs font-mono-num whitespace-nowrap text-slate-700">
                      {formatDateId(b.date)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-semibold text-slate-900">
                        {b.studentName || 'Kolektif Kelas'}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {b.studentNis ? (
                          <span className="font-mono-num">{b.studentNis} · </span>
                        ) : null}
                        {b.classId === 'all' ? 'Semua Kelas' : `Kelas ${b.className}`}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Petugas: {b.recordedByName}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-semibold text-slate-900">{b.destinationName}</p>
                      <p
                        className={`mt-0.5 font-medium ${
                          b.destinationType === 'bank'
                            ? 'text-emerald-700'
                            : 'text-[#FF8C00]'
                        }`}
                      >
                        {b.destinationType === 'bank' ? 'Bank' : 'Pihak Ketiga'}
                      </p>
                      {b.note && (
                        <p className="text-slate-500 mt-0.5 max-w-xs truncate" title={b.note}>
                          {b.note}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-600">
                      {b.accountNumber ? <p>Rek: {b.accountNumber}</p> : null}
                      {b.referenceNumber ? <p>Ref: {b.referenceNumber}</p> : null}
                      {!b.accountNumber && !b.referenceNumber ? '-' : null}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-bold whitespace-nowrap ${
                        b.status === 'cancelled'
                          ? 'line-through text-slate-400'
                          : 'text-slate-900'
                      }`}
                    >
                      {formatRupiah(b.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs whitespace-nowrap">
                      {b.status === 'valid' && cashSnapshots[b.id] ? (
                        <div>
                          <span className="text-slate-600">
                            {formatRupiah(cashSnapshots[b.id].cashBefore)}
                          </span>
                          <span className="mx-1 text-slate-400">→</span>
                          <span
                            className={`font-bold ${
                              cashSnapshots[b.id].cashAfter < 0
                                ? 'text-red-600'
                                : cashSnapshots[b.id].cashAfter === 0
                                  ? 'text-emerald-700'
                                  : 'text-[#FF8C00]'
                            }`}
                          >
                            {formatRupiah(cashSnapshots[b.id].cashAfter)}
                          </span>
                          <span className="block text-[10px] text-slate-400 font-sans mt-0.5">
                            Ref. Utama: {formatRupiah(b.mainSavingsSnapshot)}
                          </span>
                        </div>
                      ) : b.status === 'cancelled' ? (
                        <span className="text-[11px] text-slate-400 font-sans">
                          Dibatalkan (Ref: {formatRupiah(b.mainSavingsSnapshot)})
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Ref: {formatRupiah(b.mainSavingsSnapshot)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {b.status === 'valid' ? (
                        <span className="font-semibold text-emerald-700">Valid</span>
                      ) : (
                        <div>
                          <span className="font-semibold text-red-700">Dibatalkan</span>
                          {b.cancelReason && (
                            <p className="text-[11px] text-slate-500 max-w-[160px] truncate" title={b.cancelReason}>
                              {b.cancelReason}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {b.status === 'valid' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(b);
                            setCancelReason('');
                            setCancelError(null);
                          }}
                          title="Batalkan / Koreksi Catatan"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Batalkan
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Deposit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 overflow-y-auto no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl p-6 space-y-4 my-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Catat Setoran ke Bank / Pihak Ketiga
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tersimpan terpisah & tidak mengurangi saldo tabungan siswa di buku utama.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Read-only Live Cash Simulation Strip */}
            <div className="p-3.5 rounded-lg bg-[#E1F5FE]/60 border border-[#004aad]/15 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <span className="text-slate-600 block">Tabungan Utama</span>
                  <p className="font-mono-num font-bold text-[#004aad] mt-0.5">
                    {formatRupiah(modalStudentRef.mainBalance)}
                  </p>
                  <span className="text-[10px] text-slate-500">Tetap (tidak berubah)</span>
                </div>
                <div>
                  <span className="text-slate-600 block">Sudah Disetor</span>
                  <p className="font-mono-num font-bold text-emerald-700 mt-0.5">
                    {formatRupiah(modalStudentRef.deposited)}
                  </p>
                  <span className="text-[10px] text-slate-500">Setoran sebelumnya</span>
                </div>
                <div>
                  <span className="text-slate-600 block">Sebelum Setor Ini</span>
                  <p className="font-mono-num font-bold text-slate-900 mt-0.5">
                    {formatRupiah(modalStudentRef.rawRemaining)}
                  </p>
                  <span className="text-[10px] text-slate-500">Di tangan guru</span>
                </div>
                <div>
                  <span className="text-slate-600 block">Setelah Setor Ini</span>
                  <p
                    className={`font-mono-num font-bold mt-0.5 ${
                      projectedCashAfter < 0
                        ? 'text-red-600'
                        : projectedCashAfter === 0
                          ? 'text-emerald-700'
                          : 'text-[#FF8C00]'
                    }`}
                  >
                    {formatRupiah(projectedCashAfter)}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {projectedCashAfter < 0
                      ? 'Melebihi kas di tangan'
                      : projectedCashAfter === 0
                        ? 'Lunas disetor'
                        : 'Sisa di tangan guru'}
                  </span>
                </div>
              </div>
              {selectedModalStudent && (
                <p className="text-[11px] text-slate-600 border-t border-[#004aad]/10 pt-2">
                  Simulasi untuk <strong>{selectedModalStudent.fullName}</strong>: saldo Tabungan
                  Utama tetap <strong>{formatRupiah(modalStudentRef.mainBalance)}</strong>.
                  {liveModalAmount > 0
                    ? ` Setelah menyetor ${formatRupiah(liveModalAmount)}, uang siswa yang masih dipegang guru menjadi ${formatRupiah(projectedCashAfter)}.`
                    : ` Saat ini uang siswa yang masih dipegang guru sebesar ${formatRupiah(modalStudentRef.rawRemaining)}.`}
                </p>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kelas *
                  </label>
                  {isAdmin ? (
                    <select
                      value={activeFormClassId}
                      onChange={(e) => handleFormClassChange(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Kelas {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={`Kelas ${currentUser.assignedClassName || '-'}`}
                      readOnly
                      className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Setor *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Pilih Siswa *
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={formStudentSearch}
                    onChange={(e) => setFormStudentSearch(e.target.value)}
                    placeholder="Filter nama atau NIS siswa..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
                <select
                  value={formStudentId}
                  onChange={(e) => setFormStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  required
                >
                  <option value="">-- Pilih Siswa --</option>
                  {modalClassStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.nis}) — Saldo: {formatRupiah(s.balance)}
                    </option>
                  ))}
                </select>
                {modalClassStudents.length === 0 && (
                  <p className="text-[11px] text-amber-700">
                    Tidak ada siswa ditemukan di kelas/pencarian ini.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jenis Tujuan Penyetoran *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDestType('bank')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg border cursor-pointer ${
                      destType === 'bank'
                        ? 'bg-[#004aad] text-white border-[#004aad]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Landmark className="w-4 h-4" />
                    Bank
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestType('pihak_ketiga')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-lg border cursor-pointer ${
                      destType === 'pihak_ketiga'
                        ? 'bg-[#FF8C00] text-white border-[#FF8C00]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                    Pihak Ketiga
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama {destType === 'bank' ? 'Bank' : 'Pihak Ketiga'} *
                </label>
                <input
                  type="text"
                  list="dest-suggestions"
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  maxLength={120}
                  placeholder={
                    destType === 'bank'
                      ? 'Contoh: Bank Syariah Indonesia (BSI)'
                      : 'Contoh: Bendahara Utama Madrasah'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  required
                />
                <datalist id="dest-suggestions">
                  {DESTINATION_SUGGESTIONS[destType].map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Rekening / Akun (Opsional)
                  </label>
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    maxLength={60}
                    placeholder="Contoh: 7189234011"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Bukti / Slip / Ref (Opsional)
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    maxLength={60}
                    placeholder="Contoh: BSI-20261224-01"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nominal Setoran (Rp) *
                  </label>
                  {modalStudentRef.remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmountInput(String(modalStudentRef.remaining))}
                      className="text-[11px] font-semibold text-[#004aad] hover:underline cursor-pointer"
                    >
                      Isi semua di tangan guru ({formatRupiah(modalStudentRef.remaining)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="Contoh: 500000"
                  className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan / Keterangan
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  placeholder="Contoh: Setoran tabungan siswa pekan ke-3 Desember"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Catatan Setoran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Batalkan Catatan Setoran
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Saldo Tabungan Utama tidak berubah. Riwayat tetap tersimpan sebagai audit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p>
                <span className="text-slate-500">Siswa:</span>{' '}
                <strong className="text-slate-900">
                  {cancelTarget.studentName || 'Kolektif Kelas'}
                </strong>
                {cancelTarget.studentNis ? ` (${cancelTarget.studentNis})` : ''} · Kelas{' '}
                {cancelTarget.className}
              </p>
              <p>
                <span className="text-slate-500">Tujuan:</span>{' '}
                <strong className="text-slate-900">{cancelTarget.destinationName}</strong> (
                {cancelTarget.destinationType === 'bank' ? 'Bank' : 'Pihak Ketiga'})
              </p>
              <p>
                <span className="text-slate-500">Nominal:</span>{' '}
                <strong className="text-slate-900 font-mono-num">
                  {formatRupiah(cancelTarget.amount)}
                </strong>{' '}
                · {formatDateId(cancelTarget.date)}
              </p>
            </div>

            {cancelError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {cancelError}
              </div>
            )}

            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Alasan Pembatalan / Koreksi (Wajib)
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Contoh: Salah input nominal atau ganda dengan bukti transfer sebelumnya..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {cancelling ? 'Memproses...' : 'Konfirmasi Pembatalan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
