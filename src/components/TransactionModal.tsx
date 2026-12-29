import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  X,
} from 'lucide-react';
import { Student, TransactionType, UserProfile } from '../types';
import { formatRupiah, getTodayIso } from '../utils/formatters';

interface TransactionModalProps {
  isOpen: boolean;
  initialType?: TransactionType;
  initialStudentId?: string;
  students: Student[];
  currentUser: UserProfile;
  onClose: () => void;
  onSubmit: (payload: {
    studentId: string;
    type: TransactionType;
    amount: number;
    date: string;
    note: string;
    isOverdraftOverride?: boolean;
    overrideReason?: string;
  }) => Promise<void>;
}

const PRESET_AMOUNTS = [10000, 20000, 50000, 100000, 200000];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  initialType = 'deposit',
  initialStudentId = '',
  students,
  currentUser,
  onClose,
  onSubmit,
}) => {
  const [type, setType] = useState<TransactionType>(initialType);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId);
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [note, setNote] = useState('');
  const [isOverdraftOverride, setIsOverdraftOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => s.status === 'aktif' || s.id === selectedStudentId)
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q)
        );
      });
  }, [students, searchQuery, selectedStudentId]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId],
  );

  const numericAmount = Number(amountInput.replace(/[^0-9]/g, '')) || 0;
  const currentBalance = selectedStudent?.balance ?? 0;
  const projectedBalance =
    type === 'deposit' ? currentBalance + numericAmount : currentBalance - numericAmount;
  const wouldBeNegative = type === 'withdraw' && projectedBalance < 0;
  const isAdmin = currentUser.role === 'admin';

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedStudent) {
      setError('Pilih siswa terlebih dahulu.');
      return;
    }
    if (numericAmount <= 0) {
      setError('Masukkan nominal tabungan yang valid (lebih dari Rp 0).');
      return;
    }
    if (!date) {
      setError('Tanggal transaksi wajib diisi.');
      return;
    }
    if (wouldBeNegative) {
      if (!isAdmin) {
        setError(
          'Saldo tidak mencukupi. Wali kelas tidak diperbolehkan melakukan penarikan hingga saldo minus.',
        );
        return;
      }
      if (!isOverdraftOverride || overrideReason.trim().length < 3) {
        setError(
          'Penarikan melebihi saldo memerlukan centang Override Admin dan catatan alasan minimal 3 karakter.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      await onSubmit({
        studentId: selectedStudent.id,
        type,
        amount: numericAmount,
        date,
        note: note.trim(),
        isOverdraftOverride: wouldBeNegative && isAdmin ? isOverdraftOverride : false,
        overrideReason: wouldBeNegative && isAdmin ? overrideReason.trim() : '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-lg max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Catat Transaksi Tabungan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Petugas: {currentUser.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Tutup modal transaksi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Transaction Type Segmented Control */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Jenis Transaksi
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setType('deposit');
                  setIsOverdraftOverride(false);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  type === 'deposit'
                    ? 'bg-[#004aad] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" />
                Setoran (Masuk)
              </button>
              <button
                type="button"
                onClick={() => setType('withdraw')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  type === 'withdraw'
                    ? 'bg-[#FF8C00] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
                Penarikan (Keluar)
              </button>
            </div>
          </div>

          {/* Student Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Pilih Siswa
            </label>
            <div className="relative mb-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa, NIS, atau kelas..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
              />
            </div>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
              required
            >
              <option value="">-- Pilih siswa ({activeStudents.length} tersedia) --</option>
              {activeStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.className}] {s.fullName} (NIS: {s.nis}) — Saldo: {formatRupiah(s.balance)}
                </option>
              ))}
            </select>
          </div>

          {/* Current & Projected Balance Summary */}
          {selectedStudent && (
            <div className="p-4 rounded-lg bg-[#E1F5FE]/60 border border-[#004aad]/15 grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-600">Saldo Saat Ini</p>
                <p className="text-base font-bold text-slate-900 font-mono-num mt-0.5">
                  {formatRupiah(currentBalance)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-600">Proyeksi Saldo Akhir</p>
                <p
                  className={`text-base font-bold font-mono-num mt-0.5 ${
                    wouldBeNegative
                      ? 'text-red-600'
                      : type === 'deposit'
                        ? 'text-emerald-700'
                        : 'text-[#004aad]'
                  }`}
                >
                  {formatRupiah(projectedBalance)}
                </p>
              </div>
            </div>
          )}

          {/* Amount Input & Presets */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nominal (Rp)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, '');
                setAmountInput(digits ? Number(digits).toLocaleString('id-ID') : '');
              }}
              placeholder="Contoh: 50.000"
              className="w-full px-3.5 py-2.5 text-base font-semibold font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
              required
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountInput(preset.toLocaleString('id-ID'))}
                  className="px-2.5 py-1 text-xs font-medium font-mono-num text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-md transition-colors cursor-pointer"
                >
                  +{formatRupiah(preset)}
                </button>
              ))}
            </div>
          </div>

          {/* Overdraft Warning & Admin Override */}
          {wouldBeNegative && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-300 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-900 leading-relaxed">
                  Nominal penarikan melebihi saldo aktif siswa ({formatRupiah(currentBalance)}).
                  {isAdmin
                    ? ' Sebagai Admin, Anda dapat mengaktifkan Override dengan menyertakan alasan resmi.'
                    : ' Hubungi Admin/Bendahara jika penarikan khusus perlu disetujui.'}
                </p>
              </div>
              {isAdmin && (
                <div className="space-y-2.5 pt-1">
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isOverdraftOverride}
                      onChange={(e) => setIsOverdraftOverride(e.target.checked)}
                      className="rounded border-amber-400 text-[#004aad] focus:ring-[#004aad]"
                    />
                    Izinkan Override Saldo Minus (Khusus Admin)
                  </label>
                  {isOverdraftOverride && (
                    <input
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Tuliskan alasan persetujuan saldo minus..."
                      className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                      required
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Date & Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tanggal Transaksi
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Keterangan
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  type === 'deposit'
                    ? 'Contoh: Tabungan Jumat'
                    : 'Contoh: Pembelian buku LKS'
                }
                maxLength={300}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || (wouldBeNegative && !isAdmin)}
              className={`px-5 py-2 text-sm font-semibold text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer ${
                type === 'deposit'
                  ? 'bg-[#004aad] hover:bg-[#003a8c]'
                  : 'bg-[#FF8C00] hover:bg-[#e67e00]'
              }`}
            >
              {submitting
                ? 'Menyimpan...'
                : type === 'deposit'
                  ? 'Simpan Setoran'
                  : 'Simpan Penarikan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
