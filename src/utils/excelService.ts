import * as XLSX from 'xlsx';
import {
  BankDeposit,
  SavingsTransaction,
  Student,
  StudentStatus,
  UserProfile,
} from '../types';
import { ImportedStudentRow, ImportedTeacherRow } from '../services/dataService';
import { DepositCashSnapshot } from './bankDepositMetrics';

export interface ParsedStudentRowPreview {
  rowNumber: number;
  data: ImportedStudentRow;
  errors: string[];
  isValid: boolean;
}

export interface ParsedTeacherRowPreview {
  rowNumber: number;
  data: ImportedTeacherRow;
  errors: string[];
  isValid: boolean;
}

export function downloadStudentTemplate(): void {
  const rows = [
    {
      NIS: '20260199',
      NISN: '0198810199',
      'Nama Lengkap': 'Ahmad Zaki Mubarrak',
      'L/P': 'L',
      Kelas: '1A',
      'Nama Wali Murid': 'Bpk. Ridwan Abdullah',
      'No HP Wali': '081234567891',
      Status: 'aktif',
      'Saldo Awal': 50000,
    },
    {
      NIS: '20260299',
      NISN: '0188820299',
      'Nama Lengkap': 'Fatimah Nurul Aini',
      'L/P': 'P',
      Kelas: '2A',
      'Nama Wali Murid': 'Ibu Siti Khadijah',
      'No HP Wali': '081298765432',
      Status: 'aktif',
      'Saldo Awal': 100000,
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
    { wch: 6 },
    { wch: 10 },
    { wch: 24 },
    { wch: 16 },
    { wch: 10 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
  XLSX.writeFile(wb, 'Template_Import_Siswa_SiTabung_MSQ.xlsx');
}

export function downloadTeacherTemplate(): void {
  const rows = [
    {
      'Nama Lengkap': 'Ustadzah Fatimah Az-Zahra, S.Pd',
      Email: 'fatimah.4a@mimsainsqu.sch.id',
      'NIP / NBM': 'NBM. 1208.9204.0112',
      'No HP': '081355667788',
      Role: 'wali_kelas',
      'Kelas Binaan': '4A',
      Status: 'Aktif',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 30 },
    { wch: 30 },
    { wch: 22 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Guru');
  XLSX.writeFile(wb, 'Template_Data_Guru_SiTabung_MSQ.xlsx');
}

export async function parseTeacherExcelFile(
  file: File,
  existingUsers: UserProfile[],
): Promise<ParsedTeacherRowPreview[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }
  const sheet = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const existingEmailSet = new Set(existingUsers.map((u) => u.email.trim().toLowerCase()));
  const seenEmailInFile = new Set<string>();

  return rawRows.map((raw, idx) => {
    const getCol = (keys: string[]): string => {
      for (const k of keys) {
        for (const actualKey of Object.keys(raw)) {
          if (actualKey.trim().toLowerCase() === k.toLowerCase()) {
            return String(raw[actualKey] ?? '').trim();
          }
        }
      }
      return '';
    };

    const name = getCol(['Nama Lengkap', 'Nama Guru', 'Nama', 'name']);
    const email = getCol(['Email', 'email']);
    const nip = getCol(['NIP / NBM', 'NIP', 'NBM', 'nip']);
    const phone = getCol(['No HP', 'Telepon', 'phone']);
    const roleRaw = getCol(['Role', 'Hak Akses', 'role']).toLowerCase();
    const assignedClassName = getCol(['Kelas Binaan', 'Kelas', 'Rombel', 'assignedClassName']);
    const statusRaw = getCol(['Status', 'status']).toLowerCase() || 'aktif';

    const errors: string[] = [];
    if (!name || name.length < 2) errors.push('Nama lengkap minimal 2 huruf');
    if (!email || !email.includes('@')) errors.push('Email tidak valid');
    else {
      const emailLower = email.toLowerCase();
      if (existingEmailSet.has(emailLower)) errors.push('Email sudah terdaftar');
      if (seenEmailInFile.has(emailLower)) errors.push('Email duplikat di dalam file');
      seenEmailInFile.add(emailLower);
    }

    const role: 'admin' | 'wali_kelas' =
      roleRaw.includes('admin') || roleRaw.includes('bendahara') ? 'admin' : 'wali_kelas';
    if (role === 'wali_kelas' && !assignedClassName) {
      errors.push('Wali kelas wajib mencantumkan Kelas Binaan');
    }

    const isActive = statusRaw !== 'nonaktif' && statusRaw !== 'tidak aktif' && statusRaw !== 'non-aktif';

    return {
      rowNumber: idx + 2,
      data: {
        name,
        email,
        nip,
        phone,
        role,
        assignedClassName: role === 'wali_kelas' ? assignedClassName : 'Semua Kelas',
        isActive,
      },
      errors,
      isValid: errors.length === 0,
    };
  });
}

export async function parseStudentExcelFile(
  file: File,
  existingStudents: Student[],
): Promise<ParsedStudentRowPreview[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }
  const sheet = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const existingNisSet = new Set(existingStudents.map((s) => s.nis.trim().toLowerCase()));
  const seenNisInFile = new Set<string>();

  return rawRows.map((raw, idx) => {
    const getCol = (keys: string[]): string => {
      for (const k of keys) {
        for (const actualKey of Object.keys(raw)) {
          if (actualKey.trim().toLowerCase() === k.toLowerCase()) {
            return String(raw[actualKey] ?? '').trim();
          }
        }
      }
      return '';
    };

    const nis = getCol(['NIS', 'nis']);
    const nisn = getCol(['NISN', 'nisn']);
    const fullName = getCol(['Nama Lengkap', 'Nama Siswa', 'Nama', 'fullName']);
    const genderRaw = getCol(['L/P', 'JK', 'Jenis Kelamin', 'gender']).toUpperCase();
    const className = getCol(['Kelas', 'Rombel', 'className']);
    const guardianName = getCol(['Nama Wali Murid', 'Wali Murid', 'Orang Tua', 'guardianName']);
    const guardianPhone = getCol(['No HP Wali', 'HP Wali', 'Telepon', 'guardianPhone']);
    const statusRaw = getCol(['Status', 'status']).toLowerCase() || 'aktif';
    const balanceRaw = getCol(['Saldo Awal', 'Saldo', 'initialBalance', 'balance']);
    const parsedBalance = Number(balanceRaw.replace(/[^0-9.-]/g, '')) || 0;

    const errors: string[] = [];
    if (!nis) errors.push('NIS wajib diisi');
    else {
      const nisLower = nis.toLowerCase();
      if (existingNisSet.has(nisLower)) errors.push('NIS sudah terdaftar');
      if (seenNisInFile.has(nisLower)) errors.push('NIS duplikat di dalam file');
      seenNisInFile.add(nisLower);
    }

    if (!fullName || fullName.length < 2) errors.push('Nama lengkap minimal 2 huruf');
    if (genderRaw !== 'L' && genderRaw !== 'P') errors.push('Jenis kelamin harus L atau P');
    if (!className) errors.push('Kelas wajib diisi (misal: 1A)');
    if (!guardianName) errors.push('Nama wali murid wajib diisi');

    const validStatuses: StudentStatus[] = ['aktif', 'lulus', 'pindah', 'nonaktif'];
    const status: StudentStatus = validStatuses.includes(statusRaw as StudentStatus)
      ? (statusRaw as StudentStatus)
      : 'aktif';
    if (!validStatuses.includes(statusRaw as StudentStatus)) {
      errors.push('Status harus aktif/lulus/pindah/nonaktif');
    }
    if (parsedBalance < 0) errors.push('Saldo awal tidak boleh minus');

    return {
      rowNumber: idx + 2,
      data: {
        nis,
        nisn,
        fullName,
        gender: genderRaw === 'P' ? 'P' : 'L',
        className,
        guardianName,
        guardianPhone,
        status,
        initialBalance: parsedBalance,
      },
      errors,
      isValid: errors.length === 0,
    };
  });
}

export function exportStudentsToExcel(students: Student[], filenamePrefix = 'Data_Siswa'): void {
  const rows = students.map((s, i) => ({
    No: i + 1,
    NIS: s.nis,
    NISN: s.nisn || '-',
    'Nama Lengkap': s.fullName,
    'L/P': s.gender,
    Kelas: s.className,
    'Nama Wali Murid': s.guardianName,
    'No HP Wali': s.guardianPhone || '-',
    Status: s.status.toUpperCase(),
    'Total Masuk (Rp)': s.totalDeposit,
    'Total Keluar (Rp)': s.totalWithdraw,
    'Saldo Aktif (Rp)': s.balance,
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Siswa');
  XLSX.writeFile(wb, `${filenamePrefix}_SiTabung_MSQ.xlsx`);
}

export function exportTeachersToExcel(users: UserProfile[]): void {
  const rows = users.map((u, i) => ({
    No: i + 1,
    'Nama Lengkap': u.name,
    Email: u.email,
    'NIP / NBM': u.nip || '-',
    'No HP': u.phone || '-',
    Role: u.role === 'admin' ? 'Admin / Bendahara' : 'Wali Kelas',
    'Kelas Binaan': u.assignedClassName || '-',
    Status: u.isActive ? 'Aktif' : 'Nonaktif',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Guru_WaliKelas');
  XLSX.writeFile(wb, 'Data_Guru_WaliKelas_SiTabung_MSQ.xlsx');
}

export function exportRecapToExcel(
  sheetTitle: string,
  fileName: string,
  rows: Record<string, string | number>[],
): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetTitle.slice(0, 31));
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

export function exportTransactionsToExcel(
  transactions: SavingsTransaction[],
  fileName = 'Rekap_Transaksi_SiTabung_MSQ',
): void {
  const rows = transactions.map((t, i) => ({
    No: i + 1,
    Tanggal: t.date,
    Bulan: t.monthKey,
    NIS: t.studentNis || '-',
    'Nama Siswa': t.studentName,
    Kelas: t.className,
    Jenis: t.type === 'deposit' ? 'Masuk (Setoran)' : 'Keluar (Penarikan)',
    'Nominal (Rp)': t.amount,
    'Saldo Sebelum (Rp)': t.balanceBefore,
    'Saldo Sesudah (Rp)': t.balanceAfter,
    Keterangan: t.note,
    Petugas: t.recordedByName,
    Status: t.status === 'valid' ? 'Valid' : `Dibatalkan (${t.cancelReason || '-'})`,
  }));
  exportRecapToExcel('Mutasi_Tabungan', fileName, rows);
}

export function exportBankDepositsToExcel(
  deposits: BankDeposit[],
  fileName = 'Laporan_Setor_Bank_Per_Siswa_SiTabung_MSQ',
  cashSnapshots?: Record<string, DepositCashSnapshot>,
): void {
  const rows = deposits.map((b, i) => {
    const snap = cashSnapshots?.[b.id];
    return {
      No: i + 1,
      Tanggal: b.date,
      Bulan: b.monthKey,
      NIS: b.studentNis || '-',
      'Nama Siswa': b.studentName || 'Kolektif Kelas',
      Kelas: b.className,
      'Jenis Tujuan': b.destinationType === 'bank' ? 'Bank' : 'Pihak Ketiga',
      'Nama Bank / Pihak Ketiga': b.destinationName,
      'No. Rekening / Akun': b.accountNumber || '-',
      'No. Bukti / Referensi': b.referenceNumber || '-',
      'Ref. Saldo Tabungan Utama (Rp)': b.mainSavingsSnapshot,
      'Uang Dipegang Guru Sebelum Setor (Rp)': snap ? snap.cashBefore : '-',
      'Nominal Setoran (Rp)': b.amount,
      'Uang Dipegang Guru Setelah Setor (Rp)': snap ? snap.cashAfter : '-',
      Keterangan: b.note || '-',
      Petugas: b.recordedByName,
      Status: b.status === 'valid' ? 'Valid' : `Dibatalkan (${b.cancelReason || '-'})`,
    };
  });
  exportRecapToExcel('Setor_Bank_Per_Siswa', fileName, rows);
}

export function exportBankDepositPerStudentRecapToExcel(
  studentRows: {
    nis: string;
    studentName: string;
    className: string;
    mainSavings: number;
    bankTotal: number;
    thirdPartyTotal: number;
    totalDeposited: number;
    remainingCash: number;
  }[],
  fileName = 'Rekap_Setor_Bank_Per_Siswa_SiTabung_MSQ',
): void {
  const rows = studentRows.map((r, i) => ({
    No: i + 1,
    NIS: r.nis || '-',
    'Nama Siswa': r.studentName,
    Kelas: r.className,
    'Tabungan Utama - Tetap/Ref. (Rp)': r.mainSavings,
    'Disetor ke Bank (Rp)': r.bankTotal,
    'Disetor ke Pihak Ke-3 (Rp)': r.thirdPartyTotal,
    'Total Disetor (Rp)': r.totalDeposited,
    'Uang Dipegang Guru - Belum Disetor (Rp)': r.remainingCash,
  }));
  exportRecapToExcel('Rekap_Bank_Per_Siswa', fileName, rows);
}

export function exportBankDepositRecapToExcel(
  classRows: {
    className: string;
    teacherName: string;
    mainSavings: number;
    bankTotal: number;
    thirdPartyTotal: number;
    totalDeposited: number;
    remainingCash: number;
  }[],
  fileName = 'Rekap_Setor_Bank_Per_Kelas_SiTabung_MSQ',
): void {
  const rows = classRows.map((r, i) => ({
    No: i + 1,
    Kelas: r.className,
    'Wali Kelas / Guru': r.teacherName || '-',
    'Tabungan Utama - Ref. (Rp)': r.mainSavings,
    'Disetor ke Bank (Rp)': r.bankTotal,
    'Disetor ke Pihak Ke-3 (Rp)': r.thirdPartyTotal,
    'Total Disetor (Rp)': r.totalDeposited,
    'Sisa Belum Disetor (Rp)': r.remainingCash,
  }));
  exportRecapToExcel('Rekap_Setor_Bank_Kelas', fileName, rows);
}
