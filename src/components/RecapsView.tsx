import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  BookOpen,
  Download,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  BankDeposit,
  ClassRoom,
  RecapTab,
  SavingsTransaction,
  Student,
  StudentStatus,
  UserProfile,
} from '../types';
import {
  formatDateId,
  formatMonthKey,
  formatRupiah,
  formatShortMonthKey,
} from '../utils/formatters';
import {
  exportRecapToExcel,
  exportStudentsToExcel,
} from '../utils/excelService';
import { PrintPayload } from './PrintPreviewModal';
import { BankDepositRecapPanel } from './BankDepositRecapPanel';

interface RecapsViewProps {
  activeTab: RecapTab;
  onChangeTab: (tab: RecapTab) => void;
  classes: ClassRoom[];
  students: Student[];
  transactions: SavingsTransaction[];
  bankDeposits: BankDeposit[];
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  onOpenPrint: (payload: PrintPayload) => void;
  currentUser: UserProfile;
  onCancelTransaction: (txId: string, reason: string) => Promise<void>;
}

const TABS: { id: RecapTab; label: string }[] = [
  { id: 'overall', label: '1. Rekap Keseluruhan' },
  { id: 'per_class', label: '2. Rekap Per Kelas' },
  { id: 'per_student', label: '3. Rekap Per Siswa' },
  { id: 'per_month', label: '4. Rekap Per Bulan' },
  { id: 'student_ledger', label: '5. Buku Tabungan Siswa' },
  { id: 'bank_deposits', label: '6. Rekap Setor Bank / Pihak Ke-3' },
];

