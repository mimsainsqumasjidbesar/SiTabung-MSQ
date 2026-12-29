import {
  BankDeposit,
  ClassRoom,
  MadrasahSettings,
  SavingsTransaction,
  Student,
  UserProfile,
} from '../types';
import { DEFAULT_MADRASAH_LOGO } from '../utils/formatters';

export const DEFAULT_SETTINGS: MadrasahSettings = {
  supervisingBody: 'Majelis Pendidikan Dasar dan Menengah Muhammadiyah',
  schoolName: "MI Muhammadiyah Sains Qur'an",
  nsm: '111233000128',
  npsn: '69984215',
  address: 'Jl. Masjid Besar No. 14, Kompleks Perguruan Muhammadiyah',
  academicYear: '2026/2027',
  principalName: 'Ust. H. Ahmad Fauzan, M.Pd.I',
  principalNip: 'NBM. 1045.8821.0312',
  treasurerName: 'Siti Aminah, S.Pd',
  treasurerNip: 'NBM. 1192.9403.0518',
  logoUrl: DEFAULT_MADRASAH_LOGO,
};

export const SEED_CLASSES: ClassRoom[] = [
  {
    id: 'kelas_1a',
    name: '1A',
    grade: 'Kelas 1',
    homeroomTeacherId: 'demo_wali_1a',
    homeroomTeacherName: 'Ustadzah Nurul Hidayah, S.Pd',
    academicYear: '2026/2027',
  },
  {
    id: 'kelas_1b',
    name: '1B',
    grade: 'Kelas 1',
    homeroomTeacherId: 'demo_wali_1b',
    homeroomTeacherName: 'Ustadz Muhammad Yusuf, S.Pd.I',
    academicYear: '2026/2027',
  },
  {
    id: 'kelas_2a',
    name: '2A',
    grade: 'Kelas 2',
    homeroomTeacherId: 'demo_wali_2a',
    homeroomTeacherName: 'Ustadzah Rahmawati, S.Pd',
    academicYear: '2026/2027',
  },
  {
    id: 'kelas_3a',
    name: '3A',
    grade: 'Kelas 3',
    homeroomTeacherId: '',
    homeroomTeacherName: 'Ustadz Ridwan Hakim, S.Pd',
    academicYear: '2026/2027',
  },
  {
    id: 'kelas_4a',
    name: '4A',
    grade: 'Kelas 4',
    homeroomTeacherId: '',
    homeroomTeacherName: 'Ustadzah Fatimah Az-Zahra, S.Pd',
    academicYear: '2026/2027',
  },
  {
    id: 'kelas_5a',
    name: '5A',
    grade: 'Kelas 5',
    homeroomTeacherId: '',
    homeroomTeacherName: 'Ustadz Hasan Basri, S.Pd.I',
    academicYear: '2026/2027',
  },
  {
    id: 'kelas_6a',
    name: '6A',
    grade: 'Kelas 6',
    homeroomTeacherId: '',
    homeroomTeacherName: 'Ustadzah Khadijah, M.Pd',
    academicYear: '2026/2027',
  },
];

export const ROLE_DUTIES: Record<
  'admin' | 'wali_kelas',
  { title: string; summary: string; duties: string[] }
> = {
  admin: {
    title: 'Admin / Bendahara Madrasah',
    summary: 'Pengelola keuangan tabungan seluruh madrasah dan administrator sistem.',
    duties: [
      'Mengelola data master rombel kelas, akun guru/wali kelas, dan persetujuan pendaftar baru.',
      'Mengelola data siswa seluruh kelas beserta import/export massal Excel (.xlsx).',
      'Mencatat setoran/penarikan seluruh kelas, melakukan koreksi/pembatalan transaksi, dan override saldo khusus.',
      'Mengatur Profil & Kop Madrasah, mencetak seluruh rekap resmi, serta sinkronisasi ke Google Sheets/Drive.',
    ],
  },
  wali_kelas: {
    title: 'Wali Kelas',
    summary: 'Penanggung jawab pencatatan tabungan dan buku mutasi siswa pada kelas binaan.',
    duties: [
      'Mengelola data siswa khusus pada rombel/kelas binaan yang diampu.',
      'Mencatat transaksi setoran (masuk) dan penarikan (keluar) harian dengan proteksi anti saldo minus.',
      'Memantau 5 jenis rekapitulasi tabungan serta mengekspor laporan kelas ke format Excel.',
      'Mencetak Kartu Mutasi / Buku Tabungan siswa dan rekap kelas ber-Kop Madrasah.',
    ],
  },
};

