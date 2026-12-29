import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  BankDeposit,
  MadrasahSettings,
  PrintReportKind,
  SavingsTransaction,
  Student,
  UserProfile,
} from '../types';
import {
  formatDateId,
  formatFullDateId,
  formatMonthKey,
  formatRupiah,
} from '../utils/formatters';
import { BrandLogo } from './BrandLogo';
import { DepositCashSnapshot } from '../utils/bankDepositMetrics';

export interface PrintPayload {
  kind: PrintReportKind;
  title: string;
  subtitle: string;
  student?: Student;
  classRows?: {
    className: string;
    homeroomTeacherName: string;
    studentCount: number;
    totalDeposit: number;
    totalWithdraw: number;
    totalBalance: number;
  }[];
  monthRows?: {
    monthKey: string;
    txCount: number;
    totalDeposit: number;
    totalWithdraw: number;
    netChange: number;
  }[];
  studentSummaryRows?: Student[];
  ledgerRows?: (SavingsTransaction & { runningBalance: number })[];
  bankDepositStudentRows?: {
    nis: string;
    studentName: string;
    className: string;
    mainSavings: number;
    bankTotal: number;
    thirdPartyTotal: number;
    totalDeposited: number;
    remainingCash: number;
  }[];
  bankDepositSummaryRows?: {
    className: string;
    teacherName: string;
    mainSavings: number;
    bankTotal: number;
    thirdPartyTotal: number;
    totalDeposited: number;
    remainingCash: number;
  }[];
  bankDepositRows?: BankDeposit[];
  bankDepositCashSnapshots?: Record<string, DepositCashSnapshot>;
}

