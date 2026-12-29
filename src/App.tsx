import React, { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { AlertCircle, MailCheck, RefreshCw } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  AppMode,
  BankDeposit,
  ClassRoom,
  MadrasahSettings,
  NavSection,
  RecapTab,
  SavingsTransaction,
  Student,
  TransactionType,
  UserProfile,
} from './types';
import { DEFAULT_SETTINGS, SEED_USERS } from './data/seedData';
import {
  BankDepositInput,
  bulkImportStudents,
  bulkImportTeachers,
  cancelBankDeposit,
  cancelSavingsTransaction,
  clearPendingRegistrationDraft,
  createOrUpdateTeacher,
  deleteTeacherProfile,
  fetchWorkspaceData,
  getPendingRegistrationDraft,
  ImportedStudentRow,
  ImportedTeacherRow,
  loadCachedBranding,
  PendingRegistrationDraft,
  recordBankDeposit,
  recordSavingsTransaction,
  registerDemoAccount,
  registerPendingTeacherProfile,
  removeClassRoom,
  removeStudent,
  resetDemoState,
  saveCachedBranding,
  saveMadrasahSettings,
  saveStudent,
  seedInitialDataToFirestore,
  upsertClassRoom,
} from './services/dataService';
import { parseFirestoreErrorMessage } from './utils/formatters';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { CompleteRegistrationCard } from './components/CompleteRegistrationCard';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { BankDepositsView } from './components/BankDepositsView';
import { RecapsView } from './components/RecapsView';
import { StudentsView } from './components/StudentsView';
import { TeachersView } from './components/TeachersView';
import { SettingsView } from './components/SettingsView';
import { GasIntegrationView } from './components/GasIntegrationView';
import { getGasConfig, syncSnapshotToGas } from './services/gasService';
import { PrintPayload, PrintPreviewModal } from './components/PrintPreviewModal';

