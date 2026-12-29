import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { ROLE_DUTIES } from '../data/seedData';
import { AppMode, ClassRoom, MadrasahSettings, UserProfile } from '../types';
import {
  downloadTeacherTemplate,
  exportTeachersToExcel,
  parseTeacherExcelFile,
  ParsedTeacherRowPreview,
} from '../utils/excelService';
import { ImportedTeacherRow } from '../services/dataService';

interface TeachersViewProps {
  mode: AppMode;
  users: UserProfile[];
  classes: ClassRoom[];
  currentUser: UserProfile;
  settings: MadrasahSettings;
  onSaveTeacher: (
    payload: {
      uid?: string;
      name: string;
      email: string;
      password?: string;
      nip?: string;
      phone?: string;
      role: 'admin' | 'wali_kelas';
      requestedRole?: 'admin' | 'wali_kelas';
      taskDescription?: string;
      assignedClassId?: string;
      assignedClassName?: string;
      isActive: boolean;
    },
    isNew: boolean,
  ) => Promise<void>;
  onDeleteTeacher: (uid: string) => Promise<void>;
  onSaveClass: (cls: ClassRoom, isNew: boolean) => Promise<void>;
  onDeleteClass: (classId: string) => Promise<void>;
  onBulkImport: (rows: ImportedTeacherRow[]) => Promise<number>;
  onRefresh?: () => Promise<void>;
}