interface PrintPreviewModalProps {
  payload: PrintPayload | null;
  settings: MadrasahSettings;
  currentUser: UserProfile;
  onClose: () => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  payload,
  settings,
  currentUser,
  onClose,
}) => {
  if (!payload) return null;

  const rightSignerTitle =
    currentUser.role === 'wali_kelas'
      ? `Wali Kelas ${currentUser.assignedClassName || ''}`
      : 'Bendahara Tabungan';
  const rightSignerName =
    currentUser.role === 'wali_kelas'
      ? currentUser.name
      : settings.treasurerName;
  const rightSignerNip =
    currentUser.role === 'wali_kelas'
      ? currentUser.nip || '-'
      : settings.treasurerNip || '-';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 sm:p-8 flex justify-center items-start print:static print:bg-white print:p-0 print:block">
      <div className="bg-white w-full max-w-4xl rounded-xl shadow-2xl overflow-hidden print:shadow-none print:rounded-none print:max-w-full">
        {/* Screen-only Action Bar */}
        <div className="px-6 py-3.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between no-print">
          <div className="text-xs text-slate-600 font-medium">
            Pratinjau Cetak Kop Madrasah — {payload.title}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak / Simpan PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
              Tutup
            </button>
          </div>
        </div>

        {/* Printable Sheet */}
        <div className="p-8 sm:p-10 print-sheet text-slate-900">
          {/* Official Kop Madrasah */}
          <div className="flex items-center gap-5 pb-4 border-b-[3px] border-double border-slate-900">
            <BrandLogo
              logoUrl={settings.logoUrl}
              schoolName={settings.schoolName}
              className="w-20 h-20 border-none p-0"
            />
            <div className="flex-1 text-center">
              {(settings.supervisingBody ?? 'Majelis Pendidikan Dasar dan Menengah Muhammadiyah').trim() && (
                <p className="text-xs font-semibold tracking-wide uppercase text-slate-700">
                  {settings.supervisingBody ?? 'Majelis Pendidikan Dasar dan Menengah Muhammadiyah'}
                </p>
              )}
              <h1 className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-slate-900 mt-0.5">
                {settings.schoolName}
              </h1>
              <p className="text-xs text-slate-700 mt-1">
                NSM: {settings.nsm || '-'} · NPSN: {settings.npsn || '-'} · Tahun Ajaran {settings.academicYear}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {settings.address}
              </p>
            </div>
            <div className="w-20 hidden sm:block" aria-hidden="true" />
          </div>

          {/* Report Heading */}
          <div className="mt-6 mb-5 text-center">
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">
              {payload.title}
            </h2>
            <p className="text-xs text-slate-600 mt-1">{payload.subtitle}</p>
          </div>

          {/* Student Passbook Header */}
          {payload.kind === 'student_ledger' && payload.student && (
            <div className="mb-5 p-4 border border-slate-300 rounded-lg grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50/50">
              <div>
                <span className="text-slate-500">Nama Siswa</span>
                <p className="font-bold text-slate-900 mt-0.5">
                  {payload.student.fullName}
                </p>
              </div>
              <div>
                <span className="text-slate-500">NIS / NISN</span>
                <p className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {payload.student.nis} / {payload.student.nisn || '-'}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Kelas & Wali Murid</span>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {payload.student.className} · {payload.student.guardianName}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Saldo Terakhir</span>
                <p className="font-mono-num font-bold text-[#004aad] mt-0.5">
                  {formatRupiah(payload.student.balance)}
                </p>
              </div>
            </div>
          )}

          {/* Print Tables */}
          {payload.kind === 'overall' && payload.studentSummaryRows && (
            <table className="w-full text-xs border border-slate-400">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400">
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">No</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">NIS</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">Nama Siswa</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">Kelas</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Total Masuk</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Total Keluar</th>
                  <th className="py-2 px-2.5 text-right">Saldo Aktif</th>
                </tr>
              </thead>
              <tbody>
                {payload.studentSummaryRows.map((s, idx) => (
                  <tr key={s.id} className="border-b border-slate-300">
                    <td className="py-1.5 px-2.5 border-r border-slate-300 font-mono-num">{idx + 1}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 font-mono-num">{s.nis}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 font-medium">{s.fullName}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300">{s.className}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">
                      {formatRupiah(s.totalDeposit)}
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">
                      {formatRupiah(s.totalWithdraw)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">
                      {formatRupiah(s.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t border-slate-400">
                  <td colSpan={4} className="py-2 px-2.5 border-r border-slate-300 text-right">
                    TOTAL KESELURUHAN
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {formatRupiah(payload.studentSummaryRows.reduce((a, s) => a + s.totalDeposit, 0))}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {formatRupiah(payload.studentSummaryRows.reduce((a, s) => a + s.totalWithdraw, 0))}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono-num">
                    {formatRupiah(payload.studentSummaryRows.reduce((a, s) => a + s.balance, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {payload.kind === 'per_class' && payload.classRows && (
            <table className="w-full text-xs border border-slate-400">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400">
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">No</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">Kelas</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">Wali Kelas</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Siswa</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Total Masuk</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Total Keluar</th>
                  <th className="py-2 px-2.5 text-right">Saldo Aktif</th>
                </tr>
              </thead>
              <tbody>
                {payload.classRows.map((c, idx) => (
                  <tr key={c.className} className="border-b border-slate-300">
                    <td className="py-1.5 px-2.5 border-r border-slate-300 font-mono-num">{idx + 1}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 font-semibold">{c.className}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300">{c.homeroomTeacherName || '-'}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">{c.studentCount}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">{formatRupiah(c.totalDeposit)}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">{formatRupiah(c.totalWithdraw)}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">{formatRupiah(c.totalBalance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t border-slate-400">
                  <td colSpan={3} className="py-2 px-2.5 border-r border-slate-300 text-right">
                    TOTAL
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {payload.classRows.reduce((a, r) => a + r.studentCount, 0)}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {formatRupiah(payload.classRows.reduce((a, r) => a + r.totalDeposit, 0))}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {formatRupiah(payload.classRows.reduce((a, r) => a + r.totalWithdraw, 0))}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono-num">
                    {formatRupiah(payload.classRows.reduce((a, r) => a + r.totalBalance, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {payload.kind === 'per_month' && payload.monthRows && (
            <table className="w-full text-xs border border-slate-400">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400">
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">No</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-left">Bulan</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Transaksi</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Total Masuk</th>
                  <th className="py-2 px-2.5 border-r border-slate-300 text-right">Total Keluar</th>
                  <th className="py-2 px-2.5 text-right">Selisih Bersih</th>
                </tr>
              </thead>
              <tbody>
                {payload.monthRows.map((m, idx) => (
                  <tr key={m.monthKey} className="border-b border-slate-300">
                    <td className="py-1.5 px-2.5 border-r border-slate-300 font-mono-num">{idx + 1}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 font-medium">{formatMonthKey(m.monthKey)}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">{m.txCount}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">{formatRupiah(m.totalDeposit)}</td>
                    <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono-num">{formatRupiah(m.totalWithdraw)}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">{formatRupiah(m.netChange)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t border-slate-400">
                  <td colSpan={2} className="py-2 px-2.5 border-r border-slate-300 text-right">TOTAL</td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {payload.monthRows.reduce((a, r) => a + r.txCount, 0)}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {formatRupiah(payload.monthRows.reduce((a, r) => a + r.totalDeposit, 0))}
                  </td>
                  <td className="py-2 px-2.5 border-r border-slate-300 text-right font-mono-num">
                    {formatRupiah(payload.monthRows.reduce((a, r) => a + r.totalWithdraw, 0))}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono-num">
                    {formatRupiah(payload.monthRows.reduce((a, r) => a + r.netChange, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {payload.kind === 'student_ledger' && payload.ledgerRows && (
            <table className="w-full text-xs border border-slate-400">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400">
                  <th className="py-2 px-2 border-r border-slate-300 text-left">No</th>
                  <th className="py-2 px-2 border-r border-slate-300 text-left">Tanggal</th>
                  <th className="py-2 px-2 border-r border-slate-300 text-right">Debit (Masuk)</th>
                  <th className="py-2 px-2 border-r border-slate-300 text-right">Kredit (Keluar)</th>
                  <th className="py-2 px-2 border-r border-slate-300 text-right">Saldo</th>
                  <th className="py-2 px-2 border-r border-slate-300 text-left">Keterangan</th>
                  <th className="py-2 px-2 text-left">Petugas</th>
                </tr>
              </thead>
              <tbody>
                {payload.ledgerRows.map((row, idx) => (
                  <tr key={row.id} className="border-b border-slate-300">
                    <td className="py-1.5 px-2 border-r border-slate-300 font-mono-num">{idx + 1}</td>
                    <td className="py-1.5 px-2 border-r border-slate-300 font-mono-num whitespace-nowrap">
                      {formatDateId(row.date)}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">
                      {row.type === 'deposit' ? formatRupiah(row.amount) : '-'}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">
                      {row.type === 'withdraw' ? formatRupiah(row.amount) : '-'}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num font-bold">
                      {formatRupiah(row.runningBalance)}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300">{row.note}</td>
                    <td className="py-1.5 px-2">{row.recordedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {payload.kind === 'bank_deposits' && (() => {
            const hasStudentRecap = Boolean(
              payload.bankDepositStudentRows && payload.bankDepositStudentRows.length > 0,
            );
            const hasClassRecap = Boolean(
              payload.bankDepositSummaryRows && payload.bankDepositSummaryRows.length > 0,
            );
            const classLetter = hasStudentRecap ? 'B' : 'A';
            const detailLetter =
              hasStudentRecap && hasClassRecap
                ? 'C'
                : hasStudentRecap || hasClassRecap
                  ? 'B'
                  : 'A';

            return (
              <div className="space-y-6">
                {payload.bankDepositStudentRows && payload.bankDepositStudentRows.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 mb-2">
                      A. Rekapitulasi per Siswa (Pembanding Tabungan Utama)
                    </h3>
                    <table className="w-full text-xs border border-slate-400">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-400">
                          <th className="py-2 px-2 border-r border-slate-300 text-left">No</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">NIS</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Nama Siswa</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Kelas</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Tabungan Utama (Ref.)</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Setor Bank</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Pihak Ke-3</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Total Disetor</th>
                          <th className="py-2 px-2 text-right">Uang Dipegang Guru</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payload.bankDepositStudentRows.map((row, idx) => (
                          <tr key={`${row.nis}-${row.studentName}-${idx}`} className="border-b border-slate-300">
                            <td className="py-1.5 px-2 border-r border-slate-300 font-mono-num">{idx + 1}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 font-mono-num">{row.nis || '-'}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 font-medium">{row.studentName}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300">{row.className}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">{formatRupiah(row.mainSavings)}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">{formatRupiah(row.bankTotal)}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">{formatRupiah(row.thirdPartyTotal)}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num font-semibold">{formatRupiah(row.totalDeposited)}</td>
                            <td className="py-1.5 px-2 text-right font-mono-num">{formatRupiah(row.remainingCash)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 font-bold border-t border-slate-400">
                          <td colSpan={4} className="py-2 px-2 border-r border-slate-300 text-right">TOTAL</td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositStudentRows.reduce((a, r) => a + r.mainSavings, 0))}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositStudentRows.reduce((a, r) => a + r.bankTotal, 0))}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositStudentRows.reduce((a, r) => a + r.thirdPartyTotal, 0))}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositStudentRows.reduce((a, r) => a + r.totalDeposited, 0))}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositStudentRows.reduce((a, r) => a + r.remainingCash, 0))}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {payload.bankDepositSummaryRows && payload.bankDepositSummaryRows.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 mb-2">
                      {classLetter}. Rekapitulasi per Kelas / Guru (Pembanding Tabungan Utama)
                    </h3>
                    <table className="w-full text-xs border border-slate-400">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-400">
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Kelas</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Wali Kelas / Guru</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Tabungan Utama (Ref.)</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Setor Bank</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Pihak Ketiga</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Total Disetor</th>
                          <th className="py-2 px-2 text-right">Uang Dipegang Guru</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payload.bankDepositSummaryRows.map((row) => (
                          <tr key={row.className} className="border-b border-slate-300">
                            <td className="py-1.5 px-2 border-r border-slate-300 font-medium">{row.className}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300">{row.teacherName}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">{formatRupiah(row.mainSavings)}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">{formatRupiah(row.bankTotal)}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">{formatRupiah(row.thirdPartyTotal)}</td>
                            <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num font-semibold">{formatRupiah(row.totalDeposited)}</td>
                            <td className="py-1.5 px-2 text-right font-mono-num">{formatRupiah(row.remainingCash)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 font-bold border-t border-slate-400">
                          <td colSpan={2} className="py-2 px-2 border-r border-slate-300 text-right">TOTAL</td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositSummaryRows.reduce((a, r) => a + r.mainSavings, 0))}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositSummaryRows.reduce((a, r) => a + r.bankTotal, 0))}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositSummaryRows.reduce((a, r) => a + r.thirdPartyTotal, 0))}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositSummaryRows.reduce((a, r) => a + r.totalDeposited, 0))}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-num">
                            {formatRupiah(payload.bankDepositSummaryRows.reduce((a, r) => a + r.remainingCash, 0))}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {payload.bankDepositRows && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 mb-2">
                      {detailLetter}. Rincian Penyetoran Valid per Siswa ke Bank / Pihak Ketiga
                    </h3>
                    <table className="w-full text-xs border border-slate-400">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-400">
                          <th className="py-2 px-2 border-r border-slate-300 text-left">No</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Tanggal</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Siswa (NIS)</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Kelas</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-left">Jenis & Tujuan</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Kas Sebelum</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Nominal Setor</th>
                          <th className="py-2 px-2 border-r border-slate-300 text-right">Kas Setelah</th>
                          <th className="py-2 px-2 text-left">Petugas & Ket.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payload.bankDepositRows.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-4 px-2 text-center text-slate-500">
                              Tidak ada catatan penyetoran valid pada periode ini.
                            </td>
                          </tr>
                        ) : (
                          payload.bankDepositRows.map((row, idx) => {
                            const snap = payload.bankDepositCashSnapshots?.[row.id];
                            return (
                              <tr key={row.id} className="border-b border-slate-300">
                                <td className="py-1.5 px-2 border-r border-slate-300 font-mono-num">{idx + 1}</td>
                                <td className="py-1.5 px-2 border-r border-slate-300 font-mono-num whitespace-nowrap">{formatDateId(row.date)}</td>
                                <td className="py-1.5 px-2 border-r border-slate-300">
                                  <span className="font-medium">{row.studentName || 'Kolektif Kelas'}</span>
                                  {row.studentNis ? <span className="text-slate-500 font-mono-num"> ({row.studentNis})</span> : null}
                                </td>
                                <td className="py-1.5 px-2 border-r border-slate-300">{row.className}</td>
                                <td className="py-1.5 px-2 border-r border-slate-300">
                                  <span className="font-medium">{row.destinationName}</span> ({row.destinationType === 'bank' ? 'Bank' : 'Pihak Ke-3'})
                                  {(row.accountNumber || row.referenceNumber) ? (
                                    <div className="text-[10px] text-slate-500 font-mono-num">
                                      {[row.accountNumber, row.referenceNumber].filter(Boolean).join(' / ')}
                                    </div>
                                  ) : null}
                                </td>
                                <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num">
                                  {snap ? formatRupiah(snap.cashBefore) : '-'}
                                </td>
                                <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num font-bold">{formatRupiah(row.amount)}</td>
                                <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono-num font-semibold">
                                  {snap ? formatRupiah(snap.cashAfter) : '-'}
                                </td>
                                <td className="py-1.5 px-2">{row.recordedByName}{row.note ? ` — ${row.note}` : ''}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {payload.bankDepositRows.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-100 font-bold border-t border-slate-400">
                            <td colSpan={6} className="py-2 px-2 border-r border-slate-300 text-right">TOTAL PENYETORAN</td>
                            <td className="py-2 px-2 border-r border-slate-300 text-right font-mono-num">
                              {formatRupiah(payload.bankDepositRows.reduce((a, r) => a + r.amount, 0))}
                            </td>
                            <td colSpan={2} className="py-2 px-2" />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}

                <p className="text-[11px] italic text-slate-600">
                  Catatan: Laporan penyetoran bank/pihak ketiga per siswa bersifat pencatatan terpisah untuk pemantauan fisik kas dan tidak mengubah saldo Tabungan Utama masing-masing siswa.
                </p>
              </div>
            );
          })()}

          {/* Formal Signature Block */}
          <div className="mt-10 grid grid-cols-2 gap-8 text-xs">
            <div className="text-center">
              <p>Mengetahui,</p>
              <p className="font-semibold mt-0.5">Kepala Madrasah</p>
              <div className="h-16" />
              <p className="font-bold underline">{settings.principalName}</p>
              <p className="text-slate-600">{settings.principalNip || 'NIP/NBM. -'}</p>
            </div>

            <div className="text-center">
              <p>Dicetak pada {formatFullDateId(new Date())}</p>
              <p className="font-semibold mt-0.5">{rightSignerTitle}</p>
              <div className="h-16" />
              <p className="font-bold underline">{rightSignerName}</p>
              <p className="text-slate-600">{rightSignerNip}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
