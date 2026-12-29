import React, { useMemo } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Printer,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ClassRoom,
  MadrasahSettings,
  NavSection,
  RecapTab,
  SavingsTransaction,
  Student,
  TransactionType,
  UserProfile,
} from '../types';
import {
  formatDateId,
  formatRupiah,
  formatShortMonthKey,
} from '../utils/formatters';

interface DashboardViewProps {
  currentUser: UserProfile;
  settings?: MadrasahSettings;
  classes: ClassRoom[];
  students: Student[];
  transactions: SavingsTransaction[];
  onOpenTransactionModal: (type: TransactionType) => void;
  onNavigate: (section: NavSection, recapTab?: RecapTab) => void;
  onOpenStudentLedger: (studentId: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  settings,
  classes,
  students,
  transactions,
  onOpenTransactionModal,
  onNavigate,
  onOpenStudentLedger,
}) => {
  const validTxs = useMemo(
    () => transactions.filter((t) => t.status === 'valid'),
    [transactions],
  );

  const metrics = useMemo(() => {
    const totalBalance = students.reduce((acc, s) => acc + s.balance, 0);
    const totalDeposit = validTxs
      .filter((t) => t.type === 'deposit')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalWithdraw = validTxs
      .filter((t) => t.type === 'withdraw')
      .reduce((acc, t) => acc + t.amount, 0);
    const activeSavers = students.filter(
      (s) => s.status === 'aktif' && s.balance > 0,
    ).length;
    return {
      totalBalance,
      totalDeposit,
      totalWithdraw,
      activeSavers,
      totalStudents: students.length,
    };
  }, [students, validTxs]);

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { monthKey: string; deposit: number; withdraw: number }>();
    validTxs.forEach((t) => {
      const existing = map.get(t.monthKey) || {
        monthKey: t.monthKey,
        deposit: 0,
        withdraw: 0,
      };
      if (t.type === 'deposit') existing.deposit += t.amount;
      else existing.withdraw += t.amount;
      map.set(t.monthKey, existing);
    });
    const sorted = Array.from(map.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .slice(-6);
    const maxVal = Math.max(
      1,
      ...sorted.map((item) => Math.max(item.deposit, item.withdraw)),
    );
    return { items: sorted, maxVal };
  }, [validTxs]);

  const classDistribution = useMemo(() => {
    return classes
      .map((c) => {
        const clsStudents = students.filter((s) => s.classId === c.id);
        const balance = clsStudents.reduce((acc, s) => acc + s.balance, 0);
        return {
          id: c.id,
          name: c.name,
          studentCount: clsStudents.length,
          balance,
        };
      })
      .sort((a, b) => b.balance - a.balance);
  }, [classes, students]);

  const maxClassBalance = Math.max(
    1,
    ...classDistribution.map((c) => c.balance),
  );

  const recentTransactions = validTxs.slice(0, 8);

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Action Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#004aad]">
            Assalamu'alaikum, {currentUser.name}
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            {currentUser.role === 'admin'
              ? 'Ikhtisar Keuangan Tabungan Madrasah'
              : `Ikhtisar Tabungan Kelas ${currentUser.assignedClassName || ''}`}
          </h2>
          {settings && (
            <p className="text-xs font-medium text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {settings.supervisingBody?.trim() && (
                <>
                  <span>{settings.supervisingBody.trim()}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="text-slate-700 font-semibold">
                {settings.schoolName}
              </span>
              <span aria-hidden="true">·</span>
              <span>Tahun Ajaran {settings.academicYear}</span>
            </p>
          )}
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            {currentUser.taskDescription ||
              'Pantau arus kas masuk dan keluar, saldo aktif siswa, serta cetak buku mutasi secara langsung.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenTransactionModal('deposit')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowDownLeft className="w-4 h-4" />
            Catat Setoran
          </button>
          <button
            type="button"
            onClick={() => onOpenTransactionModal('withdraw')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#FF8C00] hover:bg-[#e67e00] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            Catat Penarikan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('recaps', 'student_ledger')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#004aad]" />
            Buku Tabungan
          </button>
        </div>
      </div>

      {/* 4-Column KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Saldo Aktif
            </span>
            <Wallet className="w-4 h-4 text-[#004aad]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#004aad] font-mono-num">
            {formatRupiah(metrics.totalBalance)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Akumulasi seluruh siswa terdaftar
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Tabungan Masuk
            </span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono-num">
            {formatRupiah(metrics.totalDeposit)}
          </p>
          <p className="mt-1.5 text-xs text-emerald-700 font-medium">
            {validTxs.filter((t) => t.type === 'deposit').length} transaksi setoran valid
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Tabungan Keluar
            </span>
            <ArrowUpRight className="w-4 h-4 text-[#FF8C00]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono-num">
            {formatRupiah(metrics.totalWithdraw)}
          </p>
          <p className="mt-1.5 text-xs text-amber-700 font-medium">
            {validTxs.filter((t) => t.type === 'withdraw').length} transaksi penarikan valid
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Penabung Aktif
            </span>
            <Users className="w-4 h-4 text-[#004aad]" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 font-mono-num">
            {metrics.activeSavers}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {metrics.totalStudents} siswa
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Tersebar pada {classes.length} rombel kelas
          </p>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Cashflow Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tren Arus Tabungan Bulanan
              </h3>
              <p className="text-xs text-slate-500">
                Perbandingan total setoran masuk vs penarikan keluar
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#004aad]" />
                Masuk
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#FF8C00]" />
                Keluar
              </span>
            </div>
          </div>

          {monthlyChartData.items.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Belum ada data transaksi bulanan untuk ditampilkan.
            </div>
          ) : (
            <div className="h-56 flex items-end justify-between gap-3 pt-6 pb-2 border-b border-slate-200">
              {monthlyChartData.items.map((item) => {
                const depPct = Math.max(
                  4,
                  Math.round((item.deposit / monthlyChartData.maxVal) * 100),
                );
                const witPct = Math.max(
                  item.withdraw > 0 ? 4 : 0,
                  Math.round((item.withdraw / monthlyChartData.maxVal) * 100),
                );
                return (
                  <div
                    key={item.monthKey}
                    className="flex-1 flex flex-col items-center h-full justify-end group"
                  >
                    <div className="w-full flex items-end justify-center gap-1.5 h-40">
                      <div
                        className="w-4 sm:w-6 bg-[#004aad] rounded-t-sm transition-opacity group-hover:opacity-90"
                        style={{ height: `${depPct}%` }}
                        title={`Masuk ${formatShortMonthKey(item.monthKey)}: ${formatRupiah(item.deposit)}`}
                      />
                      <div
                        className="w-4 sm:w-6 bg-[#FF8C00] rounded-t-sm transition-opacity group-hover:opacity-90"
                        style={{ height: `${witPct}%` }}
                        title={`Keluar ${formatShortMonthKey(item.monthKey)}: ${formatRupiah(item.withdraw)}`}
                      />
                    </div>
                    <span className="mt-2.5 text-[11px] font-medium text-slate-600 font-mono-num whitespace-nowrap">
                      {formatShortMonthKey(item.monthKey)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Menampilkan hingga 6 bulan mutasi terakhir
            </span>
            <button
              type="button"
              onClick={() => onNavigate('recaps', 'per_month')}
              className="font-semibold text-[#004aad] hover:underline cursor-pointer"
            >
              Lihat Rekap Per Bulan →
            </button>
          </div>
        </div>

        {/* Class Distribution */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Sebaran Saldo Per Kelas
                </h3>
                <p className="text-xs text-slate-500">
                  Total saldo aktif masing-masing rombel
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('recaps', 'per_class')}
                className="text-xs font-semibold text-[#004aad] hover:underline cursor-pointer"
              >
                Detail
              </button>
            </div>

            {classDistribution.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Belum ada kelas terdaftar.
              </p>
            ) : (
              <div className="space-y-3.5">
                {classDistribution.slice(0, 6).map((cls) => {
                  const pct = Math.max(
                    3,
                    Math.round((cls.balance / maxClassBalance) * 100),
                  );
                  return (
                    <div key={cls.id}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-800">
                          Kelas {cls.name}{' '}
                          <span className="font-normal text-slate-500">
                            · {cls.studentCount} siswa
                          </span>
                        </span>
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatRupiah(cls.balance)}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#0056B3] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('recaps', 'overall')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#004aad] hover:underline cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Buka Pusat 5 Rekap & Cetak Kop
            </button>
          </div>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Mutasi Transaksi Terbaru
            </h3>
            <p className="text-xs text-slate-500">
              Klik nama siswa untuk membuka Buku Tabungan / Kartu Mutasi
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-[#004aad] hover:underline cursor-pointer"
          >
            Semua Transaksi →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Siswa</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4 text-right">Nominal</th>
                <th className="py-3 px-4 text-right">Saldo Akhir</th>
                <th className="py-3 px-4">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Belum ada catatan transaksi tabungan.
                  </td>
                </tr>
              ) : (
                recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-xs text-slate-600 font-mono-num whitespace-nowrap">
                      {formatDateId(tx.date)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() => onOpenStudentLedger(tx.studentId)}
                        className="text-left hover:text-[#004aad] hover:underline cursor-pointer"
                      >
                        {tx.studentName}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {tx.className}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                      {tx.type === 'deposit' ? (
                        <span className="text-emerald-700 inline-flex items-center gap-1">
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          Masuk
                        </span>
                      ) : (
                        <span className="text-[#FF8C00] inline-flex items-center gap-1">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Keluar
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-num font-semibold whitespace-nowrap ${
                        tx.type === 'deposit' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {tx.type === 'deposit' ? '+' : '-'}
                      {formatRupiah(tx.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                      {formatRupiah(tx.balanceAfter)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {tx.note}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
