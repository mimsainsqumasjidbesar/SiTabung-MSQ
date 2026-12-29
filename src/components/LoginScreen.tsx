import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Shield,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  activeFirebaseProjectId,
  auth,
  FirebaseConnectionState,
  subscribeFirebaseConnectionState,
  testConnection,
} from '../lib/firebase';
import { DEFAULT_SETTINGS, ROLE_DUTIES, SEED_CLASSES } from '../data/seedData';
import { MadrasahSettings } from '../types';
import {
  PendingRegistrationDraft,
  registerPendingTeacherProfile,
  savePendingRegistrationDraft,
} from '../services/dataService';
import { BrandLogo } from './BrandLogo';

interface LoginScreenProps {
  onEnterDemo: (role: 'admin' | 'wali_kelas') => void;
  onRegisterDemo: (draft: PendingRegistrationDraft) => void;
  authNotice?: string | null;
  settings?: MadrasahSettings;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onEnterDemo,
  onRegisterDemo,
  authNotice,
  settings = DEFAULT_SETTINGS,
}) => {
  const displaySchoolName = settings.schoolName?.trim() || DEFAULT_SETTINGS.schoolName;
  const displaySupervisingBody = settings.supervisingBody?.trim() || '';
  const displayAcademicYear =
    settings.academicYear?.trim() || DEFAULT_SETTINGS.academicYear;
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regNip, setRegNip] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regRole, setRegRole] = useState<'admin' | 'wali_kelas'>('wali_kelas');
  const [regClassId, setRegClassId] = useState(SEED_CLASSES[0]?.id || 'kelas_1a');
  const [regCustomClassName, setRegCustomClassName] = useState('');
  const [regCustomTask, setRegCustomTask] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [firebaseState, setFirebaseState] = useState<FirebaseConnectionState>('checking');
  const [rechecking, setRechecking] = useState(false);

  useEffect(() => {
    return subscribeFirebaseConnectionState(setFirebaseState);
  }, []);

  const handleRecheckConnection = async () => {
    setRechecking(true);
    await testConnection();
    setRechecking(false);
  };

  const isCustomClass = regClassId === '__custom__';
  const selectedClass = SEED_CLASSES.find((c) => c.id === regClassId) || SEED_CLASSES[0];
  const resolvedClassName = isCustomClass
    ? regCustomClassName.trim()
    : selectedClass?.name || '1A';
  const resolvedClassId = isCustomClass
    ? `kelas_${
        regCustomClassName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 50) || 'custom'
      }`
    : selectedClass?.id || 'kelas_1a';
  const activeRoleDuty = ROLE_DUTIES[regRole];
  const defaultTaskText =
    regRole === 'admin'
      ? 'Bendahara / Admin Madrasah · Pengelola Keuangan & Rekap Tabungan'
      : `Wali Kelas ${resolvedClassName || '...'} · Pencatat Tabungan & Buku Mutasi Kelas ${resolvedClassName || '...'}`;

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Mohon masukkan email dan kata sandi akun Anda.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/configuration-not-found')) {
        setErrorMsg(
          `Firebase Authentication belum diaktifkan pada proyek "${activeFirebaseProjectId}". Buka Firebase Console -> Authentication -> klik "Get started", lalu aktifkan metode Google dan Email/Password.`,
        );
      } else if (msg.includes('auth/operation-not-allowed')) {
        setErrorMsg(
          'Login Email/Password belum diaktifkan di Firebase Console. Aktifkan di Authentication -> Sign-in method -> Email/Password, atau gunakan Masuk dengan Google / Mode Demo di bawah.',
        );
      } else if (
        msg.includes('auth/invalid-credential') ||
        msg.includes('auth/wrong-password') ||
        msg.includes('auth/user-not-found')
      ) {
        setErrorMsg('Email atau kata sandi tidak sesuai. Periksa kembali kredensial Anda.');
      } else if (msg.includes('auth/too-many-requests')) {
        setErrorMsg('Terlalu banyak percobaan login. Silakan tunggu beberapa menit.');
      } else {
        setErrorMsg(`Gagal masuk: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const buildRegistrationDraft = (): PendingRegistrationDraft | null => {
    if (!regName.trim() || regName.trim().length < 2) {
      setErrorMsg('Nama lengkap wajib diisi minimal 2 huruf.');
      return null;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email madrasah yang valid.');
      return null;
    }
    if (regRole === 'wali_kelas' && isCustomClass && !regCustomClassName.trim()) {
      setErrorMsg('Tuliskan nama kelas binaan yang Anda ampu.');
      return null;
    }
    return {
      name: regName.trim(),
      email: regEmail.trim().toLowerCase(),
      nip: regNip.trim(),
      phone: regPhone.trim(),
      requestedRole: regRole,
      taskDescription: (regCustomTask.trim() || defaultTaskText).slice(0, 200),
      assignedClassId: regRole === 'wali_kelas' ? resolvedClassId : '',
      assignedClassName:
        regRole === 'wali_kelas' ? resolvedClassName.slice(0, 60) : 'Semua Kelas',
    };
  };

  const handleFirebaseRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const draft = buildRegistrationDraft();
    if (!draft) return;

    if (regPassword.length < 6) {
      setErrorMsg('Kata sandi minimal 6 karakter.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      savePendingRegistrationDraft(draft);
      const cred = await createUserWithEmailAndPassword(auth, draft.email, regPassword);
      try {
        await updateProfile(cred.user, { displayName: draft.name });
      } catch {
        // non-fatal
      }
      // Immediately persist the pending profile into Firestore so Admin sees it right away
      await registerPendingTeacherProfile(cred.user.uid, draft);
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // handled on verification gate screen
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/configuration-not-found')) {
        setErrorMsg(
          `Firebase Authentication belum diaktifkan pada proyek "${activeFirebaseProjectId}". Buka Firebase Console -> Authentication -> Get started -> aktifkan Email/Password, atau gunakan Mode Simulasi di bawah.`,
        );
      } else if (msg.includes('auth/operation-not-allowed')) {
        setErrorMsg(
          'Pendaftaran Email/Password belum diaktifkan di Firebase Console. Aktifkan di Authentication -> Sign-in method -> Email/Password, atau gunakan tombol "Daftar & Uji di Mode Simulasi" di bawah.',
        );
      } else if (msg.includes('auth/email-already-in-use')) {
        setErrorMsg('Email ini sudah terdaftar. Silakan masuk melalui tab Masuk Akun.');
      } else {
        setErrorMsg(`Gagal mendaftarkan akun: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoRegister = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const draft = buildRegistrationDraft();
    if (!draft) return;
    onRegisterDemo(draft);
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const currentHost =
        typeof window !== 'undefined' ? window.location.hostname : 'domain-aplikasi';
      if (msg.includes('auth/configuration-not-found')) {
        setErrorMsg(
          `Firebase Authentication belum diaktifkan pada proyek "${activeFirebaseProjectId}". Buka Firebase Console -> Authentication -> Get started -> aktifkan Google Sign-In.`,
        );
      } else if (msg.includes('auth/unauthorized-domain')) {
        setErrorMsg(
          `Domain "${currentHost}" belum masuk ke daftar Authorized domains di Firebase Console. Buka Authentication -> Settings -> Authorized domains -> Add domain, lalu tambahkan "${currentHost}".`,
        );
      } else if (msg.includes('auth/operation-not-allowed')) {
        setErrorMsg(
          `Provider Login Google belum diaktifkan di Firebase Console "${activeFirebaseProjectId}". Buka Authentication -> Sign-in method -> Add new provider -> aktifkan Google.`,
        );
      } else if (msg.includes('auth/popup-blocked')) {
        setErrorMsg(
          'Jendela popup login Google diblokir oleh browser. Izinkan popup untuk situs ini di bilah alamat browser, lalu coba lagi.',
        );
      } else if (!msg.includes('auth/popup-closed-by-user')) {
        setErrorMsg(`Gagal masuk dengan Google: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!email.trim()) {
      setErrorMsg('Masukkan alamat email Anda terlebih dahulu untuk mengirim tautan reset password.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccessMsg(
        `Tautan reset kata sandi telah dikirim ke ${email.trim()}. Silakan periksa kotak masuk atau folder spam.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(`Gagal mengirim tautan reset: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Institutional Brand Column */}
      <div className="lg:w-[44%] bg-[#004aad] text-white p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-4">
            <BrandLogo
              logoUrl={settings.logoUrl}
              schoolName={displaySchoolName}
              className="w-14 h-14 bg-white p-1 rounded-xl"
            />
            <div>
              <p className="text-xs font-medium tracking-wider text-[#E1F5FE] uppercase">
                {displaySupervisingBody || 'Sistem Keuangan Madrasah'}
              </p>
              <h1 className="text-xl font-bold tracking-tight text-white">
                SiTabung MSQ
              </h1>
            </div>
          </div>

          <div className="mt-10 max-w-md">
            <h2 className="text-3xl lg:text-4xl font-bold leading-tight text-balance">
              Aplikasi Tabungan Siswa {displaySchoolName}
            </h2>
            <p className="mt-4 text-sm lg:text-base text-blue-100 leading-relaxed">
              Pencatatan setoran dan penarikan tabungan siswa secara akurat, buku mutasi
              kronologis per siswa, rekapitulasi lima dimensi, serta sinkronisasi Google Sheets.
            </p>
          </div>

          <div className="mt-10 space-y-4 max-w-md border-t border-white/15 pt-8">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#FF8C00] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Pendaftaran Akun & Pembagian Tugas Jelas
                </p>
                <p className="text-xs text-blue-100/90 mt-0.5">
                  Guru dapat mendaftar sebagai Wali Kelas (terbatas per rombel) atau mengajukan akses Bendahara dengan uraian tugas terstruktur.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#FF8C00] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Transaksi Atomik & Audit Terjaga
                </p>
                <p className="text-xs text-blue-100/90 mt-0.5">
                  Saldo siswa diperbarui otomatis melalui Cloud Firestore Transaction dengan proteksi saldo minus.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#FF8C00] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Cetak Kop Madrasah & Backup Google Sheets
                </p>
                <p className="text-xs text-blue-100/90 mt-0.5">
                  Siap cetak buku mutasi dan rekap ber-Kop Madrasah serta ekspor Excel (.xlsx).
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/15 text-xs text-blue-100/80 flex flex-wrap items-center gap-2">
          <span>{displaySchoolName}</span>
          <span aria-hidden="true">·</span>
          <span>Tahun Ajaran {displayAcademicYear}</span>
        </div>
      </div>

      {/* Right Authentication, Registration & Quick Demo Column */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-12 overflow-y-auto">
        <div className="w-full max-w-lg space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
            {/* Segmented Switcher: Masuk Akun | Daftar Akun */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  authTab === 'login'
                    ? 'bg-white text-[#004aad] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Masuk Akun
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`py-2 px-3 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  authTab === 'register'
                    ? 'bg-white text-[#004aad] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            {firebaseState === 'unconfigured' && (
              <div className="mb-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Aktivasi Firebase Console untuk proyek &ldquo;{activeFirebaseProjectId}&rdquo; diperlukan
                    </p>
                    <p className="text-amber-900 mt-0.5 leading-relaxed">
                      Kredensial Web App sudah terhubung, tetapi layanan database Firestore &amp; Authentication di Firebase Console belum diaktifkan:
                    </p>
                    <ol className="list-decimal pl-4 mt-1.5 space-y-0.5 text-amber-900">
                      <li>Buka <strong>Firestore Database → Create database</strong> (mode Production) lalu Publish isi file <code>firestore.rules</code>.</li>
                      <li>Buka <strong>Authentication → Get started</strong> lalu aktifkan <strong>Google</strong> &amp; <strong>Email/Password</strong>.</li>
                    </ol>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-amber-800">
                    Sementara itu Anda tetap bisa langsung mencoba lewat Mode Simulasi di bawah.
                  </span>
                  <button
                    type="button"
                    onClick={handleRecheckConnection}
                    disabled={rechecking}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${rechecking ? 'animate-spin' : ''}`} />
                    Cek Ulang
                  </button>
                </div>
              </div>
            )}

            {authNotice && (
              <div className="mb-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                {authNotice}
              </div>
            )}

            {errorMsg && (
              <div className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed">
                {successMsg}
              </div>
            )}

            {authTab === 'login' ? (
              <>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Masuk ke SiTabung MSQ
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Gunakan akun Bendahara atau Wali Kelas yang telah aktif.
                  </p>
                </div>

                <form onSubmit={handleEmailLogin} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Alamat Email Madrasah
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@mimsainsqu.sch.id"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
                        autoComplete="email"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Kata Sandi
                      </label>
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-xs font-medium text-[#004aad] hover:underline cursor-pointer"
                      >
                        Lupa kata sandi?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPass ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#004aad]/20 focus:border-[#004aad]"
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        aria-label="Tampilkan atau sembunyikan kata sandi"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {loading ? 'Memproses...' : 'Masuk dengan Email'}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3">
                  <div className="flex-1 h-px bg-slate-200" />
                  <span className="text-xs text-slate-500">atau</span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  Masuk dengan Akun Google
                </button>
              </>
            ) : (
              /* Pendaftaran Akun Beserta Tugasnya */
              <>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Pendaftaran Akun & Tugas Petugas
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Lengkapi biodata, pilih peran jabatan, kelas binaan, serta tinjau tugas pokok Anda.
                  </p>
                </div>

                <form onSubmit={handleFirebaseRegister} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Lengkap & Gelar *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="Contoh: Ustadz Ahmad Ridwan, S.Pd"
                          className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Madrasah *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="guru@mimsainsqu.sch.id"
                          className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        No. HP / WhatsApp
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="w-full pl-9 pr-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        NIP / NBM (Opsional)
                      </label>
                      <input
                        type="text"
                        value={regNip}
                        onChange={(e) => setRegNip(e.target.value)}
                        placeholder="NBM. ..."
                        className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Peran / Jabatan *
                      </label>
                      <select
                        value={regRole}
                        onChange={(e) =>
                          setRegRole(e.target.value as 'admin' | 'wali_kelas')
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                      >
                        <option value="wali_kelas">Wali Kelas</option>
                        <option value="admin">Admin / Bendahara Madrasah</option>
                      </select>
                    </div>

                    {regRole === 'wali_kelas' && (
                      <div className="sm:col-span-2 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-semibold text-slate-700">
                            Kelas Binaan yang Diampu *
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              if (isCustomClass) {
                                setRegClassId(SEED_CLASSES[0]?.id || 'kelas_1a');
                              } else {
                                setRegClassId('__custom__');
                              }
                            }}
                            className="text-[11px] font-semibold text-[#004aad] hover:underline cursor-pointer"
                          >
                            {isCustomClass ? 'Pilih dari daftar rombel' : 'Tulis nama kelas sendiri'}
                          </button>
                        </div>
                        <select
                          value={regClassId}
                          onChange={(e) => setRegClassId(e.target.value)}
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
                            value={regCustomClassName}
                            onChange={(e) => setRegCustomClassName(e.target.value)}
                            maxLength={60}
                            placeholder="Ketik kelas yang diampu, contoh: 1C, 3 Tahfidz, 4 Sains"
                            className="w-full px-3 py-2 text-sm bg-white border border-[#004aad]/40 rounded-lg focus:outline-none focus:border-[#004aad]"
                            required
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Tugas Pokok & Wewenang Card */}
                  <div className="p-4 rounded-lg bg-[#E1F5FE]/60 border border-[#004aad]/15 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#004aad]">
                      <Briefcase className="w-4 h-4 shrink-0" />
                      <span>Rincian Tugas: {activeRoleDuty.title}</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {activeRoleDuty.duties.map((duty, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono-num font-semibold text-[#004aad]">
                            0{i + 1}.
                          </span>
                          <span>{duty}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-1">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Catatan Tugas / Keterangan Jabatan Anda
                      </label>
                      <input
                        type="text"
                        value={regCustomTask}
                        onChange={(e) => setRegCustomTask(e.target.value)}
                        placeholder={defaultTaskText}
                        maxLength={200}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-[#004aad]/25 rounded-md focus:outline-none focus:border-[#004aad]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kata Sandi (Min. 6 karakter) *
                      </label>
                      <input
                        type="password"
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Konfirmasi Kata Sandi *
                      </label>
                      <input
                        type="password"
                        minLength={6}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      {loading ? 'Mendaftarkan...' : 'Daftarkan Akun Firebase'}
                    </button>

                    <button
                      type="button"
                      onClick={handleDemoRegister}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                    >
                      Daftar & Uji Langsung di Mode Simulasi
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Untuk akun Firebase Live, data pendaftar otomatis masuk ke antrean <strong>Manajemen Akun Guru, Wali Kelas & Tugasnya</strong> agar dapat ditinjau & diaktifkan Admin. Pendaftar juga wajib memverifikasi email sebelum dapat mengakses data siswa.
                  </p>
                </form>
              </>
            )}

            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowSetupGuide(!showSetupGuide)}
                className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-[#004aad] cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Panduan aktivasi Email/Password di Firebase Console
              </button>
              {showSetupGuide && (
                <div className="mt-2.5 p-3 rounded-lg bg-[#E1F5FE]/60 border border-[#004aad]/15 text-xs text-slate-700 space-y-1.5">
                  <p className="font-semibold text-[#004aad]">
                    Mengaktifkan Login & Pendaftaran Email/Password:
                  </p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>Buka Firebase Console proyek Anda.</li>
                    <li>Pilih menu <strong>Authentication</strong> lalu tab <strong>Sign-in method</strong>.</li>
                    <li>Klik <strong>Add new provider</strong> dan aktifkan <strong>Email/Password</strong>.</li>
                    <li>Masuk pertama kali sebagai Admin (email utama madrasah) untuk menyetujui pendaftar baru.</li>
                  </ol>
                </div>
              )}
            </div>
          </div>

          {/* Demo / Seed Mode Panel */}
          <div className="bg-[#E1F5FE]/60 border border-[#004aad]/20 rounded-xl p-5">
            <div>
              <h3 className="text-sm font-bold text-[#004aad]">
                Mode Uji Coba (Data Simulasi Lokal)
              </h3>
              <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                Uji seluruh fitur transaksi, 5 jenis rekapitulasi, persetujuan pendaftaran guru, import Excel, dan cetak Kop Madrasah langsung tanpa login Firebase.
              </p>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onEnterDemo('admin')}
                className="inline-flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <Shield className="w-3.5 h-3.5 text-[#FF8C00]" />
                  Demo Admin / Bendahara
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => onEnterDemo('wali_kelas')}
                className="inline-flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[#004aad] bg-white border border-[#004aad]/30 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <Users className="w-3.5 h-3.5" />
                  Demo Wali Kelas 1A
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