export const SEED_USERS: UserProfile[] = [
  {
    uid: 'demo_admin_msq',
    name: 'Siti Aminah, S.Pd',
    email: 'bendahara@mimsainsqu.sch.id',
    nip: 'NBM. 1192.9403.0518',
    phone: '0812-3456-7890',
    role: 'admin',
    requestedRole: 'admin',
    taskDescription: 'Bendahara Utama Madrasah · Verifikator Mutasi, Kop Cetak & Backup Sheets',
    assignedClassId: '',
    assignedClassName: 'Semua Kelas',
    isActive: true,
  },
  {
    uid: 'demo_wali_1a',
    name: 'Ustadzah Nurul Hidayah, S.Pd',
    email: 'nurul.1a@mimsainsqu.sch.id',
    nip: 'NBM. 1210.9501.0722',
    phone: '0813-2244-5566',
    role: 'wali_kelas',
    requestedRole: 'wali_kelas',
    taskDescription: 'Wali Kelas 1A · Pencatat Setoran Harian & Pembina Tabungan Kelas 1A',
    assignedClassId: 'kelas_1a',
    assignedClassName: '1A',
    isActive: true,
  },
  {
    uid: 'demo_wali_1b',
    name: 'Ustadz Muhammad Yusuf, S.Pd.I',
    email: 'yusuf.1b@mimsainsqu.sch.id',
    nip: 'NBM. 1214.9308.0811',
    phone: '0852-9911-3344',
    role: 'wali_kelas',
    requestedRole: 'wali_kelas',
    taskDescription: 'Wali Kelas 1B · Pencatat Setoran Harian & Buku Mutasi Kelas 1B',
    assignedClassId: 'kelas_1b',
    assignedClassName: '1B',
    isActive: true,
  },
  {
    uid: 'demo_wali_2a',
    name: 'Ustadzah Rahmawati, S.Pd',
    email: 'rahma.2a@mimsainsqu.sch.id',
    nip: 'NBM. 1205.9102.0419',
    phone: '0856-4477-8822',
    role: 'wali_kelas',
    requestedRole: 'wali_kelas',
    taskDescription: 'Wali Kelas 2A · Pencatat Setoran Harian & Rekap Bulanan Kelas 2A',
    assignedClassId: 'kelas_2a',
    assignedClassName: '2A',
    isActive: true,
  },
  {
    uid: 'demo_pending_3a',
    name: 'Ustadz Ridwan Hakim, S.Pd',
    email: 'ridwan.3a@mimsainsqu.sch.id',
    nip: 'NBM. 1218.9604.0914',
    phone: '0819-7788-1122',
    role: 'wali_kelas',
    requestedRole: 'wali_kelas',
    taskDescription: 'Calon Wali Kelas 3A · Pencatat Tabungan & Cetak Kartu Mutasi Kelas 3A',
    assignedClassId: 'kelas_3a',
    assignedClassName: '3A',
    isActive: false,
  },
];

interface RawSeedStudent {
  id: string;
  nis: string;
  nisn: string;
  fullName: string;
  gender: 'L' | 'P';
  classId: string;
  className: string;
  guardianName: string;
  guardianPhone: string;
  status: 'aktif' | 'lulus' | 'pindah' | 'nonaktif';
}