export const TeachersView: React.FC<TeachersViewProps> = ({
  mode,
  users,
  classes,
  currentUser,
  settings,
  onSaveTeacher,
  onDeleteTeacher,
  onSaveClass,
  onDeleteClass,
  onBulkImport,
  onRefresh,
}) => {
  const [refreshing, setRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nip, setNip] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'admin' | 'wali_kelas'>('wali_kelas');
  const [assignedClassId, setAssignedClassId] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Class modal
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [clsName, setClsName] = useState('');
  const [clsGrade, setClsGrade] = useState('Kelas 1');
  const [clsTeacherName, setClsTeacherName] = useState('');

  // Import modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [parsedTeacherRows, setParsedTeacherRows] = useState<ParsedTeacherRowPreview[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const teacherFileRef = React.useRef<HTMLInputElement>(null);

  const handleTeacherFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      const preview = await parseTeacherExcelFile(file, users);
      setParsedTeacherRows(preview);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    }
  };

  const validTeacherImportRows = useMemo(
    () => parsedTeacherRows.filter((r) => r.isValid).map((r) => r.data),
    [parsedTeacherRows],
  );

  const handleCommitTeacherImport = async () => {
    if (validTeacherImportRows.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      const count = await onBulkImport(validTeacherImportRows);
      setImportSuccess(`${count} data guru berhasil diimport.`);
      setParsedTeacherRows([]);
      if (teacherFileRef.current) teacherFileRef.current.value = '';
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  };

  const pendingUsers = useMemo(
    () => users.filter((u) => !u.isActive),
    [users],
  );

  const openAddTeacher = () => {
    setEditingUser(null);
    setName('');
    setEmail('');
    setPassword('');
    setNip('');
    setPhone('');
    setRole('wali_kelas');
    const defaultCls = classes[0];
    setAssignedClassId(defaultCls?.id || '');
    setTaskDescription(
      defaultCls
        ? `Wali Kelas ${defaultCls.name} · Pencatat Tabungan & Buku Mutasi Kelas ${defaultCls.name}`
        : '',
    );
    setIsActive(true);
    setError(null);
    setModalOpen(true);
  };

  const openEditTeacher = (u: UserProfile) => {
    setEditingUser(u);
    setName(u.name);
    setEmail(u.email);
    setPassword('');
    setNip(u.nip || '');
    setPhone(u.phone || '');
    setRole(u.role);
    setAssignedClassId(u.assignedClassId || classes[0]?.id || '');
    setTaskDescription(
      u.taskDescription ||
        (u.role === 'admin'
          ? 'Admin / Bendahara Madrasah · Pengelola Keuangan & Master Data'
          : `Wali Kelas ${u.assignedClassName || ''} · Pencatat Tabungan Kelas`),
    );
    setIsActive(u.isActive);
    setError(null);
    setModalOpen(true);
  };

  const handleApproveApplicant = async (applicant: UserProfile) => {
    const approvedRole = applicant.requestedRole || applicant.role;
    let chosenClass = classes.find((c) => c.id === applicant.assignedClassId);
    let resolvedClassId = applicant.assignedClassId || '';
    let resolvedClassName = chosenClass?.name || applicant.assignedClassName || '';

    if (approvedRole === 'wali_kelas' && !chosenClass && resolvedClassName) {
      const cleanId =
        resolvedClassId ||
        `kelas_${resolvedClassName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'custom'}`;
      const gradeDigit = resolvedClassName.match(/\d+/)?.[0] || '1';
      const newClass: ClassRoom = {
        id: cleanId,
        name: resolvedClassName,
        grade: `Kelas ${gradeDigit}`,
        homeroomTeacherId: applicant.uid,
        homeroomTeacherName: applicant.name,
        academicYear: settings.academicYear,
      };
      await onSaveClass(newClass, true);
      chosenClass = newClass;
      resolvedClassId = cleanId;
      resolvedClassName = newClass.name;
    }

    await onSaveTeacher(
      {
        uid: applicant.uid,
        name: applicant.name,
        email: applicant.email,
        nip: applicant.nip,
        phone: applicant.phone,
        role: approvedRole,
        requestedRole: approvedRole,
        taskDescription:
          applicant.taskDescription ||
          (approvedRole === 'admin'
            ? 'Admin / Bendahara Madrasah · Pengelola Keuangan & Master Data'
            : `Wali Kelas ${resolvedClassName}`),
        assignedClassId: approvedRole === 'wali_kelas' ? resolvedClassId : '',
        assignedClassName: approvedRole === 'wali_kelas' ? resolvedClassName : 'Semua Kelas',
        isActive: true,
      },
      false,
    );
    setNotice(
      `Pendaftaran akun ${applicant.name} disetujui dan diaktifkan sebagai ${
        approvedRole === 'admin'
          ? 'Admin / Bendahara'
          : `Wali Kelas ${resolvedClassName}`
      }.`,
    );
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosenClass = classes.find((c) => c.id === assignedClassId);
    if (role === 'wali_kelas' && !chosenClass) {
      setError('Wali Kelas wajib ditetapkan ke salah satu rombel kelas.');
      return;
    }
    setSaving(true);
    try {
      await onSaveTeacher(
        {
          uid: editingUser?.uid,
          name,
          email,
          password: editingUser ? undefined : password,
          nip,
          phone,
          role,
          requestedRole: role,
          taskDescription: taskDescription.trim(),
          assignedClassId: role === 'wali_kelas' ? chosenClass?.id : '',
          assignedClassName: role === 'wali_kelas' ? chosenClass?.name : 'Semua Kelas',
          isActive,
        },
        !editingUser,
      );
      setModalOpen(false);
      setNotice(
        editingUser
          ? `Profil & tugas ${name} berhasil diperbarui.`
          : `Akun guru ${name} berhasil ditambahkan.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSendReset = async (targetEmail: string) => {
    setNotice(null);
    if (mode === 'demo') {
      setNotice(
        `Simulasi: Tautan reset kata sandi dikirim ke ${targetEmail}. (Di mode Firebase Live, email dikirim via Firebase Auth).`,
      );
      return;
    }
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      setNotice(`Tautan reset kata sandi telah dikirim ke ${targetEmail}.`);
    } catch (err) {
      setNotice(`Gagal mengirim reset password: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleSaveClassForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsName.trim()) return;
    await onSaveClass(
      {
        id: editingClass?.id || `kelas_${clsName.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`,
        name: clsName.trim(),
        grade: clsGrade,
        homeroomTeacherId: editingClass?.homeroomTeacherId || '',
        homeroomTeacherName: clsTeacherName.trim(),
        academicYear: settings.academicYear,
      },
      !editingClass,
    );
    setClassModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 rounded-xl bg-[#E1F5FE] border border-[#004aad]/20 text-xs font-medium text-[#004aad] flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[#004aad] hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Self-Registration Approval Queue */}
      {pendingUsers.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-300 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-amber-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-amber-700" />
              <div>
                <h3 className="text-sm font-bold text-amber-950">
                  Pendaftaran Akun Baru Menunggu Persetujuan ({pendingUsers.length})
                </h3>
                <p className="text-xs text-amber-800">
                  Tinjau peran & uraian tugas yang diajukan sebelum mengaktifkan akun petugas.
                </p>
              </div>
            </div>
            {onRefresh && (
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100/60 disabled:opacity-60 rounded-lg cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
            )}
          </div>
          <div className="divide-y divide-amber-200/80">
            {pendingUsers.map((p) => {
              const reqRole = p.requestedRole || p.role;
              return (
                <div
                  key={p.uid}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/80"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-bold text-slate-900">{p.name}</span>
                      <span className="text-xs text-slate-500">· {p.email}</span>
                      {p.phone && (
                        <span className="text-xs text-slate-500 font-mono-num">
                          · {p.phone}
                        </span>
                      )}
                      {p.nip && (
                        <span className="text-xs text-slate-500 font-mono-num">
                          · NIP/NBM: {p.nip}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700">
                      Peran diajukan:{' '}
                      <strong className="text-[#004aad]">
                        {reqRole === 'admin'
                          ? 'Admin / Bendahara Madrasah'
                          : `Wali Kelas ${p.assignedClassName || '-'}`}
                      </strong>
                    </p>
                    <p className="text-xs text-slate-600">
                      Tugas: {p.taskDescription || ROLE_DUTIES[reqRole].summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditTeacher(p)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      Ubah Tugas
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleApproveApplicant(p)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Setujui & Aktifkan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Tolak dan hapus pendaftaran ${p.name}?`)) {
                          void onDeleteTeacher(p.uid);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Teachers Section */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Manajemen Akun Guru, Wali Kelas & Tugasnya
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Atur hak akses Admin/Bendahara atau Wali Kelas per rombel beserta uraian tugas pokoknya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddTeacher}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Guru
            </button>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#004aad] bg-white border border-[#004aad]/30 hover:bg-blue-50 rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Import Guru (Excel)
            </button>
            <button
              type="button"
              onClick={downloadTeacherTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Template Excel
            </button>
            {onRefresh && (
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg cursor-pointer"
                title="Periksa pendaftar guru terbaru dari server"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
            )}
            <button
              type="button"
              onClick={() => exportTeachersToExcel(users)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Guru
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Nama & NIP/NBM</th>
                <th className="py-3 px-4">Email Login</th>
                <th className="py-3 px-4">Hak Akses & Kelas</th>
                <th className="py-3 px-4">Tugas & Wewenang</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {users.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{u.name}</p>
                    <p className="text-xs text-slate-500 font-mono-num">
                      {u.nip || '-'} {u.phone ? `· ${u.phone}` : ''}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{u.email}</td>
                  <td className="py-3 px-4 text-xs">
                    <p className={`font-semibold ${u.role === 'admin' ? 'text-[#004aad]' : 'text-slate-800'}`}>
                      {u.role === 'admin' ? 'Admin / Bendahara' : 'Wali Kelas'}
                    </p>
                    <p className="text-slate-500">
                      {u.role === 'admin' ? 'Semua Kelas' : `Kelas ${u.assignedClassName || '-'}`}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                    {u.taskDescription || ROLE_DUTIES[u.role].summary}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                    {u.isActive ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <UserCheck className="w-3.5 h-3.5" />
                        Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <UserX className="w-3.5 h-3.5" />
                        Menunggu / Nonaktif
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditTeacher(u)}
                        title="Edit Profil, Tugas & Kelas Binaan"
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendReset(u.email)}
                        title="Kirim Tautan Reset Password"
                        className="p-1.5 text-[#004aad] hover:bg-[#E1F5FE] rounded-md cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      {u.uid !== currentUser.uid && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Hapus akses akun guru ${u.name}?`)) {
                              void onDeleteTeacher(u.uid);
                            }
                          }}
                          title="Hapus Akun"
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Classes / Rombel Management */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Daftar Rombel / Kelas Madrasah
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Rombongan belajar aktif pada Tahun Ajaran {settings.academicYear}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingClass(null);
              setClsName('');
              setClsGrade('Kelas 1');
              setClsTeacherName('');
              setClassModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Kelas
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-5">
          {classes.map((c) => (
            <div
              key={c.id}
              className="border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">Kelas {c.name}</p>
                <p className="text-xs text-slate-500">{c.grade}</p>
                <p className="text-xs text-slate-600 mt-1.5 truncate">
                  Wali: {c.homeroomTeacherName || 'Belum ditetapkan'}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingClass(c);
                    setClsName(c.name);
                    setClsGrade(c.grade);
                    setClsTeacherName(c.homeroomTeacherName || '');
                    setClassModalOpen(true);
                  }}
                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Hapus kelas ${c.name}?`)) {
                      void onDeleteClass(c.id);
                    }
                  }}
                  className="p-1 text-red-500 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Teacher Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? 'Edit Data Guru, Wali Kelas & Tugas' : 'Tambah Akun Guru Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap & Gelar *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Login *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={Boolean(editingUser)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad] disabled:bg-slate-100"
                    required
                  />
                </div>
                {!editingUser && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password Awal *
                    </label>
                    <input
                      type="password"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 6 karakter"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      required
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NIP / NBM
                  </label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. HP / WA
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Role / Hak Akses *
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'admin' | 'wali_kelas')}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                  >
                    <option value="wali_kelas">Wali Kelas</option>
                    <option value="admin">Admin / Bendahara</option>
                  </select>
                </div>

                {role === 'wali_kelas' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kelas Binaan *
                    </label>
                    <select
                      value={assignedClassId}
                      onChange={(e) => setAssignedClassId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      required
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Kelas {c.name}
                        </option>
                      ))}
                      {editingUser?.assignedClassId &&
                        !classes.some((c) => c.id === editingUser.assignedClassId) && (
                          <option value={editingUser.assignedClassId}>
                            Kelas {editingUser.assignedClassName || editingUser.assignedClassId} (Baru)
                          </option>
                        )}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Uraian Tugas & Tanggung Jawab
                </label>
                <textarea
                  rows={2}
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  maxLength={200}
                  placeholder={ROLE_DUTIES[role].summary}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-[#004aad]"
                />
                Akun Aktif (dapat login dan mencatat transaksi)
              </label>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Guru & Tugas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Class Modal */}
      {classModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingClass ? 'Edit Kelas / Rombel' : 'Tambah Kelas Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveClassForm} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Rombel (contoh: 1A, 2B) *
                </label>
                <input
                  type="text"
                  value={clsName}
                  onChange={(e) => setClsName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tingkat *
                </label>
                <select
                  value={clsGrade}
                  onChange={(e) => setClsGrade(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'].map(
                    (g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Wali Kelas
                </label>
                <input
                  type="text"
                  value={clsTeacherName}
                  onChange={(e) => setClsTeacherName(e.target.value)}
                  placeholder="Ustadz / Ustadzah..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClassModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#004aad] rounded-lg cursor-pointer"
                >
                  Simpan Kelas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Teacher Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-xl shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                Import Data Guru & Wali Kelas dari Excel (.xlsx / .csv)
              </h3>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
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
                    Kolom wajib: Nama Lengkap, Email, Role (admin/wali_kelas), Kelas Binaan (jika wali kelas).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadTeacherTemplate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#004aad] bg-white border border-[#004aad]/30 hover:bg-blue-50 rounded-lg cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Unduh Template Guru (.xlsx)
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Langkah 2: Unggah File Excel / CSV
                </label>
                <input
                  ref={teacherFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleTeacherFileChange}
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

              {parsedTeacherRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Pratinjau Import ({parsedTeacherRows.length} baris ·{' '}
                      <span className="text-emerald-700">
                        {validTeacherImportRows.length} valid
                      </span>{' '}
                      ·{' '}
                      <span className="text-red-600">
                        {parsedTeacherRows.length - validTeacherImportRows.length} bermasalah
                      </span>
                      )
                    </span>
                  </div>
                  <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-64">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="py-2 px-3">Baris</th>
                          <th className="py-2 px-3">Nama Lengkap</th>
                          <th className="py-2 px-3">Email</th>
                          <th className="py-2 px-3">Role / Jabatan</th>
                          <th className="py-2 px-3">Kelas Binaan</th>
                          <th className="py-2 px-3">Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedTeacherRows.map((row) => (
                          <tr
                            key={row.rowNumber}
                            className={row.isValid ? 'bg-white' : 'bg-red-50/60'}
                          >
                            <td className="py-2 px-3 font-mono-num">{row.rowNumber}</td>
                            <td className="py-2 px-3 font-medium">{row.data.name || '-'}</td>
                            <td className="py-2 px-3 font-mono-num">{row.data.email || '-'}</td>
                            <td className="py-2 px-3">
                              {row.data.role === 'admin' ? 'Admin / Bendahara' : 'Wali Kelas'}
                            </td>
                            <td className="py-2 px-3">{row.data.assignedClassName || '-'}</td>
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

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Catatan: Password akun guru baru diatur default ke <code className="font-mono bg-slate-200 px-1 py-0.5 rounded">Password123!</code>
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg cursor-pointer bg-white"
                >
                  Tutup
                </button>
                {validTeacherImportRows.length > 0 && (
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleCommitTeacherImport}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {importing ? 'Menyimpan...' : `Import ${validTeacherImportRows.length} Guru`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
