import React, { useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { BankDeposit, ClassRoom, Student, UserProfile } from '../types';
import { formatMonthKey, formatRupiah } from '../utils/formatters';
import {
  exportBankDepositPerStudentRecapToExcel,
  exportBankDepositRecapToExcel,
} from '../utils/excelService';
import {
  computeDepositCashSnapshots,
  computeStudentCashPositions,
} from '../utils/bankDepositMetrics';
import { PrintPayload } from './PrintPreviewModal';

interface BankDepositRecapPanelProps {
  currentUser: UserProfile;
  classes: ClassRoom[];
  students: Student[];
  bankDeposits: BankDeposit[];
  classFilter: string;
  monthFilter: string;
  onOpenPrint: (payload: PrintPayload) => void;
}

export const BankDepositRecapPanel: React.FC<BankDepositRecapPanelProps> = ({
  currentUser,
  classes,
  students,
  bankDeposits,
  classFilter,
  monthFilter,
  onOpenPrint,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [studentSearch, setStudentSearch] = useState('');
  const [onlyDeposited, setOnlyDeposited] = useState(false);

  const validDeposits = useMemo(() => {
    return bankDeposits.filter((b) => {
      if (b.status !== 'valid') return false;
      if (classFilter !== 'all' && b.classId !== classFilter) return false;
      if (monthFilter !== 'all' && b.monthKey !== monthFilter) return false;
      return true;
    });
  }, [bankDeposits, classFilter, monthFilter]);

  const scopedStudents = useMemo(() => {
    return classFilter === 'all'
      ? students
      : students.filter((s) => s.classId === classFilter);
  }, [students, classFilter]);

  // Tabungan Utama total (read-only reference from students)
  const mainSavingsTotal = useMemo(() => {
    return scopedStudents.reduce((acc, s) => acc + s.balance, 0);
  }, [scopedStudents]);

  const cashSnapshots = useMemo(() => {
    return computeDepositCashSnapshots(bankDeposits);
  }, [bankDeposits]);

  const allTimePositionsByStudent = useMemo(() => {
    const positions = computeStudentCashPositions(scopedStudents, bankDeposits);
    const map = new Map<string, number>();
    positions.forEach((p) => map.set(p.studentId, p.cashOnHand));
    return map;
  }, [scopedStudents, bankDeposits]);

  const allTimeDepositedTotals = useMemo(() => {
    const validAllTime = bankDeposits.filter((b) => {
      if (b.status !== 'valid') return false;
      if (classFilter !== 'all' && b.classId !== classFilter) return false;
      return true;
    });
    return validAllTime.reduce((acc, b) => acc + b.amount, 0);
  }, [bankDeposits, classFilter]);

  const totals = useMemo(() => {
    const bankTotal = validDeposits
      .filter((b) => b.destinationType === 'bank')
      .reduce((acc, b) => acc + b.amount, 0);
    const thirdPartyTotal = validDeposits
      .filter((b) => b.destinationType === 'pihak_ketiga')
      .reduce((acc, b) => acc + b.amount, 0);
    const totalDeposited = bankTotal + thirdPartyTotal;
    return {
      bankTotal,
      thirdPartyTotal,
      totalDeposited,
      remainingCash: mainSavingsTotal - allTimeDepositedTotals,
    };
  }, [validDeposits, mainSavingsTotal, allTimeDepositedTotals]);

  const studentRecapRowsAll = useMemo(() => {
    return scopedStudents
      .map((s) => {
        const studentValid = validDeposits.filter((b) => b.studentId === s.id);
        const bankTotal = studentValid
          .filter((b) => b.destinationType === 'bank')
          .reduce((acc, b) => acc + b.amount, 0);
        const thirdPartyTotal = studentValid
          .filter((b) => b.destinationType === 'pihak_ketiga')
          .reduce((acc, b) => acc + b.amount, 0);
        const totalDeposited = bankTotal + thirdPartyTotal;
        const cashOnHand = allTimePositionsByStudent.has(s.id)
          ? allTimePositionsByStudent.get(s.id)!
          : s.balance - totalDeposited;
        return {
          studentId: s.id,
          nis: s.nis,
          studentName: s.fullName,
          className: s.className,
          mainSavings: s.balance,
          bankTotal,
          thirdPartyTotal,
          totalDeposited,
          remainingCash: cashOnHand,
        };
      })
      .sort((a, b) => {
        if (b.remainingCash !== a.remainingCash) return b.remainingCash - a.remainingCash;
        return a.studentName.localeCompare(b.studentName, 'id');
      });
  }, [scopedStudents, validDeposits, allTimePositionsByStudent]);

  const filteredStudentRecapRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return studentRecapRowsAll.filter((r) => {
      if (onlyDeposited && r.totalDeposited <= 0) return false;
      if (q) {
        return (
          r.studentName.toLowerCase().includes(q) ||
          r.nis.toLowerCase().includes(q) ||
          r.className.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [studentRecapRowsAll, studentSearch, onlyDeposited]);

  const filteredStudentTotals = useMemo(() => {
    return filteredStudentRecapRows.reduce(
      (acc, r) => ({
        mainSavings: acc.mainSavings + r.mainSavings,
        bankTotal: acc.bankTotal + r.bankTotal,
        thirdPartyTotal: acc.thirdPartyTotal + r.thirdPartyTotal,
        totalDeposited: acc.totalDeposited + r.totalDeposited,
        remainingCash: acc.remainingCash + r.remainingCash,
      }),
      {
        mainSavings: 0,
        bankTotal: 0,
        thirdPartyTotal: 0,
        totalDeposited: 0,
        remainingCash: 0,
      },
    );
  }, [filteredStudentRecapRows]);

  const legacyUnassignedTotal = useMemo(() => {
    return validDeposits
      .filter((b) => !b.studentId)
      .reduce((acc, b) => acc + b.amount, 0);
  }, [validDeposits]);

  const classRecapRows = useMemo(() => {
    const scopedClasses =
      classFilter === 'all'
        ? classes
        : classes.filter((c) => c.id === classFilter);

    const rows = scopedClasses.map((c) => {
      const mainSavings = students
        .filter((s) => s.classId === c.id)
        .reduce((acc, s) => acc + s.balance, 0);
      const classValid = validDeposits.filter((b) => b.classId === c.id);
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

    const globalValid = validDeposits.filter((b) => b.classId === 'all');
    if (globalValid.length > 0 && isAdmin && classFilter === 'all') {
      const bankTotal = globalValid
        .filter((b) => b.destinationType === 'bank')
        .reduce((acc, b) => acc + b.amount, 0);
      const thirdPartyTotal = globalValid
        .filter((b) => b.destinationType === 'pihak_ketiga')
        .reduce((acc, b) => acc + b.amount, 0);
      rows.push({
        className: 'Semua Kelas (Kolektif Lama)',
        teacherName: currentUser.name,
        mainSavings: mainSavingsTotal,
        bankTotal,
        thirdPartyTotal,
        totalDeposited: bankTotal + thirdPartyTotal,
        remainingCash: 0,
      });
    }
    return rows;
  }, [classes, students, bankDeposits, validDeposits, classFilter, isAdmin, currentUser.name, mainSavingsTotal]);

  const destinationRows = useMemo(() => {
    const map = new Map<
      string,
      { name: string; type: 'bank' | 'pihak_ketiga'; count: number; total: number }
    >();
    validDeposits.forEach((b) => {
      const key = `${b.destinationType}::${b.destinationName.trim().toLowerCase()}`;
      const existing = map.get(key) || {
        name: b.destinationName.trim(),
        type: b.destinationType,
        count: 0,
        total: 0,
      };
      existing.count += 1;
      existing.total += b.amount;
      map.set(key, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [validDeposits]);

  const monthRows = useMemo(() => {
    const map = new Map<
      string,
      { monthKey: string; count: number; bankTotal: number; thirdPartyTotal: number }
    >();
    validDeposits.forEach((b) => {
      const existing = map.get(b.monthKey) || {
        monthKey: b.monthKey,
        count: 0,
        bankTotal: 0,
        thirdPartyTotal: 0,
      };
      existing.count += 1;
      if (b.destinationType === 'bank') existing.bankTotal += b.amount;
      else existing.thirdPartyTotal += b.amount;
      map.set(b.monthKey, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [validDeposits]);

  const handlePrint = () => {
    const scopeLabel =
      classFilter === 'all'
        ? isAdmin
          ? 'Seluruh Kelas'
          : `Kelas ${currentUser.assignedClassName || '-'}`
        : `Kelas ${classes.find((c) => c.id === classFilter)?.name || classFilter}`;
    onOpenPrint({
      kind: 'bank_deposits',
      title: 'REKAPITULASI SETOR BANK / PIHAK KETIGA PER SISWA',
      subtitle: `Cakupan: ${scopeLabel} · Periode: ${
        monthFilter === 'all' ? 'Semua Bulan' : formatMonthKey(monthFilter)
      } · Terpisah dari Saldo Tabungan Utama Siswa`,
      bankDepositStudentRows: filteredStudentRecapRows,
      bankDepositSummaryRows: classRecapRows,
      bankDepositRows: validDeposits,
      bankDepositCashSnapshots: cashSnapshots,
    });
  };

  return (
    <div className="space-y-6">
      {/* Summary Header & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Rekap Setor Bank & Pihak Ketiga per Siswa (Terpisah dari Tabungan Utama)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Membandingkan saldo Tabungan Utama masing-masing siswa (referensi tidak berubah) dengan realisasi setor ke bank atau pihak ketiga.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportBankDepositPerStudentRecapToExcel(filteredStudentRecapRows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Excel (Per Siswa)
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Kop Madrasah
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Tabungan Utama (Ref.)</p>
          <p className="text-xl font-bold font-mono-num text-[#004aad] mt-1">
            {formatRupiah(mainSavingsTotal)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Disetor ke Bank</p>
          <p className="text-xl font-bold font-mono-num text-emerald-700 mt-1">
            {formatRupiah(totals.bankTotal)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total ke Pihak Ketiga</p>
          <p className="text-xl font-bold font-mono-num text-[#FF8C00] mt-1">
            {formatRupiah(totals.thirdPartyTotal)}
          </p>
        </div>
        <div className="bg-white border border-[#004aad]/25 rounded-xl p-4 bg-gradient-to-br from-white to-[#E1F5FE]/40">
          <p className="text-xs text-slate-600 font-medium">Uang Dipegang Guru (Belum Disetor)</p>
          <p
            className={`text-xl font-bold font-mono-num mt-1 ${
              totals.remainingCash < 0
                ? 'text-red-600'
                : totals.remainingCash === 0
                  ? 'text-emerald-700'
                  : 'text-[#FF8C00]'
            }`}
          >
            {formatRupiah(totals.remainingCash)}
          </p>
        </div>
      </div>

      {/* Table A: Per Student (Primary Recap) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              A. Rekapitulasi per Siswa (Uang Dipegang Guru)
            </h4>
            {monthFilter !== 'all' && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                Kolom Setor Bank / Pihak Ke-3 menampilkan periode {formatMonthKey(monthFilter)}, sedangkan{' '}
                <strong>Uang Dipegang Guru</strong> dihitung dari seluruh riwayat setoran agar tetap akurat.
              </p>
            )}
            {legacyUnassignedTotal > 0 && (
              <p className="text-[11px] text-amber-700 mt-0.5">
                Catatan: Terdapat setoran kolektif lama (sebelum pemisahan per siswa) sebesar{' '}
                <strong className="font-mono-num">{formatRupiah(legacyUnassignedTotal)}</strong> yang
                tercatat pada rekap kelas di bawah.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyDeposited}
                onChange={(e) => setOnlyDeposited(e.target.checked)}
                className="rounded border-slate-300 text-[#004aad] focus:ring-[#004aad]"
              />
              Hanya yang sudah setor
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Cari siswa / NIS..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad] w-48"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">NIS</th>
                <th className="py-3 px-4">Nama Siswa</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4 text-right">Tabungan Utama (Tetap)</th>
                <th className="py-3 px-4 text-right">Setor Bank</th>
                <th className="py-3 px-4 text-right">Pihak Ketiga</th>
                <th className="py-3 px-4 text-right">Total Disetor</th>
                <th className="py-3 px-4 text-right">Uang Dipegang Guru</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudentRecapRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-xs text-slate-500">
                    Tidak ada data siswa yang cocok dengan filter ini.
                  </td>
                </tr>
              ) : (
                filteredStudentRecapRows.map((row) => (
                  <tr key={row.studentId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-num text-slate-600">{row.nis || '-'}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {row.studentName}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{row.className}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#004aad] font-medium">
                      {formatRupiah(row.mainSavings)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                      {formatRupiah(row.bankTotal)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00]">
                      {formatRupiah(row.thirdPartyTotal)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900">
                      {formatRupiah(row.totalDeposited)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-medium ${
                        row.remainingCash < 0 ? 'text-red-600' : 'text-slate-700'
                      }`}
                    >
                      {formatRupiah(row.remainingCash)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredStudentRecapRows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-200 font-bold text-xs sm:text-sm">
                  <td colSpan={3} className="py-3 px-4 text-right text-slate-700">
                    TOTAL ({filteredStudentRecapRows.length} SISWA)
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-[#004aad]">
                    {formatRupiah(filteredStudentTotals.mainSavings)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                    {formatRupiah(filteredStudentTotals.bankTotal)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00]">
                    {formatRupiah(filteredStudentTotals.thirdPartyTotal)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-900">
                    {formatRupiah(filteredStudentTotals.totalDeposited)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-900">
                    {formatRupiah(filteredStudentTotals.remainingCash)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Table B: Per Class / Teacher */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <h4 className="text-sm font-bold text-slate-900">
            B. Rekapitulasi per Kelas & Wali Kelas
          </h4>
          <button
            type="button"
            onClick={() => exportBankDepositRecapToExcel(classRecapRows)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel (Per Kelas)
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Wali Kelas / Guru</th>
                <th className="py-3 px-4 text-right">Tabungan Utama (Tetap)</th>
                <th className="py-3 px-4 text-right">Setor Bank</th>
                <th className="py-3 px-4 text-right">Pihak Ketiga</th>
                <th className="py-3 px-4 text-right">Total Disetor</th>
                <th className="py-3 px-4 text-right">Uang Dipegang Guru</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classRecapRows.map((row) => (
                <tr key={row.className} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {row.className}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{row.teacherName}</td>
                  <td className="py-3 px-4 text-right font-mono-num text-[#004aad] font-medium">
                    {formatRupiah(row.mainSavings)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                    {formatRupiah(row.bankTotal)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00]">
                    {formatRupiah(row.thirdPartyTotal)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900">
                    {formatRupiah(row.totalDeposited)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono-num font-medium ${
                      row.remainingCash < 0 ? 'text-red-600' : 'text-slate-700'
                    }`}
                  >
                    {formatRupiah(row.remainingCash)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-200 font-bold text-xs sm:text-sm">
                <td colSpan={2} className="py-3 px-4 text-right text-slate-700">
                  TOTAL
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-[#004aad]">
                  {formatRupiah(mainSavingsTotal)}
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                  {formatRupiah(totals.bankTotal)}
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-[#FF8C00]">
                  {formatRupiah(totals.thirdPartyTotal)}
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-slate-900">
                  {formatRupiah(totals.totalDeposited)}
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-slate-900">
                  {formatRupiah(totals.remainingCash)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Side-by-side: Destination & Monthly Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h4 className="text-sm font-bold text-slate-900">
              C. Rekap per Tujuan (Bank / Pihak Ketiga)
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Tujuan</th>
                  <th className="py-2.5 px-4">Jenis</th>
                  <th className="py-2.5 px-4 text-right">Frekuensi</th>
                  <th className="py-2.5 px-4 text-right">Total Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {destinationRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                      Belum ada data setoran valid pada filter ini.
                    </td>
                  </tr>
                ) : (
                  destinationRows.map((d) => (
                    <tr key={`${d.type}-${d.name}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{d.name}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`font-medium ${
                            d.type === 'bank' ? 'text-emerald-700' : 'text-[#FF8C00]'
                          }`}
                        >
                          {d.type === 'bank' ? 'Bank' : 'Pihak Ketiga'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{d.count}x</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900">
                        {formatRupiah(d.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
            <h4 className="text-sm font-bold text-slate-900">
              D. Rekap Penyetoran per Bulan
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Bulan</th>
                  <th className="py-2.5 px-4 text-right">Freq.</th>
                  <th className="py-2.5 px-4 text-right">Bank</th>
                  <th className="py-2.5 px-4 text-right">Pihak Ke-3</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-slate-500">
                      Belum ada data setoran bulanan.
                    </td>
                  </tr>
                ) : (
                  monthRows.map((m) => (
                    <tr key={m.monthKey} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {formatMonthKey(m.monthKey)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{m.count}x</td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-emerald-700">
                        {formatRupiah(m.bankTotal)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-[#FF8C00]">
                        {formatRupiah(m.thirdPartyTotal)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900">
                        {formatRupiah(m.bankTotal + m.thirdPartyTotal)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