const RAW_STUDENTS: RawSeedStudent[] = [
  { id: 'stu_001', nis: '20260101', nisn: '0198810101', fullName: 'Aisyah Humaira Azzahra', gender: 'P', classId: 'kelas_1a', className: '1A', guardianName: 'Bpk. Hendra Kusuma', guardianPhone: '081211112201', status: 'aktif' },
  { id: 'stu_002', nis: '20260102', nisn: '0198810102', fullName: 'Muhammad Al-Fatih', gender: 'L', classId: 'kelas_1a', className: '1A', guardianName: 'Bpk. Agus Santoso', guardianPhone: '081211112202', status: 'aktif' },
  { id: 'stu_003', nis: '20260103', nisn: '0198810103', fullName: 'Zaidan Rayyan Pratama', gender: 'L', classId: 'kelas_1a', className: '1A', guardianName: 'Ibu Dewi Lestari', guardianPhone: '081211112203', status: 'aktif' },
  { id: 'stu_004', nis: '20260104', nisn: '0198810104', fullName: 'Nayla Salsabila Putri', gender: 'P', classId: 'kelas_1a', className: '1A', guardianName: 'Bpk. Bambang Wijaya', guardianPhone: '081211112204', status: 'aktif' },
  { id: 'stu_005', nis: '20260105', nisn: '0198810105', fullName: 'Bilal Hakim Ramadhan', gender: 'L', classId: 'kelas_1b', className: '1B', guardianName: 'Ibu Rina Marlina', guardianPhone: '081211112205', status: 'aktif' },
  { id: 'stu_006', nis: '20260106', nisn: '0198810106', fullName: 'Hafshah Muthmainnah', gender: 'P', classId: 'kelas_1b', className: '1B', guardianName: 'Bpk. Sutrisno', guardianPhone: '081211112206', status: 'aktif' },
  { id: 'stu_007', nis: '20250201', nisn: '0188820201', fullName: 'Umar Faruq Al-Ghazali', gender: 'L', classId: 'kelas_2a', className: '2A', guardianName: 'Bpk. Wahyu Hidayat', guardianPhone: '081211112207', status: 'aktif' },
  { id: 'stu_008', nis: '20250202', nisn: '0188820202', fullName: 'Khadijah Yasmin Nabila', gender: 'P', classId: 'kelas_2a', className: '2A', guardianName: 'Ibu Sri Wahyuni', guardianPhone: '081211112208', status: 'aktif' },
  { id: 'stu_009', nis: '20250203', nisn: '0188820203', fullName: 'Rasyid Akbar Maulana', gender: 'L', classId: 'kelas_2a', className: '2A', guardianName: 'Bpk. Dedi Setiawan', guardianPhone: '081211112209', status: 'aktif' },
  { id: 'stu_010', nis: '20240301', nisn: '0178830301', fullName: 'Salma Azkia Ramadhani', gender: 'P', classId: 'kelas_3a', className: '3A', guardianName: 'Ibu Endang Susanti', guardianPhone: '081211112210', status: 'aktif' },
  { id: 'stu_011', nis: '20240302', nisn: '0178830302', fullName: 'Ibrahim Naufal Hakim', gender: 'L', classId: 'kelas_3a', className: '3A', guardianName: 'Bpk. Arif Rahman', guardianPhone: '081211112211', status: 'aktif' },
  { id: 'stu_012', nis: '20230401', nisn: '0168840401', fullName: 'Maryam Aliyah Putri', gender: 'P', classId: 'kelas_4a', className: '4A', guardianName: 'Ibu Siti Fatimah', guardianPhone: '081211112212', status: 'aktif' },
  { id: 'stu_013', nis: '20230402', nisn: '0168840402', fullName: 'Hamzah Zaki Saputra', gender: 'L', classId: 'kelas_4a', className: '4A', guardianName: 'Bpk. Eko Prasetyo', guardianPhone: '081211112213', status: 'aktif' },
  { id: 'stu_014', nis: '20220501', nisn: '0158850501', fullName: 'Fatimah Azzahra Nur', gender: 'P', classId: 'kelas_5a', className: '5A', guardianName: 'Bpk. Ridho Ilahi', guardianPhone: '081211112214', status: 'aktif' },
  { id: 'stu_015', nis: '20220502', nisn: '0158850502', fullName: 'Sulaiman Arif Wicaksono', gender: 'L', classId: 'kelas_5a', className: '5A', guardianName: 'Ibu Yuliana', guardianPhone: '081211112215', status: 'aktif' },
  { id: 'stu_016', nis: '20210601', nisn: '0148860601', fullName: 'Ahmad Syafiq Al-Faruq', gender: 'L', classId: 'kelas_6a', className: '6A', guardianName: 'Bpk. Lukman Hakim', guardianPhone: '081211112216', status: 'aktif' },
  { id: 'stu_017', nis: '20210602', nisn: '0148860602', fullName: 'Zahra Amalia Khairunnisa', gender: 'P', classId: 'kelas_6a', className: '6A', guardianName: 'Ibu Ningsih', guardianPhone: '081211112217', status: 'aktif' },
  { id: 'stu_018', nis: '20200609', nisn: '0138860609', fullName: 'Farhan Abdillah', gender: 'L', classId: 'kelas_6a', className: '6A', guardianName: 'Bpk. Mansur', guardianPhone: '081211112218', status: 'lulus' },
];

interface RawTxBlueprint {
  studentId: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  date: string;
  note: string;
  recordedBy: string;
  recordedByName: string;
}

