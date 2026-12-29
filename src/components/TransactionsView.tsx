import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CloudUpload,
  Download,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  ClassRoom,
  SavingsTransaction,
  TransactionType,
  UserProfile,
} from '../types';
import { formatDateId, formatMonthKey, formatRupiah } from '../utils/formatters';
import { exportTransactionsToExcel } from '../utils/excelService';

interface TransactionsViewProps {
  transactions: SavingsTransaction[];
  classes: ClassRoom[];
  currentUser: UserProfile;
  onOpenModal: (type: TransactionType) => void;
  onCancelTransaction: (txId: string, reason: string) => Promise<void>;
  onOpenStudentLedger: (studentId: string) => void;
  onSyncToSheets?: () => Promise<void>;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  classes,
  currentUser,
  onOpenModal,
  onCancelTransaction,
  onOpenStudentLedger,
  onSyncToSheets,
}) => {
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'deposit' | 'withdraw'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'cancelled'>('all');

  const [cancelTarget, setCancelTarget] = useState<SavingsTransaction | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => {
      if (t.monthKey) set.add(t.monthKey);
    });
    return Array.from(set).sort().reverse();
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (classFilter !== 'all' && t.classId !== classFilter) return false;
      if (monthFilter !== 'all' && t.monthKey !== monthFilter) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        return (
          t.studentName.toLowerCase().includes(q) ||
          (t.studentNis || '').toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q) ||
          t.recordedByName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, search, classFilter, monthFilter, typeFilter, statusFilter]);

  const summary = useMemo(() => {
    const valid = filtered.filter((t) => t.status === 'valid');
    const totalIn = valid
      .filter((t) => t.type === 'deposit')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalOut = valid
      .filter((t) => t.type === 'withdraw')
      .reduce((acc, t) => acc + t.amount, 0);
    return { count: valid.length, totalIn, totalOut, net: totalIn - totalOut };
  }, [filtered]);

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

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Riwayat Transaksi Setoran & Penarikan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {summary.count} transaksi valid terfilter · Masuk:{' '}
            <span className="font-mono-num font-semibold text-emerald-700">
              {formatRupiah(summary.totalIn)}
            </span>{' '}
            · Keluar:{' '}
            <span className="font-mono-num font-semibold text-[#FF8C00]">
              {formatRupiah(summary.totalOut)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenModal('deposit')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Setoran Baru
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('withdraw')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#FF8C00] hover:bg-[#e67e00] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4" />
            Penarikan Baru
          </button>
          {onSyncToSheets && (
            <button
              type="button"
              disabled={syncing}
              onClick={async () => {
                setSyncing(true);
                try {
                  await onSyncToSheets();
                } finally {
                  setSyncing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
              title="Kirim dan perbarui data transaksi ke Google Spreadsheet"
            >
              <CloudUpload className="w-4 h-4" />
              {syncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
            </button>
          )}
          <button
            type="button"
            onClick={() => exportTransactionsToExcel(filtered)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, NIS, keterangan, atau petugas..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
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

        <div className="flex gap-2">
          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as 'all' | 'deposit' | 'withdraw')
            }
            className="flex-1 px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
          >
            <option value="all">Semua Jenis</option>
            <option value="deposit">Setoran</option>
            <option value="withdraw">Penarikan</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'valid' | 'cancelled')
            }
            className="flex-1 px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
          >
            <option value="all">Semua Status</option>
            <option value="valid">Valid</option>
            <option value="cancelled">Dibatalkan</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Siswa & NIS</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4 text-right">Nominal</th>
                <th className="py-3 px-4 text-right">Saldo Sesudah</th>
                <th className="py-3 px-4">Keterangan & Petugas</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Koreksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-10 text-center text-slate-500"
                  >
                    Tidak ada transaksi yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const isCancelled = tx.status === 'cancelled';
                  const canCancel =
                    currentUser.role === 'admin' ||
                    (currentUser.role === 'wali_kelas' && tx.classId === currentUser.assignedClassId);
                  return (
                    <tr
                      key={tx.id}
                      className={isCancelled ? 'bg-red-50/40 text-slate-400' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-3 px-4 text-xs font-mono-num whitespace-nowrap">
                        {formatDateId(tx.date)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenStudentLedger(tx.studentId)}
                          className="font-semibold text-slate-900 hover:text-[#004aad] hover:underline text-left cursor-pointer"
                        >
                          {tx.studentName}
                        </button>
                        <p className="text-xs text-slate-500 font-mono-num">
                          NIS {tx.studentNis || '-'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {tx.className}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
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
                        className={`py-3 px-4 text-right font-mono-num font-semibold whitespace-nowrap ${
                          isCancelled
                            ? 'line-through text-slate-400'
                            : tx.type === 'deposit'
                              ? 'text-emerald-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {tx.type === 'deposit' ? '+' : '-'}
                        {formatRupiah(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {formatRupiah(tx.balanceAfter)}
                      </td>
                      <td className="py-3 px-4 text-xs max-w-xs">
                        <p className="text-slate-800 truncate">{tx.note}</p>
                        <p className="text-slate-500 truncate">
                          Oleh: {tx.recordedByName}
                          {tx.isOverdraftOverride ? ` · Override: ${tx.overrideReason}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {isCancelled ? (
                          <div>
                            <span className="text-red-700 font-semibold">
                              Dibatalkan
                            </span>
                            <p className="text-[11px] text-red-600 max-w-[140px] truncate" title={tx.cancelReason}>
                              {tx.cancelReason}
                            </p>
                          </div>
                        ) : (
                          <span className="text-emerald-700 font-medium">
                            Valid
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {!isCancelled && canCancel ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTarget(tx);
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

      {/* Admin Cancel Confirmation Modal */}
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