const BOOTSTRAP_ADMIN_EMAIL = 'mimsainsqumasjidbesar@gmail.com';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [mode, setMode] = useState<AppMode>('firebase');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [unregisteredUser, setUnregisteredUser] = useState(false);
  const [pendingApprovalProfile, setPendingApprovalProfile] = useState<UserProfile | null>(null);

  // Workspace Data
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [settings, setSettings] = useState<MadrasahSettings>(() => {
    const cached = loadCachedBranding();
    return {
      ...DEFAULT_SETTINGS,
      ...(cached.supervisingBody !== undefined
        ? { supervisingBody: cached.supervisingBody }
        : {}),
      ...(cached.schoolName ? { schoolName: cached.schoolName } : {}),
      ...(cached.academicYear ? { academicYear: cached.academicYear } : {}),
      ...(cached.logoUrl ? { logoUrl: cached.logoUrl } : {}),
    };
  });
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [transactions, setTransactions] = useState<SavingsTransaction[]>([]);
  const [bankDeposits, setBankDeposits] = useState<BankDeposit[]>([]);
  const [bankDepositsPermissionDenied, setBankDepositsPermissionDenied] = useState(false);

  // Keep browser tab title synchronized with saved madrasah name
  useEffect(() => {
    const name = settings.schoolName?.trim() || DEFAULT_SETTINGS.schoolName;
    document.title = `SiTabung MSQ — Aplikasi Tabungan Siswa ${name}`;
  }, [settings.schoolName]);

  // Navigation & Modals
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [recapTab, setRecapTab] = useState<RecapTab>('overall');
  const [selectedLedgerStudentId, setSelectedLedgerStudentId] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<TransactionType>('deposit');
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const refreshData = useCallback(
    async (activeMode: AppMode, userProfile: UserProfile) => {
      setLoadingData(true);
      setDataError(null);
      try {
        const res = await fetchWorkspaceData(activeMode, userProfile);
        setSettings(res.settings);
        saveCachedBranding(res.settings);
        setClasses(res.classes);
        setUsers(res.users);
        setStudents(res.students);
        setTransactions(res.transactions);
        setBankDeposits(res.bankDeposits || []);
        setBankDepositsPermissionDenied(Boolean(res.bankDepositsPermissionDenied));
        if (res.students.length > 0) {
          setSelectedLedgerStudentId((prev) =>
            prev && res.students.some((s) => s.id === prev) ? prev : res.students[0].id,
          );
        }
      } catch (err) {
        setDataError(parseFirestoreErrorMessage(err));
      } finally {
        setLoadingData(false);
      }
    },
    [],
  );

  const handleSyncToSheets = useCallback(async () => {
    const config = getGasConfig();
    if (!config.webAppUrl.trim()) {
      showToast('URL Google Apps Script belum dikonfigurasi. Hubungi Admin/Bendahara.');
      return;
    }
    try {
      const res = await syncSnapshotToGas(config, 'sync_snapshot', {
        settings,
        classes,
        students,
        transactions,
      });
      if (res.ok) {
        showToast(res.message || 'Data berhasil disinkronkan ke Google Sheets!');
      } else {
        showToast(`Gagal sinkronisasi: ${res.message}`);
      }
    } catch (err) {
      showToast(`Gagal sinkronisasi: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [settings, classes, students, transactions, showToast]);

  // Firebase Auth Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setNeedsVerification(false);
      setUnregisteredUser(false);
      setPendingApprovalProfile(null);
      setAuthNotice(null);

      if (!fbUser) {
        setMode((prevMode) => {
          if (prevMode === 'demo') return 'demo';
          setCurrentUser(null);
          return 'firebase';
        });
        setAuthReady(true);
        return;
      }

      if (!fbUser.emailVerified) {
        // Persist registration draft immediately into Firestore so Admin sees the account
        // in "Manajemen Akun Guru, Wali Kelas & Tugasnya" even before email verification
        const draft = getPendingRegistrationDraft(fbUser.email);
        if (draft) {
          try {
            const savedProfile = await registerPendingTeacherProfile(fbUser.uid, draft);
            setPendingApprovalProfile(savedProfile);
          } catch {
            // Non-fatal here; will retry on login after verification
          }
        } else {
          try {
            const existingSnap = await getDoc(doc(db, 'users', fbUser.uid));
            if (existingSnap.exists()) {
              const d = existingSnap.data();
              setPendingApprovalProfile({
                uid: fbUser.uid,
                name: String(d.name || fbUser.displayName || 'Petugas MSQ'),
                email: String(d.email || fbUser.email || ''),
                nip: String(d.nip || ''),
                phone: String(d.phone || ''),
                role: d.role === 'admin' ? 'admin' : 'wali_kelas',
                requestedRole: d.requestedRole === 'admin' ? 'admin' : 'wali_kelas',
                taskDescription: String(d.taskDescription || ''),
                assignedClassId: String(d.assignedClassId || ''),
                assignedClassName: String(d.assignedClassName || ''),
                isActive: Boolean(d.isActive),
              });
            }
          } catch {
            // Non-fatal
          }
        }
        setMode('firebase');
        setNeedsVerification(true);
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const d = snap.data();
          const profile: UserProfile = {
            uid: fbUser.uid,
            name: String(d.name || fbUser.displayName || 'Petugas MSQ'),
            email: String(d.email || fbUser.email || ''),
            nip: String(d.nip || ''),
            phone: String(d.phone || ''),
            role: d.role === 'admin' ? 'admin' : 'wali_kelas',
            requestedRole: d.requestedRole === 'admin' ? 'admin' : 'wali_kelas',
            taskDescription: String(d.taskDescription || ''),
            assignedClassId: String(d.assignedClassId || ''),
            assignedClassName: String(d.assignedClassName || ''),
            isActive: Boolean(d.isActive),
          };
          if (!profile.isActive) {
            setMode('firebase');
            setPendingApprovalProfile(profile);
            setCurrentUser(null);
            setAuthReady(true);
            return;
          }
          setMode('firebase');
          setCurrentUser(profile);
          setAuthReady(true);
          void refreshData('firebase', profile);
        } else if (
          fbUser.email &&
          fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
        ) {
          // Bootstrap primary Admin profile
          const adminProfile: UserProfile = {
            uid: fbUser.uid,
            name: fbUser.displayName || 'Bendahara Utama MSQ',
            email: fbUser.email,
            nip: '',
            phone: '',
            role: 'admin',
            requestedRole: 'admin',
            taskDescription: 'Bendahara Utama Madrasah · Verifikator Mutasi, Kop Cetak & Backup Sheets',
            assignedClassId: '',
            assignedClassName: 'Semua Kelas',
            isActive: true,
          };
          try {
            await setDoc(userRef, {
              ...adminProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (writeErr) {
            handleFirestoreError(writeErr, OperationType.CREATE, `users/${fbUser.uid}`);
          }
          clearPendingRegistrationDraft();
          setMode('firebase');
          setCurrentUser(adminProfile);
          setAuthReady(true);
          void refreshData('firebase', adminProfile);
        } else {
          // Check if user registered with a pending draft (e.g. from another step)
          const draft = getPendingRegistrationDraft(fbUser.email);
          if (draft) {
            try {
              const pendingDoc = await registerPendingTeacherProfile(fbUser.uid, draft);
              setMode('firebase');
              setPendingApprovalProfile(pendingDoc);
              setCurrentUser(null);
              setAuthReady(true);
              return;
            } catch {
              // handled below
            }
          }
          setMode('firebase');
          setUnregisteredUser(true);
          setCurrentUser(null);
          setAuthReady(true);
        }
      } catch (err) {
        setAuthNotice(parseFirestoreErrorMessage(err));
        setCurrentUser(null);
        setAuthReady(true);
      }
    });
    return unsub;
  }, [refreshData]);

  // Demo Mode Handler
  const handleEnterDemo = (role: 'admin' | 'wali_kelas') => {
    const demoUser =
      role === 'admin'
        ? SEED_USERS.find((u) => u.role === 'admin')!
        : SEED_USERS.find((u) => u.uid === 'demo_wali_1a')!;
    setMode('demo');
    setCurrentUser(demoUser);
    setActiveSection('dashboard');
    setAuthNotice(null);
    void refreshData('demo', demoUser);
  };

  const handleRegisterDemo = (draft: PendingRegistrationDraft) => {
    const createdUser = registerDemoAccount(draft);
    setMode('demo');
    setCurrentUser(createdUser);
    setActiveSection('dashboard');
    setAuthNotice(null);
    void refreshData('demo', createdUser);
    showToast(
      `Akun ${createdUser.name} berhasil didaftarkan sebagai ${
        createdUser.role === 'admin'
          ? 'Admin / Bendahara'
          : `Wali Kelas ${createdUser.assignedClassName}`
      }.`,
    );
  };

  const handleSwitchDemoRole = () => {
    if (mode !== 'demo' || !currentUser) return;
    handleEnterDemo(currentUser.role === 'admin' ? 'wali_kelas' : 'admin');
  };

  const handleLogout = async () => {
    if (mode === 'firebase' && firebaseUser) {
      await signOut(auth);
    }
    setMode('firebase');
    setCurrentUser(null);
    setActiveSection('dashboard');
  };

  const handleNavigate = (section: NavSection, tab?: RecapTab) => {
    setActiveSection(section);
    if (tab) setRecapTab(tab);
  };

  const handleOpenStudentLedger = (studentId: string) => {
    setSelectedLedgerStudentId(studentId);
    setRecapTab('student_ledger');
    setActiveSection('recaps');
  };

  // Boot Loading Gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#004aad] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-600">
            Menyiapkan SiTabung MSQ...
          </p>
        </div>
      </div>
    );
  }

  // Unverified Email Prompt (Firebase Security Requirement)
  if (firebaseUser && needsVerification) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-[#E1F5FE] text-[#004aad] shrink-0">
              <MailCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Verifikasi Email Diperlukan
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Akun <strong>{firebaseUser.email}</strong> belum terverifikasi. Demi keamanan transaksi keuangan madrasah, silakan klik tautan verifikasi di kotak masuk email Anda.
              </p>
              {pendingApprovalProfile && (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mt-2.5 leading-relaxed">
                  Data pendaftaran Anda sebagai{' '}
                  <strong>
                    {(pendingApprovalProfile.requestedRole || pendingApprovalProfile.role) ===
                    'admin'
                      ? 'Admin / Bendahara'
                      : `Wali Kelas ${pendingApprovalProfile.assignedClassName || '-'}`}
                  </strong>{' '}
                  sudah otomatis tercatat di antrean <strong>Manajemen Akun Guru, Wali Kelas & Tugasnya</strong>.
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                await sendEmailVerification(firebaseUser);
                showToast('Email verifikasi telah dikirim ulang.');
              }}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
            >
              Kirim Ulang Verifikasi
            </button>
            <button
              type="button"
              onClick={async () => {
                await firebaseUser.reload();
                window.location.reload();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sudah Verifikasi
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Pending Admin Approval Screen
  if (firebaseUser && pendingApprovalProfile) {
    const reqRole = pendingApprovalProfile.requestedRole || pendingApprovalProfile.role;
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-[#E1F5FE] text-[#004aad] shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pendaftaran Menunggu Persetujuan Admin
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Akun <strong>{pendingApprovalProfile.name}</strong> ({pendingApprovalProfile.email}) sudah terverifikasi dan tercatat di antrean aktivasi Admin / Bendahara Madrasah.
              </p>
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
            <p>
              <span className="text-slate-500">Peran Diajukan:</span>{' '}
              <strong className="text-[#004aad]">
                {reqRole === 'admin'
                  ? 'Admin / Bendahara Madrasah'
                  : `Wali Kelas ${pendingApprovalProfile.assignedClassName || '-'}`}
              </strong>
            </p>
            <p>
              <span className="text-slate-500">Uraian Tugas:</span>{' '}
              <span className="text-slate-800">{pendingApprovalProfile.taskDescription || '-'}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Periksa Status Aktivasi
            </button>
            <button
              type="button"
              onClick={() => handleEnterDemo('wali_kelas')}
              className="px-3.5 py-2 text-xs font-medium text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer"
            >
              Coba Mode Demo
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Unregistered Firebase User Prompt — allow completing teacher registration directly
  if (firebaseUser && unregisteredUser) {
    return (
      <CompleteRegistrationCard
        firebaseUser={firebaseUser}
        onSubmitRegistration={async (draft) => {
          const saved = await registerPendingTeacherProfile(firebaseUser.uid, draft);
          setUnregisteredUser(false);
          setPendingApprovalProfile(saved);
          showToast(
            'Pendaftaran berhasil dikirim ke Manajemen Akun Guru, Wali Kelas & Tugasnya.',
          );
        }}
        onEnterDemo={() => handleEnterDemo('admin')}
        onLogout={handleLogout}
      />
    );
  }

  // Login Gate
  if (!currentUser) {
    return (
      <LoginScreen
        onEnterDemo={handleEnterDemo}
        onRegisterDemo={handleRegisterDemo}
        authNotice={authNotice}
        settings={settings}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => setActiveSection(sec)}
        currentUser={currentUser}
        settings={settings}
        mode={mode}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSwitchDemoRole={mode === 'demo' ? handleSwitchDemoRole : undefined}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <TopBar
          activeSection={activeSection}
          settings={settings}
          currentUser={currentUser}
          mode={mode}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenQuickTransaction={() => {
            setTxModalType('deposit');
            setTxModalOpen(true);
          }}
          onLogout={handleLogout}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6 no-print">
          {toastMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {toastMsg}
            </div>
          )}

          {dataError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-4">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => void refreshData(mode, currentUser)}
                className="px-3 py-1.5 font-semibold bg-white border border-red-200 rounded-lg hover:bg-red-100 shrink-0 cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {loadingData && students.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  currentUser={currentUser}
                  settings={settings}
                  classes={classes}
                  students={students}
                  transactions={transactions}
                  onOpenTransactionModal={(type) => {
                    setTxModalType(type);
                    setTxModalOpen(true);
                  }}
                  onNavigate={handleNavigate}
                  onOpenStudentLedger={handleOpenStudentLedger}
                />
              )}

              {activeSection === 'transactions' && (
                <TransactionsView
                  transactions={transactions}
                  classes={classes}
                  currentUser={currentUser}
                  onOpenModal={(type) => {
                    setTxModalType(type);
                    setTxModalOpen(true);
                  }}
                  onCancelTransaction={async (txId, reason) => {
                    await cancelSavingsTransaction(mode, currentUser, txId, reason);
                    await refreshData(mode, currentUser);
                    showToast('Transaksi dibatalkan dan saldo siswa telah dikoreksi.');
                  }}
                  onOpenStudentLedger={handleOpenStudentLedger}
                  onSyncToSheets={handleSyncToSheets}
                />
              )}

              {activeSection === 'bank_deposits' && (
                <BankDepositsView
                  currentUser={currentUser}
                  classes={classes}
                  students={students}
                  bankDeposits={bankDeposits}
                  permissionDenied={bankDepositsPermissionDenied}
                  onRefresh={async () => {
                    await refreshData(mode, currentUser);
                  }}
                  onRecordBankDeposit={async (input: BankDepositInput) => {
                    await recordBankDeposit(mode, currentUser, input);
                    await refreshData(mode, currentUser);
                    showToast(
                      'Setoran ke bank/pihak ketiga tercatat (saldo Tabungan Utama tidak berubah).',
                    );
                  }}
                  onCancelBankDeposit={async (depositId, reason) => {
                    await cancelBankDeposit(mode, currentUser, depositId, reason);
                    await refreshData(mode, currentUser);
                    showToast(
                      'Catatan setoran dibatalkan (saldo Tabungan Utama tetap utuh).',
                    );
                  }}
                  onOpenPrint={setPrintPayload}
                />
              )}

              {activeSection === 'recaps' && (
                <RecapsView
                  activeTab={recapTab}
                  onChangeTab={setRecapTab}
                  classes={classes}
                  students={students}
                  transactions={transactions}
                  bankDeposits={bankDeposits}
                  selectedStudentId={selectedLedgerStudentId}
                  onSelectStudentId={setSelectedLedgerStudentId}
                  onOpenPrint={setPrintPayload}
                  currentUser={currentUser}
                  onCancelTransaction={async (txId, reason) => {
                    await cancelSavingsTransaction(mode, currentUser, txId, reason);
                    await refreshData(mode, currentUser);
                    showToast('Transaksi dibatalkan dan saldo siswa telah dikoreksi.');
                  }}
                />
              )}

              {activeSection === 'students' && (
                <StudentsView
                  students={students}
                  classes={classes}
                  currentUser={currentUser}
                  onSaveStudent={async (payload, isNew) => {
                    await saveStudent(mode, currentUser, payload, isNew);
                    await refreshData(mode, currentUser);
                    showToast(
                      isNew
                        ? 'Siswa baru berhasil ditambahkan.'
                        : 'Data siswa berhasil diperbarui.',
                    );
                  }}
                  onDeleteStudent={async (studentId) => {
                    await removeStudent(mode, studentId);
                    await refreshData(mode, currentUser);
                    showToast('Data siswa berhasil dihapus.');
                  }}
                  onBulkImport={async (rows: ImportedStudentRow[]) => {
                    const count = await bulkImportStudents(
                      mode,
                      currentUser,
                      rows,
                      classes,
                      settings.academicYear,
                    );
                    await refreshData(mode, currentUser);
                    return count;
                  }}
                  onOpenStudentLedger={handleOpenStudentLedger}
                />
              )}

              {activeSection === 'teachers' && currentUser.role === 'admin' && (
                <TeachersView
                  mode={mode}
                  users={users}
                  classes={classes}
                  currentUser={currentUser}
                  settings={settings}
                  onSaveTeacher={async (payload, isNew) => {
                    await createOrUpdateTeacher(mode, payload, isNew);
                    await refreshData(mode, currentUser);
                  }}
                  onDeleteTeacher={async (uid) => {
                    await deleteTeacherProfile(mode, uid);
                    await refreshData(mode, currentUser);
                    showToast('Profil guru berhasil dihapus.');
                  }}
                  onSaveClass={async (cls, isNew) => {
                    await upsertClassRoom(mode, cls, isNew);
                    await refreshData(mode, currentUser);
                    showToast('Data rombel kelas berhasil disimpan.');
                  }}
                  onDeleteClass={async (classId) => {
                    await removeClassRoom(mode, classId);
                    await refreshData(mode, currentUser);
                    showToast('Kelas berhasil dihapus.');
                  }}
                  onBulkImport={async (rows: ImportedTeacherRow[]) => {
                    const count = await bulkImportTeachers(
                      mode,
                      currentUser,
                      rows,
                      classes,
                      settings.academicYear,
                    );
                    await refreshData(mode, currentUser);
                    return count;
                  }}
                  onRefresh={async () => {
                    await refreshData(mode, currentUser);
                  }}
                />
              )}

              {activeSection === 'settings' && currentUser.role === 'admin' && (
                <SettingsView
                  mode={mode}
                  settings={settings}
                  onSaveSettings={async (next) => {
                    await saveMadrasahSettings(mode, currentUser, next);
                    const normalized: MadrasahSettings = {
                      ...next,
                      supervisingBody: (next.supervisingBody ?? '').trim(),
                      schoolName: next.schoolName.trim(),
                      nsm: next.nsm.trim(),
                      npsn: next.npsn.trim(),
                      address: next.address.trim(),
                      academicYear: next.academicYear.trim(),
                      principalName: next.principalName.trim(),
                      principalNip: (next.principalNip || '').trim(),
                      treasurerName: next.treasurerName.trim(),
                      treasurerNip: (next.treasurerNip || '').trim(),
                      logoUrl: (next.logoUrl || '').slice(0, 150000),
                      updatedAt: new Date().toISOString(),
                      updatedBy: currentUser.uid,
                    };
                    setSettings(normalized);
                    saveCachedBranding(normalized);
                    showToast('Pengaturan madrasah berhasil disimpan dan diperbarui.');
                    await refreshData(mode, currentUser);
                  }}
                  onSeedFirestore={
                    mode === 'firebase'
                      ? async () => {
                          await seedInitialDataToFirestore(currentUser);
                          await refreshData('firebase', currentUser);
                        }
                      : undefined
                  }
                  onResetDemo={
                    mode === 'demo'
                      ? () => {
                          resetDemoState();
                          void refreshData('demo', currentUser);
                          showToast('Data simulasi lokal dikembalikan ke kondisi awal.');
                        }
                      : undefined
                  }
                />
              )}

              {activeSection === 'gas_integration' && (
                <GasIntegrationView
                  currentUser={currentUser}
                  settings={settings}
                  classes={classes}
                  students={students}
                  transactions={transactions}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Transaction Modal */}
      {txModalOpen && (
        <TransactionModal
          isOpen={txModalOpen}
          initialType={txModalType}
          students={students}
          currentUser={currentUser}
          onClose={() => setTxModalOpen(false)}
          onSubmit={async (payload) => {
            await recordSavingsTransaction(mode, currentUser, payload);
            await refreshData(mode, currentUser);
            showToast(
              payload.type === 'deposit'
                ? 'Setoran tabungan berhasil dicatat.'
                : 'Penarikan tabungan berhasil dicatat.',
            );
          }}
        />
      )}

      {/* Printable Kop Madrasah Overlay */}
      <PrintPreviewModal
        payload={printPayload}
        settings={settings}
        currentUser={currentUser}
        onClose={() => setPrintPayload(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
