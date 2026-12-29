import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ClassRoom,
  Student,
  StudentStatus,
  UserProfile,
} from '../types';
import { formatRupiah } from '../utils/formatters';
import {
  downloadStudentTemplate,
  exportStudentsToExcel,
  ParsedStudentRowPreview,
  parseStudentExcelFile,
} from '../utils/excelService';
import { ImportedStudentRow } from '../services/dataService';

interface StudentsViewProps {
  students: Student[];
  classes: ClassRoom[];
  currentUser: UserProfile;
  onSaveStudent: (
    payload: Omit<Student, 'id' | 'totalDeposit' | 'totalWithdraw'> & {
      id?: string;
      initialBalance?: number;
    },
    isNew: boolean,
  ) => Promise<void>;
  onDeleteStudent: (studentId: string) => Promise<void>;
  onBulkImport: (rows: ImportedStudentRow[]) => Promise<number>;
  onOpenStudentLedger: (studentId: string) => void;
}

const STATUS_LABELS: Record<StudentStatus, string> = {
  aktif: 'Aktif',
  lulus: 'Lulus',
  pindah: 'Pindah',
  nonaktif: 'Nonaktif',
};

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  classes,
  currentUser,
  onSaveStudent,
  onDeleteStudent,
  onBulkImport,
  onOpenStudentLedger,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | StudentStatus>('all');

  // Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [nis, setNis] = useState('');
  const [nisn, setNisn] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'L' | 'P'>('L');
  const [classId, setClassId] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [status, setStatus] = useState<StudentStatus>('aktif');
  const [initialBalance, setInitialBalance] = useState('0');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Excel Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedStudentRowPreview[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (q) {
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          s.guardianName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, search, classFilter, statusFilter]);

  const openAddModal = () => {
    setEditingStudent(null);
    setNis('');
    setNisn('');
    setFullName('');
    setGender('L');
    const defaultClass =
      !isAdmin && currentUser.assignedClassId
        ? currentUser.assignedClassId
        : classes[0]?.id || '';
    setClassId(defaultClass);
    setGuardianName('');
    setGuardianPhone('');
    setStatus('aktif');
    setInitialBalance('0');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (stu: Student) => {
    setEditingStudent(stu);
    setNis(stu.nis);
    setNisn(stu.nisn || '');
    setFullName(stu.fullName);
    setGender(stu.gender);
    setClassId(stu.classId);
    setGuardianName(stu.guardianName);
    setGuardianPhone(stu.guardianPhone || '');
    setStatus(stu.status);
    setInitialBalance(String(stu.balance));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const chosenClass = classes.find((c) => c.id === classId);
    if (!chosenClass) {
      setFormError('Pilih rombel kelas yang valid.');
      return;
    }
    if (!nis.trim() || !fullName.trim() || !guardianName.trim()) {
      setFormError('NIS, Nama Lengkap, dan Nama Wali Murid wajib diisi.');
      return;
    }

    const duplicateNis = students.find(
      (s) =>
        s.nis.trim().toLowerCase() === nis.trim().toLowerCase() &&
        s.id !== editingStudent?.id,
    );
    if (duplicateNis) {
      setFormError(`NIS ${nis.trim()} sudah digunakan oleh siswa ${duplicateNis.fullName}.`);
      return;
    }

    setSaving(true);
    try {
      await onSaveStudent(
        {
          id: editingStudent?.id,
          nis: nis.trim(),
          nisn: nisn.trim(),
          fullName: fullName.trim(),
          gender,
          classId: chosenClass.id,
          className: chosenClass.name,
          guardianName: guardianName.trim(),
          guardianPhone: guardianPhone.trim(),
          status,
          balance: editingStudent ? editingStudent.balance : Number(initialBalance) || 0,
          initialBalance: Number(initialBalance) || 0,
        },
        !editingStudent,
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      const preview = await parseStudentExcelFile(file, students);
      setParsedRows(preview);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    }
  };

  const validImportRows = useMemo(
    () => parsedRows.filter((r) => r.isValid).map((r) => r.data),
    [parsedRows],
  );

  const handleCommitImport = async () => {
    if (validImportRows.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      const count = await onBulkImport(validImportRows);
      setImportSuccess(`${count} data siswa berhasil diimport ke database.`);
      setParsedRows([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Data Master Siswa Penabung
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {filtered.length} siswa ditampilkan · Total saldo terfilter:{' '}
            <span className="font-mono-num font-semibold text-[#004aad]">
              {formatRupiah(filtered.reduce((acc, s) => acc + s.balance, 0))}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah Siswa
          </button>

          {(isAdmin || currentUser.role === 'wali_kelas') && (
            <button
              type="button"
              onClick={() => {
                setImportOpen(true);
                setParsedRows([]);
                setImportError(null);
                setImportSuccess(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Import Excel
            </button>
          )}

          <button
            type="button"
            onClick={() => exportStudentsToExcel(filtered)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, NIS, NISN, atau wali..."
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
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | StudentStatus)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
        >
          <option value="all">Semua Status</option>
          <option value="aktif">Aktif</option>
          <option value="lulus">Lulus</option>
          <option value="pindah">Pindah</option>
          <option value="nonaktif">Nonaktif</option>
        </select>
      </div>

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">NIS / NISN</th>
                <th className="py-3 px-4">Nama Lengkap</th>
                <th className="py-3 px-4">L/P</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Wali Murid</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Saldo Aktif</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Belum ada data siswa yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-700 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{s.nis}</div>
                      {s.nisn && <div className="text-slate-500">{s.nisn}</div>}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() => onOpenStudentLedger(s.id)}
                        className="text-left hover:text-[#004aad] hover:underline cursor-pointer"
                      >
                        {s.fullName}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{s.gender}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {s.className}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{s.guardianName}</div>
                      {s.guardianPhone && (
                        <div className="font-mono-num text-slate-400">{s.guardianPhone}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          s.status === 'aktif'
                            ? 'text-emerald-700'
                            : s.status === 'lulus'
                              ? 'text-[#004aad]'
                              : 'text-slate-500'
                        }
                      >
                        {STATUS_LABELS[s.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                      {formatRupiah(s.balance)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenStudentLedger(s.id)}
                          title="Buku Tabungan / Mutasi"
                          className="p-1.5 text-[#004aad] hover:bg-[#E1F5FE] rounded-md cursor-pointer"
                        >
                          <BookOpen className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          title="Edit Data Siswa"
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Hapus data siswa ${s.fullName}? Pastikan saldo dan mutasi telah diverifikasi.`,
                                )
                              ) {
                                void onDeleteStudent(s.id);
                              }
                            }}
                            title="Hapus Siswa"
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Student Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NIS *
                  </label>
                  <input
                    type="text"
                    value={nis}
                    onChange={(e) => setNis(e.target.value)}
                    placeholder="20260101"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NISN
                  </label>
                  <input
                    type="text"
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value)}
                    placeholder="0198810101"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap Siswa *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama lengkap sesuai akta"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jenis Kelamin *
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'L' | 'P')}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kelas / Rombel *
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    disabled={!isAdmin && Boolean(editingStudent)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad] disabled:bg-slate-100"
                    required
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status *
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StudentStatus)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="lulus">Lulus</option>
                    <option value="pindah">Pindah</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Wali Murid *
                  </label>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Nama ayah/ibu/wali"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. HP / WA Wali
                  </label>
                  <input
                    type="text"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              {!editingStudent && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Saldo Awal (Rp — Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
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
                  {saving ? 'Menyimpan...' : 'Simpan Data Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Wizard Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl shadow-lg max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Import Massal Data Siswa (.xlsx / .csv)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Validasi NIS duplikat dan format kelas dilakukan otomatis sebelum penyimpanan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-[#E1F5FE]/60 border border-[#004aad]/15">
                <div className="text-xs text-slate-700">
                  <p className="font-semibold text-[#004aad]">
                    Langkah 1: Gunakan Template Excel Resmi
                  </p>
                  <p className="mt-0.5">
                    Kolom wajib: NIS, Nama Lengkap, L/P, Kelas (misal 1A), Nama Wali Murid, Status.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadStudentTemplate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#004aad] bg-white border border-[#004aad]/30 hover:bg-blue-50 rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Unduh Template Siswa (.xlsx)
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Langkah 2: Unggah File Excel / CSV
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#004aad] file:text-white hover:file:bg-[#003a8c] cursor-pointer"
                />
              </div>

              {importError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {importError}
                </div>
              )}

              {importSuccess && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {importSuccess}
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Pratinjau Import ({parsedRows.length} baris ·{' '}
                      <span className="text-emerald-700">
                        {validImportRows.length} valid
                      </span>{' '}
                      ·{' '}
                      <span className="text-red-600">
                        {parsedRows.length - validImportRows.length} bermasalah
                      </span>
                      )
                    </span>
                  </div>
                  <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-64">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Baris</th>
                          <th className="py-2 px-3">NIS</th>
                          <th className="py-2 px-3">Nama Lengkap</th>
                          <th className="py-2 px-3">Kelas</th>
                          <th className="py-2 px-3 text-right">Saldo Awal</th>
                          <th className="py-2 px-3">Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedRows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={row.isValid ? 'bg-white' : 'bg-red-50/60'}
                          >
                            <td className="py-2 px-3 font-mono-num">{row.rowNumber}</td>
                            <td className="py-2 px-3 font-mono-num">{row.data.nis || '-'}</td>
                            <td className="py-2 px-3 font-medium">{row.data.fullName || '-'}</td>
                            <td className="py-2 px-3">{row.data.className || '-'}</td>
                            <td className="py-2 px-3 text-right font-mono-num">
                              {formatRupiah(row.data.initialBalance)}
                            </td>
                            <td className="py-2 px-3">
                              {row.isValid ? (
                                <span className="text-emerald-700 font-semibold">
                                  Siap simpan
                                </span>
                              ) : (
                                <span className="text-red-700">
                                  {row.errors.join(', ')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={importing || validImportRows.length === 0}
                onClick={handleCommitImport}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {importing
                  ? 'Menyimpan Batch...'
                  : `Simpan ${validImportRows.length} Siswa Valid`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