const RAW_TX_BLUEPRINTS: RawTxBlueprint[] = [
  // Agustus 2026
  { studentId: 'stu_001', type: 'deposit', amount: 150000, date: '2026-08-05', note: 'Setoran awal semester ganjil', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_002', type: 'deposit', amount: 100000, date: '2026-08-05', note: 'Setoran awal semester ganjil', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_003', type: 'deposit', amount: 75000, date: '2026-08-07', note: 'Tabungan pekan ke-1', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_004', type: 'deposit', amount: 120000, date: '2026-08-10', note: 'Setoran rutin Agustus', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_005', type: 'deposit', amount: 200000, date: '2026-08-12', note: 'Setoran awal kelas 1B', recordedBy: 'demo_wali_1b', recordedByName: 'Ustadz Muhammad Yusuf, S.Pd.I' },
  { studentId: 'stu_007', type: 'deposit', amount: 250000, date: '2026-08-14', note: 'Tabungan rutin Agustus', recordedBy: 'demo_wali_2a', recordedByName: 'Ustadzah Rahmawati, S.Pd' },
  { studentId: 'stu_010', type: 'deposit', amount: 300000, date: '2026-08-18', note: 'Setoran awal kelas 3A', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_012', type: 'deposit', amount: 350000, date: '2026-08-21', note: 'Setoran awal kelas 4A', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_014', type: 'deposit', amount: 400000, date: '2026-08-24', note: 'Setoran awal kelas 5A', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_016', type: 'deposit', amount: 500000, date: '2026-08-26', note: 'Setoran awal kelas 6A', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },

  // September 2026
  { studentId: 'stu_001', type: 'deposit', amount: 50000, date: '2026-09-03', note: 'Tabungan Jumat berkah', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_002', type: 'deposit', amount: 80000, date: '2026-09-04', note: 'Setoran rutin September', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_006', type: 'deposit', amount: 180000, date: '2026-09-08', note: 'Setoran awal tabungan', recordedBy: 'demo_wali_1b', recordedByName: 'Ustadz Muhammad Yusuf, S.Pd.I' },
  { studentId: 'stu_008', type: 'deposit', amount: 220000, date: '2026-09-10', note: 'Setoran September', recordedBy: 'demo_wali_2a', recordedByName: 'Ustadzah Rahmawati, S.Pd' },
  { studentId: 'stu_009', type: 'deposit', amount: 140000, date: '2026-09-11', note: 'Tabungan pekan ke-2', recordedBy: 'demo_wali_2a', recordedByName: 'Ustadzah Rahmawati, S.Pd' },
  { studentId: 'stu_011', type: 'deposit', amount: 260000, date: '2026-09-14', note: 'Setoran rutin kelas 3A', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_013', type: 'deposit', amount: 210000, date: '2026-09-16', note: 'Setoran rutin kelas 4A', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_015', type: 'deposit', amount: 275000, date: '2026-09-18', note: 'Setoran rutin kelas 5A', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_017', type: 'deposit', amount: 450000, date: '2026-09-22', note: 'Setoran persiapan study tour', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_005', type: 'withdraw', amount: 50000, date: '2026-09-25', note: 'Penarikan beli seragam olahraga', recordedBy: 'demo_wali_1b', recordedByName: 'Ustadz Muhammad Yusuf, S.Pd.I' },

  // Oktober 2026
  { studentId: 'stu_001', type: 'deposit', amount: 100000, date: '2026-10-02', note: 'Tabungan pekan pertama', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_003', type: 'deposit', amount: 65000, date: '2026-10-06', note: 'Setoran rutin Oktober', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_007', type: 'withdraw', amount: 75000, date: '2026-10-09', note: 'Penarikan pembelian buku paket', recordedBy: 'demo_wali_2a', recordedByName: 'Ustadzah Rahmawati, S.Pd' },
  { studentId: 'stu_010', type: 'deposit', amount: 150000, date: '2026-10-12', note: 'Setoran Oktober', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_012', type: 'withdraw', amount: 100000, date: '2026-10-15', note: 'Penarikan kegiatan pramuka', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_014', type: 'deposit', amount: 180000, date: '2026-10-20', note: 'Tabungan rutin Oktober', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_016', type: 'deposit', amount: 250000, date: '2026-10-23', note: 'Tabungan persiapan kelulusan', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },

  // November 2026
  { studentId: 'stu_001', type: 'withdraw', amount: 50000, date: '2026-11-04', note: 'Penarikan keperluan LKS', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_002', type: 'deposit', amount: 120000, date: '2026-11-06', note: 'Tabungan November', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_004', type: 'deposit', amount: 90000, date: '2026-11-10', note: 'Setoran rutin November', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_006', type: 'deposit', amount: 110000, date: '2026-11-13', note: 'Setoran rutin kelas 1B', recordedBy: 'demo_wali_1b', recordedByName: 'Ustadz Muhammad Yusuf, S.Pd.I' },
  { studentId: 'stu_008', type: 'withdraw', amount: 60000, date: '2026-11-17', note: 'Penarikan infaq & kegiatan tengah semester', recordedBy: 'demo_wali_2a', recordedByName: 'Ustadzah Rahmawati, S.Pd' },
  { studentId: 'stu_011', type: 'deposit', amount: 140000, date: '2026-11-20', note: 'Tabungan November', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_016', type: 'withdraw', amount: 150000, date: '2026-11-24', note: 'Penarikan biaya tryout kelas 6', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_017', type: 'deposit', amount: 200000, date: '2026-11-27', note: 'Setoran akhir November', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },

  // Desember 2026
  { studentId: 'stu_001', type: 'deposit', amount: 125000, date: '2026-12-03', note: 'Setoran awal Desember', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_002', type: 'withdraw', amount: 45000, date: '2026-12-07', note: 'Penarikan perlengkapan tas', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_003', type: 'deposit', amount: 85000, date: '2026-12-09', note: 'Tabungan akhir semester', recordedBy: 'demo_wali_1a', recordedByName: 'Ustadzah Nurul Hidayah, S.Pd' },
  { studentId: 'stu_005', type: 'deposit', amount: 130000, date: '2026-12-11', note: 'Tabungan Desember', recordedBy: 'demo_wali_1b', recordedByName: 'Ustadz Muhammad Yusuf, S.Pd.I' },
  { studentId: 'stu_007', type: 'deposit', amount: 175000, date: '2026-12-14', note: 'Setoran akhir semester', recordedBy: 'demo_wali_2a', recordedByName: 'Ustadzah Rahmawati, S.Pd' },
  { studentId: 'stu_010', type: 'withdraw', amount: 120000, date: '2026-12-15', note: 'Penarikan liburan semester', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_014', type: 'deposit', amount: 220000, date: '2026-12-18', note: 'Setoran rutin Desember', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
  { studentId: 'stu_016', type: 'deposit', amount: 300000, date: '2026-12-19', note: 'Tabungan Desember', recordedBy: 'demo_admin_msq', recordedByName: 'Siti Aminah, S.Pd' },
];

export function buildSeedDataset(): {
  settings: MadrasahSettings;
  classes: ClassRoom[];
  users: UserProfile[];
  students: Student[];
  transactions: SavingsTransaction[];
  bankDeposits: BankDeposit[];
} {
  const balances: Record<string, { balance: number; totalDeposit: number; totalWithdraw: number }> = {};
  RAW_STUDENTS.forEach((s) => {
    balances[s.id] = { balance: 0, totalDeposit: 0, totalWithdraw: 0 };
  });

  const transactions: SavingsTransaction[] = RAW_TX_BLUEPRINTS.map((bp, idx) => {
    const stu = RAW_STUDENTS.find((s) => s.id === bp.studentId)!;
    const state = balances[bp.studentId];
    const balanceBefore = state.balance;
    const balanceAfter = bp.type === 'deposit' ? balanceBefore + bp.amount : balanceBefore - bp.amount;
    state.balance = balanceAfter;
    if (bp.type === 'deposit') {
      state.totalDeposit += bp.amount;
    } else {
      state.totalWithdraw += bp.amount;
    }

    return {
      id: `tx_seed_${String(idx + 1).padStart(3, '0')}`,
      studentId: stu.id,
      studentName: stu.fullName,
      studentNis: stu.nis,
      classId: stu.classId,
      className: stu.className,
      type: bp.type,
      amount: bp.amount,
      balanceBefore,
      balanceAfter,
      date: bp.date,
      monthKey: bp.date.slice(0, 7),
      note: bp.note,
      recordedBy: bp.recordedBy,
      recordedByName: bp.recordedByName,
      isOverdraftOverride: false,
      overrideReason: '',
      status: 'valid',
      cancelledAt: null,
      cancelledBy: '',
      cancelReason: '',
      createdAt: `${bp.date}T08:00:00.000Z`,
    };
  });

  const students: Student[] = RAW_STUDENTS.map((s) => ({
    ...s,
    balance: balances[s.id].balance,
    totalDeposit: balances[s.id].totalDeposit,
    totalWithdraw: balances[s.id].totalWithdraw,
    createdAt: '2026-07-15T07:00:00.000Z',
    updatedAt: '2026-12-19T08:00:00.000Z',
  }));

  const getStu = (id: string) => students.find((s) => s.id === id);

  const bankDeposits: BankDeposit[] = [
    {
      id: 'bd_seed_001',
      studentId: 'stu_001',
      studentName: getStu('stu_001')?.fullName || 'Aisyah Humaira Azzahra',
      studentNis: getStu('stu_001')?.nis || '20260101',
      classId: 'kelas_1a',
      className: '1A',
      destinationType: 'bank',
      destinationName: 'Bank Syariah Indonesia (BSI)',
      accountNumber: '7189234011',
      referenceNumber: 'BSI-20261115-01',
      amount: 200000,
      mainSavingsSnapshot: getStu('stu_001')?.balance || 0,
      date: '2026-11-15',
      monthKey: '2026-11',
      note: 'Setoran tabungan Aisyah ke rekening BSI',
      recordedBy: 'demo_wali_1a',
      recordedByName: 'Ustadzah Nurul Hidayah, S.Pd',
      status: 'valid',
      cancelledAt: null,
      cancelledBy: '',
      cancelReason: '',
      createdAt: '2026-11-15T09:00:00.000Z',
    },
    {
      id: 'bd_seed_002',
      studentId: 'stu_002',
      studentName: getStu('stu_002')?.fullName || 'Muhammad Al-Fatih',
      studentNis: getStu('stu_002')?.nis || '20260102',
      classId: 'kelas_1a',
      className: '1A',
      destinationType: 'bank',
      destinationName: 'Bank Syariah Indonesia (BSI)',
      accountNumber: '7189234011',
      referenceNumber: 'BSI-20261210-02',
      amount: 150000,
      mainSavingsSnapshot: getStu('stu_002')?.balance || 0,
      date: '2026-12-10',
      monthKey: '2026-12',
      note: 'Setoran sebagian saldo Al-Fatih ke bank',
      recordedBy: 'demo_wali_1a',
      recordedByName: 'Ustadzah Nurul Hidayah, S.Pd',
      status: 'valid',
      cancelledAt: null,
      cancelledBy: '',
      cancelReason: '',
      createdAt: '2026-12-10T09:30:00.000Z',
    },
    {
      id: 'bd_seed_003',
      studentId: 'stu_005',
      studentName: getStu('stu_005')?.fullName || 'Bilal Hakim Ramadhan',
      studentNis: getStu('stu_005')?.nis || '20260105',
      classId: 'kelas_1b',
      className: '1B',
      destinationType: 'pihak_ketiga',
      destinationName: 'Bendahara Utama Madrasah',
      accountNumber: '',
      referenceNumber: 'KW-1B-202612',
      amount: 180000,
      mainSavingsSnapshot: getStu('stu_005')?.balance || 0,
      date: '2026-12-05',
      monthKey: '2026-12',
      note: 'Titip simpan tabungan Bilal di brankas bendahara',
      recordedBy: 'demo_wali_1b',
      recordedByName: 'Ustadz Muhammad Yusuf, S.Pd.I',
      status: 'valid',
      cancelledAt: null,
      cancelledBy: '',
      cancelReason: '',
      createdAt: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'bd_seed_004',
      studentId: 'stu_007',
      studentName: getStu('stu_007')?.fullName || 'Umar Faruq Al-Ghazali',
      studentNis: getStu('stu_007')?.nis || '20250201',
      classId: 'kelas_2a',
      className: '2A',
      destinationType: 'bank',
      destinationName: 'BRI Unit Madrasah',
      accountNumber: '034101009988501',
      referenceNumber: 'BRI-20261216-02',
      amount: 250000,
      mainSavingsSnapshot: getStu('stu_007')?.balance || 0,
      date: '2026-12-16',
      monthKey: '2026-12',
      note: 'Setoran akhir semester Umar Faruq',
      recordedBy: 'demo_wali_2a',
      recordedByName: 'Ustadzah Rahmawati, S.Pd',
      status: 'valid',
      cancelledAt: null,
      cancelledBy: '',
      cancelReason: '',
      createdAt: '2026-12-16T11:30:00.000Z',
    },
  ];

  return {
    settings: { ...DEFAULT_SETTINGS },
    classes: SEED_CLASSES.map((c) => ({ ...c })),
    users: SEED_USERS.map((u) => ({ ...u })),
    students,
    transactions,
    bankDeposits,
  };
}