export const RecapsView: React.FC<RecapsViewProps> = ({
  activeTab,
  onChangeTab,
  classes,
  students,
  transactions,
  bankDeposits,
  selectedStudentId,
  onSelectStudentId,
  onOpenPrint,
  currentUser,
  onCancelTransaction,
}) => {
  const [cancelTarget, setCancelTarget] = useState<SavingsTransaction | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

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
      await onCancelTransaction(cancelTarget.id, cancelReason.trim());
      setCancelTarget(null);
      setCancelReason('');
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : String(err));
    } finally {
      setCancelling(false);
    }
  };
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => {
      if (t.monthKey) set.add(t.monthKey);
    });
    bankDeposits.forEach((b) => {
      if (b.monthKey) set.add(b.monthKey);
    });
    return Array.from(set).sort().reverse();
  }, [transactions, bankDeposits]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.guardianName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, classFilter, statusFilter, search]);

  const filteredValidTransactions = useMemo(() => {
    const studentIdSet = new Set(filteredStudents.map((s) => s.id));
    return transactions.filter((t) => {
      if (t.status === 'cancelled') return false;
      if (classFilter !== 'all' && t.classId !== classFilter) return false;
      if (statusFilter !== 'all' && !studentIdSet.has(t.studentId)) return false;
      if (monthFilter !== 'all' && t.monthKey !== monthFilter) return false;
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      return true;
    });
  }, [
    transactions,
    filteredStudents,
    classFilter,
    statusFilter,
    monthFilter,
    dateFrom,
    dateTo,
  ]);

  // 1. Overall KPIs
  const overallStats = useMemo(() => {
    const totalBalance = filteredStudents.reduce((acc, s) => acc + s.balance, 0);
    const totalDeposit = filteredValidTransactions
      .filter((t) => t.type === 'deposit')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalWithdraw = filteredValidTransactions
      .filter((t) => t.type === 'withdraw')
      .reduce((acc, t) => acc + t.amount, 0);
    const activeSavers = filteredStudents.filter((s) => s.balance > 0).length;
    return {
      totalBalance,
      totalDeposit,
      totalWithdraw,
      netFlow: totalDeposit - totalWithdraw,
      activeSavers,
      studentCount: filteredStudents.length,
    };
  }, [filteredStudents, filteredValidTransactions]);

  // 2. Per-Class Summary
  const classSummaryRows = useMemo(() => {
    return classes
      .filter((c) => classFilter === 'all' || c.id === classFilter)
      .map((c) => {
        const clsStudents = filteredStudents.filter((s) => s.classId === c.id);
        const clsTxs = filteredValidTransactions.filter((t) => t.classId === c.id);
        const totalDeposit = clsTxs
          .filter((t) => t.type === 'deposit')
          .reduce((acc, t) => acc + t.amount, 0);
        const totalWithdraw = clsTxs
          .filter((t) => t.type === 'withdraw')
          .reduce((acc, t) => acc + t.amount, 0);
        const totalBalance = clsStudents.reduce((acc, s) => acc + s.balance, 0);
        return {
          classId: c.id,
          className: c.name,
          grade: c.grade,
          homeroomTeacherName: c.homeroomTeacherName || '-',
          studentCount: clsStudents.length,
          activeSavers: clsStudents.filter((s) => s.balance > 0).length,
          totalDeposit,
          totalWithdraw,
          totalBalance,
        };
      });
  }, [classes, classFilter, filteredStudents, filteredValidTransactions]);

  // 4. Per-Month Matrix
  const monthlyRows = useMemo(() => {
    const map = new Map<
      string,
      {
        monthKey: string;
        txCount: number;
        totalDeposit: number;
        totalWithdraw: number;
        netChange: number;
      }
    >();
    filteredValidTransactions.forEach((t) => {
      const cur = map.get(t.monthKey) || {
        monthKey: t.monthKey,
        txCount: 0,
        totalDeposit: 0,
        totalWithdraw: 0,
        netChange: 0,
      };
      cur.txCount += 1;
      if (t.type === 'deposit') cur.totalDeposit += t.amount;
      else cur.totalWithdraw += t.amount;
      cur.netChange = cur.totalDeposit - cur.totalWithdraw;
      map.set(t.monthKey, cur);
    });
    return Array.from(map.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  }, [filteredValidTransactions]);

  const maxMonthlyVal = Math.max(
    1,
    ...monthlyRows.map((m) => Math.max(m.totalDeposit, m.totalWithdraw)),
  );

  // 5. Student Passbook / Running Balance Ledger
  const activeLedgerStudent = useMemo(() => {
    return (
      students.find((s) => s.id === selectedStudentId) ||
      filteredStudents[0] ||
      students[0] ||
      null
    );
  }, [students, filteredStudents, selectedStudentId]);

  const studentLedgerRows = useMemo(() => {
    if (!activeLedgerStudent) return [];
    const stuTxs = transactions
      .filter((t) => t.studentId === activeLedgerStudent.id)
      .filter((t) => {
        if (monthFilter !== 'all' && t.monthKey !== monthFilter) return false;
        if (dateFrom && t.date < dateFrom) return false;
        if (dateTo && t.date > dateTo) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = a.date.localeCompare(b.date);
        if (cmp !== 0) return cmp;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      });

    let running = 0;
    return stuTxs.map((t) => {
      if (t.status === 'valid') {
        running += t.type === 'deposit' ? t.amount : -t.amount;
      }
      return {
        ...t,
        runningBalance: running,
      };
    });
  }, [activeLedgerStudent, transactions, monthFilter, dateFrom, dateTo]);

  const filterSubtitle = useMemo(() => {
    const parts: string[] = [];
    if (classFilter === 'all') parts.push('Semua Kelas');
    else {
      const cls = classes.find((c) => c.id === classFilter);
      if (cls) parts.push(`Kelas ${cls.name}`);
    }
    if (monthFilter !== 'all') parts.push(`Bulan ${formatMonthKey(monthFilter)}`);
    if (dateFrom || dateTo) {
      parts.push(`Periode ${dateFrom || '...'} s/d ${dateTo || '...'}`);
    }
    if (statusFilter !== 'all') parts.push(`Status ${statusFilter.toUpperCase()}`);
    return parts.join(' · ');
  }, [classFilter, classes, monthFilter, dateFrom, dateTo, statusFilter]);

  return (
    <div className="space-y-5">
      {/* 5 Recap Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-1.5">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#004aad] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa atau NIS..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
          />
        </div>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
        >
          <option value="all">Semua Kelas</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              Kelas {c.name}
            </option>
          ))}
        </select>

        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
        >
          <option value="all">Semua Bulan</option>
          {availableMonths.map((m) => (
            <option key={m} value={m}>
              {formatMonthKey(m)}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          title="Tanggal Mulai"
          className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
        />

        <div className="flex gap-2">
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Tanggal Akhir"
            className="flex-1 px-2.5 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | StudentStatus)}
            className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
          >
            <option value="all">Status: Semua</option>
            <option value="aktif">Aktif</option>
            <option value="lulus">Lulus</option>
            <option value="pindah">Pindah</option>
          </select>
        </div>
      </div>

      {/* TAB 1: REKAP KESELURUHAN */}
      {activeTab === 'overall' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500 font-medium">Total Saldo Aktif</span>
              <p className="mt-2 text-2xl font-bold text-[#004aad] font-mono-num">
                {formatRupiah(overallStats.totalBalance)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500 font-medium">Total Setoran Masuk</span>
              <p className="mt-2 text-2xl font-bold text-emerald-700 font-mono-num">
                {formatRupiah(overallStats.totalDeposit)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500 font-medium">Total Penarikan Keluar</span>
              <p className="mt-2 text-2xl font-bold text-[#FF8C00] font-mono-num">
                {formatRupiah(overallStats.totalWithdraw)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs text-slate-500 font-medium">Penabung Aktif</span>
              <p className="mt-2 text-2xl font-bold text-slate-900 font-mono-num">
                {overallStats.activeSavers} / {overallStats.studentCount}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Grafik Tren Tabungan Keseluruhan
                </h3>
                <p className="text-xs text-slate-500">{filterSubtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportStudentsToExcel(filteredStudents, 'Rekap_Keseluruhan')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Excel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenPrint({
                      kind: 'overall',
                      title: 'Rekapitulasi Tabungan Siswa Keseluruhan',
                      subtitle: filterSubtitle,
                      studentSummaryRows: filteredStudents,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Kop Madrasah
                </button>
              </div>
            </div>

            {monthlyRows.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Tidak ada mutasi pada periode filter ini.
              </p>
            ) : (
              <div className="h-52 flex items-end gap-3 pt-4 pb-2 border-b border-slate-200">
                {monthlyRows.map((m) => (
                  <div key={m.monthKey} className="flex-1 flex flex-col items-center h-full justify-end">
                    <div className="flex items-end gap-1.5 h-36">
                      <div
                        className="w-5 sm:w-7 bg-[#004aad] rounded-t-sm"
                        style={{
                          height: `${Math.max(4, Math.round((m.totalDeposit / maxMonthlyVal) * 100))}%`,
                        }}
                        title={`Masuk: ${formatRupiah(m.totalDeposit)}`}
                      />
                      <div
                        className="w-5 sm:w-7 bg-[#FF8C00] rounded-t-sm"
                        style={{
                          height: `${Math.max(m.totalWithdraw > 0 ? 4 : 0, Math.round((m.totalWithdraw / maxMonthlyVal) * 100))}%`,
                        }}
                        title={`Keluar: ${formatRupiah(m.totalWithdraw)}`}
                      />
                    </div>
                    <span className="mt-2 text-[11px] font-mono-num text-slate-600">
                      {formatShortMonthKey(m.monthKey)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: REKAP PER KELAS */}
      {activeTab === 'per_class' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Rekapitulasi Tabungan Per Kelas / Rombel
              </h3>
              <p className="text-xs text-slate-500">{filterSubtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportRecapToExcel(
                    'Rekap_Per_Kelas',
                    'Rekap_Per_Kelas_SiTabung_MSQ',
                    classSummaryRows.map((c) => ({
                      Kelas: c.className,
                      'Wali Kelas': c.homeroomTeacherName,
                      'Jumlah Siswa': c.studentCount,
                      'Penabung Aktif': c.activeSavers,
                      'Total Masuk (Rp)': c.totalDeposit,
                      'Total Keluar (Rp)': c.totalWithdraw,
                      'Saldo Aktif (Rp)': c.totalBalance,
                    })),
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenPrint({
                    kind: 'per_class',
                    title: 'Rekapitulasi Tabungan Per Kelas',
                    subtitle: filterSubtitle,
                    classRows: classSummaryRows,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Kop Madrasah
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4">Wali Kelas</th>
                  <th className="py-3 px-4 text-right">Siswa</th>
                  <th className="py-3 px-4 text-right">Total Masuk</th>
                  <th className="py-3 px-4 text-right">Total Keluar</th>
                  <th className="py-3 px-4 text-right">Total Saldo Aktif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classSummaryRows.map((c) => (
                  <tr key={c.classId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900">Kelas {c.className}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{c.homeroomTeacherName}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                      {c.studentCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-medium">
                      {formatRupiah(c.totalDeposit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00] font-medium">
                      {formatRupiah(c.totalWithdraw)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-[#004aad]">
                      {formatRupiah(c.totalBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-200 font-bold text-sm">
                  <td colSpan={2} className="py-3 px-4 text-right text-slate-700">
                    TOTAL KESELURUHAN
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {classSummaryRows.reduce((a, c) => a + c.studentCount, 0)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                    {formatRupiah(classSummaryRows.reduce((a, c) => a + c.totalDeposit, 0))}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00]">
                    {formatRupiah(classSummaryRows.reduce((a, c) => a + c.totalWithdraw, 0))}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-[#004aad]">
                    {formatRupiah(classSummaryRows.reduce((a, c) => a + c.totalBalance, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REKAP PER SISWA */}
      {activeTab === 'per_student' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Rekap Saldo Terkini Per Siswa
              </h3>
              <p className="text-xs text-slate-500">
                Klik tombol Buku Mutasi pada baris siswa untuk melihat rincian keluar-masuk.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportStudentsToExcel(filteredStudents, 'Rekap_Per_Siswa')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenPrint({
                    kind: 'overall',
                    title: 'Daftar Saldo Tabungan Per Siswa',
                    subtitle: filterSubtitle,
                    studentSummaryRows: filteredStudents,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Daftar Saldo
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">NIS</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">Kelas</th>
                  <th className="py-3 px-4 text-right">Total Masuk</th>
                  <th className="py-3 px-4 text-right">Total Keluar</th>
                  <th className="py-3 px-4 text-right">Saldo Terkini</th>
                  <th className="py-3 px-4 text-right">Buku Mutasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-600">{s.nis}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{s.fullName}</td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700">{s.className}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                      {formatRupiah(s.totalDeposit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00]">
                      {formatRupiah(s.totalWithdraw)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-[#004aad]">
                      {formatRupiah(s.balance)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStudentId(s.id);
                          onChangeTab('student_ledger');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-md cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Lihat Mutasi
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: REKAP PER BULAN */}
      {activeTab === 'per_month' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Rekapitulasi Mutasi Bulanan (YYYY-MM)
              </h3>
              <p className="text-xs text-slate-500">{filterSubtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportRecapToExcel(
                    'Rekap_Per_Bulan',
                    'Rekap_Per_Bulan_SiTabung_MSQ',
                    monthlyRows.map((m) => ({
                      Bulan: formatMonthKey(m.monthKey),
                      Kode: m.monthKey,
                      'Jumlah Transaksi': m.txCount,
                      'Total Masuk (Rp)': m.totalDeposit,
                      'Total Keluar (Rp)': m.totalWithdraw,
                      'Selisih Bersih (Rp)': m.netChange,
                    })),
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenPrint({
                    kind: 'per_month',
                    title: 'Rekapitulasi Mutasi Tabungan Per Bulan',
                    subtitle: filterSubtitle,
                    monthRows: monthlyRows,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Kop Madrasah
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Periode Bulan</th>
                  <th className="py-3 px-4 text-right">Jumlah Transaksi</th>
                  <th className="py-3 px-4 text-right">Total Masuk</th>
                  <th className="py-3 px-4 text-right">Total Keluar</th>
                  <th className="py-3 px-4 text-right">Selisih Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {monthlyRows.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {formatMonthKey(m.monthKey)}{' '}
                      <span className="text-xs font-mono-num font-normal text-slate-500">
                        ({m.monthKey})
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                      {m.txCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-medium">
                      {formatRupiah(m.totalDeposit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00] font-medium">
                      {formatRupiah(m.totalWithdraw)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-bold ${
                        m.netChange >= 0 ? 'text-[#004aad]' : 'text-red-600'
                      }`}
                    >
                      {m.netChange >= 0 ? '+' : ''}
                      {formatRupiah(m.netChange)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: BUKU TABUNGAN / MUTASI PER SISWA */}
      {activeTab === 'student_ledger' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex-1 max-w-md">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pilih Siswa untuk Buku Tabungan / Kartu Mutasi
              </label>
              <select
                value={activeLedgerStudent?.id || ''}
                onChange={(e) => onSelectStudentId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              >
                {filteredStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.className}] {s.fullName} (NIS: {s.nis}) — Saldo: {formatRupiah(s.balance)}
                  </option>
                ))}
              </select>
            </div>

            {activeLedgerStudent && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    exportRecapToExcel(
                      'Buku_Tabungan',
                      `Buku_Tabungan_${activeLedgerStudent.nis}_${activeLedgerStudent.fullName.replace(/\s+/g, '_')}`,
                      studentLedgerRows.map((r, i) => ({
                        No: i + 1,
                        Tanggal: r.date,
                        'Debit Masuk (Rp)': r.type === 'deposit' ? r.amount : 0,
                        'Kredit Keluar (Rp)': r.type === 'withdraw' ? r.amount : 0,
                        'Saldo Berjalan (Rp)': r.runningBalance,
                        Keterangan: r.note,
                        Petugas: r.recordedByName,
                        Status: r.status === 'valid' ? 'Valid' : 'Dibatalkan',
                      })),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Mutasi Excel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenPrint({
                      kind: 'student_ledger',
                      title: 'Kartu Mutasi / Buku Tabungan Siswa',
                      subtitle: `Tahun Ajaran · ${filterSubtitle}`,
                      student: activeLedgerStudent,
                      ledgerRows: studentLedgerRows.filter((r) => r.status === 'valid'),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Buku Tabungan
                </button>
              </div>
            )}
          </div>

          {activeLedgerStudent ? (
            <>
              {/* Student Identity Strip */}
              <div className="bg-[#E1F5FE]/60 border border-[#004aad]/15 rounded-xl p-5 grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div>
                  <p className="text-xs text-slate-600">Nama Lengkap</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {activeLedgerStudent.fullName}
                  </p>
                  <p className="text-xs text-slate-500 font-mono-num">
                    NIS {activeLedgerStudent.nis} · Kelas {activeLedgerStudent.className}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-600">Wali Murid</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {activeLedgerStudent.guardianName}
                  </p>
                  <p className="text-xs text-slate-500 font-mono-num">
                    {activeLedgerStudent.guardianPhone || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-600">Total Masuk</p>
                  <p className="text-base font-bold text-emerald-700 font-mono-num mt-0.5">
                    {formatRupiah(activeLedgerStudent.totalDeposit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-600">Total Keluar</p>
                  <p className="text-base font-bold text-[#FF8C00] font-mono-num mt-0.5">
                    {formatRupiah(activeLedgerStudent.totalWithdraw)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-600">Saldo Akhir Aktif</p>
                  <p className="text-lg font-extrabold text-[#004aad] font-mono-num mt-0.5">
                    {formatRupiah(activeLedgerStudent.balance)}
                  </p>
                </div>
              </div>

              {/* Chronological Running Balance Ledger */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">No</th>
                        <th className="py-3 px-4">Tanggal</th>
                        <th className="py-3 px-4 text-right">Debit (Masuk)</th>
                        <th className="py-3 px-4 text-right">Kredit (Keluar)</th>
                        <th className="py-3 px-4 text-right">Saldo Berjalan</th>
                        <th className="py-3 px-4">Keterangan</th>
                        <th className="py-3 px-4">Petugas</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Koreksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {studentLedgerRows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-500">
                            Belum ada mutasi tabungan untuk siswa ini.
                          </td>
                        </tr>
                      ) : (
                        studentLedgerRows.map((row, idx) => {
                          const cancelled = row.status === 'cancelled';
                          const canCancel =
                            currentUser.role === 'admin' ||
                            (currentUser.role === 'wali_kelas' && row.classId === currentUser.assignedClassId);
                          return (
                            <tr
                              key={row.id}
                              className={cancelled ? 'bg-red-50/40 text-slate-400' : 'hover:bg-slate-50/70'}
                            >
                              <td className="py-3 px-4 font-mono-num text-xs">{idx + 1}</td>
                              <td className="py-3 px-4 font-mono-num text-xs whitespace-nowrap">
                                {formatDateId(row.date)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num font-semibold text-emerald-700 whitespace-nowrap">
                                {row.type === 'deposit' ? (
                                  <span className="inline-flex items-center gap-1">
                                    <ArrowDownLeft className="w-3.5 h-3.5" />
                                    {formatRupiah(row.amount)}
                                  </span>
                                ) : (
                                  '-'
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#FF8C00] whitespace-nowrap">
                                {row.type === 'withdraw' ? (
                                  <span className="inline-flex items-center gap-1">
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                    {formatRupiah(row.amount)}
                                  </span>
                                ) : (
                                  '-'
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                                {formatRupiah(row.runningBalance)}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-700">
                                {row.note}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600">
                                {row.recordedByName}
                              </td>
                              <td className="py-3 px-4 text-xs whitespace-nowrap">
                                {cancelled ? (
                                  <div>
                                    <span className="text-red-600 font-medium">Dibatalkan</span>
                                    <p className="text-[11px] text-red-500 max-w-[120px] truncate" title={row.cancelReason}>
                                      {row.cancelReason}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-emerald-700 font-medium">Valid</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {!cancelled && canCancel ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancelTarget(row);
                                      setCancelReason('');
                                      setCancelError(null);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    Batalkan
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Belum ada data siswa yang tersedia.
            </div>
          )}
        </div>
      )}

      {activeTab === 'bank_deposits' && (
        <BankDepositRecapPanel
          currentUser={currentUser}
          classes={classes}
          students={students}
          bankDeposits={bankDeposits}
          classFilter={classFilter}
          monthFilter={monthFilter}
          onOpenPrint={onOpenPrint}
        />
      )}

      {/* Cancel Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Batalkan & Koreksi Transaksi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Saldo siswa akan dikembalikan secara otomatis. Riwayat tetap tersimpan sebagai audit.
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
                <strong className="text-slate-900">{cancelTarget.studentName}</strong> ({cancelTarget.className})
              </p>
              <p>
                <span className="text-slate-500">Transaksi:</span>{' '}
                <strong className="text-slate-900">
                  {cancelTarget.type === 'deposit' ? 'Setoran' : 'Penarikan'}{' '}
                  {formatRupiah(cancelTarget.amount)}
                </strong>{' '}
                ({formatDateId(cancelTarget.date)})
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
                  placeholder="Contoh: Salah input nominal setoran oleh petugas..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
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
