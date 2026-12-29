import React, { useState } from 'react';
import { Briefcase, UserPlus } from 'lucide-react';
import { User } from 'firebase/auth';
import { ROLE_DUTIES, SEED_CLASSES } from '../data/seedData';
import { PendingRegistrationDraft } from '../services/dataService';

interface CompleteRegistrationCardProps {
  firebaseUser: User;
  onSubmitRegistration: (draft: PendingRegistrationDraft) => Promise<void>;
  onEnterDemo: () => void;
  onLogout: () => void;
}

export const CompleteRegistrationCard: React.FC<CompleteRegistrationCardProps> = ({
  firebaseUser,
  onSubmitRegistration,
  onEnterDemo,
  onLogout,
}) => {
  const defaultName =
    firebaseUser.displayName?.trim() ||
    firebaseUser.email?.split('@')[0] ||
    '';
  const [name, setName] = useState(defaultName);
  const [nip, setNip] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'admin' | 'wali_kelas'>('wali_kelas');
  const [classId, setClassId] = useState(SEED_CLASSES[0]?.id || 'kelas_1a');
  const [customClassName, setCustomClassName] = useState('');
  const [customTask, setCustomTask] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isCustomClass = classId === '__custom__';
  const selectedClass = SEED_CLASSES.find((c) => c.id === classId);
  const resolvedClassName = isCustomClass
    ? customClassName.trim()
    : selectedClass?.name || '1A';
  const resolvedClassId = isCustomClass
    ? `kelas_${
        customClassName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 50) || 'custom'
      }`
    : selectedClass?.id || 'kelas_1a';

  const defaultTaskText =
    role === 'admin'
      ? 'Bendahara / Admin Madrasah · Pengelola Keuangan & Rekap Tabungan'
      : `Wali Kelas ${resolvedClassName || '...'} · Pencatat Tabungan & Buku Mutasi Kelas ${resolvedClassName || '...'}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || name.trim().length < 2) {
      setErrorMsg('Nama lengkap wajib diisi minimal 2 huruf.');
      return;
    }
    if (role === 'wali_kelas' && isCustomClass && !customClassName.trim()) {
      setErrorMsg('Tuliskan nama kelas binaan yang Anda ampu.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitRegistration({
        name: name.trim(),
        email: (firebaseUser.email || '').trim().toLowerCase(),
        nip: nip.trim(),
        phone: phone.trim(),
        requestedRole: role,
        taskDescription: (customTask.trim() || defaultTaskText).slice(0, 200),
        assignedClassId: role === 'wali_kelas' ? resolvedClassId : '',
        assignedClassName:
          role === 'wali_kelas' ? resolvedClassName.slice(0, 60) : 'Semua Kelas',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan pendaftaran akun guru.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[#E1F5FE] text-[#004aad] shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Lengkapi Pendaftaran Akun Guru
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Akun <strong>{firebaseUser.email}</strong> sudah terhubung. Lengkapi data di bawah agar otomatis tersimpan di <strong>Manajemen Akun Guru, Wali Kelas & Tugasnya</strong> untuk diaktifkan oleh Admin.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap & Gelar *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                placeholder="Contoh: Ust. Ahmad Fauzi, S.Pd.I"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                No. HP / WhatsApp
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={30}
                placeholder="0812xxxxxxxx"
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NIP / NBM (Opsional)
              </label>
              <input
                type="text"
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                maxLength={50}
                placeholder="NBM. ..."
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Peran / Jabatan yang Diajukan *
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'admin' | 'wali_kelas')}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              >
                <option value="wali_kelas">Wali Kelas</option>
                <option value="admin">Admin / Bendahara Madrasah</option>
              </select>
            </div>

            {role === 'wali_kelas' && (
              <div className="sm:col-span-2 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Kelas Binaan *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setClassId(
                        isCustomClass
                          ? SEED_CLASSES[0]?.id || 'kelas_1a'
                          : '__custom__',
                      )
                    }
                    className="text-[11px] font-semibold text-[#004aad] hover:underline cursor-pointer"
                  >
                    {isCustomClass
                      ? 'Pilih dari daftar rombel'
                      : 'Tulis nama kelas sendiri'}
                  </button>
                </div>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                >
                  {SEED_CLASSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name} ({c.grade})
                    </option>
                  ))}
                  <option value="__custom__">Tulis nama kelas sendiri...</option>
                </select>
                {isCustomClass && (
                  <input
                    type="text"
                    value={customClassName}
                    onChange={(e) => setCustomClassName(e.target.value)}
                    maxLength={60}
                    placeholder="Contoh: 1C, 3 Tahfidz, 4 Sains"
                    className="w-full px-3 py-2 text-sm border border-[#004aad]/40 rounded-lg focus:outline-none focus:border-[#004aad]"
                    required
                  />
                )}
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                <Briefcase className="w-3.5 h-3.5 text-[#004aad]" />
                Catatan Tugas / Keterangan Jabatan
              </label>
              <input
                type="text"
                value={customTask}
                onChange={(e) => setCustomTask(e.target.value)}
                maxLength={200}
                placeholder={defaultTaskText}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {ROLE_DUTIES[role].summary}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {submitting ? 'Menyimpan...' : 'Kirim & Daftarkan Akun Guru'}
            </button>
            <button
              type="button"
              onClick={onEnterDemo}
              className="px-3.5 py-2 text-xs font-medium text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer"
            >
              Coba Mode Demo
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
