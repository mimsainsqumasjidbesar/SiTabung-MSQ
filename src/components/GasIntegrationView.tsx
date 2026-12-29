import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  FileCode2,
  HardDriveDownload,
  Info,
  Wifi,
} from 'lucide-react';
import {
  ClassRoom,
  GasConfig,
  GasSyncResult,
  MadrasahSettings,
  SavingsTransaction,
  Student,
  UserProfile,
} from '../types';
import {
  GAS_CODE_GS,
  getGasConfig,
  saveGasConfig,
  syncSnapshotToGas,
  testGasEndpoint,
} from '../services/gasService';
import { activeFirebaseProjectId, activeFirestoreDatabaseId } from '../lib/firebase';
import { formatRupiah } from '../utils/formatters';

interface GasIntegrationViewProps {
  currentUser: UserProfile;
  settings: MadrasahSettings;
  classes: ClassRoom[];
  students: Student[];
  transactions: SavingsTransaction[];
}

export const GasIntegrationView: React.FC<GasIntegrationViewProps> = ({
  currentUser,
  settings,
  classes,
  students,
  transactions,
}) => {
  const [config, setConfig] = useState<GasConfig>(() => getGasConfig());
  const [busy, setBusy] = useState(false);
  const [syncResult, setSyncResult] = useState<GasSyncResult | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const isAdmin = currentUser.role === 'admin';
  const totalBalance = students.reduce((acc, s) => acc + s.balance, 0);

  const handleSaveConfig = () => {
    saveGasConfig(config);
    setSyncResult({
      ok: true,
      message: 'Konfigurasi endpoint GAS dan token tersimpan di browser.',
      timestamp: new Date().toISOString(),
    });
  };

  const handleTest = async () => {
    setBusy(true);
    saveGasConfig(config);
    const res = await testGasEndpoint(config);
    setSyncResult(res);
    setBusy(false);
  };

  const handleSync = async (action: 'sync_snapshot' | 'daily_backup') => {
    setBusy(true);
    saveGasConfig(config);
    const res = await syncSnapshotToGas(config, action, {
      settings,
      classes,
      students,
      transactions,
    });
    setSyncResult(res);
    setBusy(false);
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(GAS_CODE_GS);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([GAS_CODE_GS], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  const envSnippet = `VITE_FIREBASE_API_KEY="AIzaSyABg6QUL4BUvT6HP2cf2y47eeF69EXiZ5g"
VITE_FIREBASE_AUTH_DOMAIN="${activeFirebaseProjectId}.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="${activeFirebaseProjectId}"
VITE_FIREBASE_STORAGE_BUCKET="${activeFirebaseProjectId}.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="914581796010"
VITE_FIREBASE_APP_ID="1:914581796010:web:49150719696fbfd14f4cd3"
VITE_FIREBASE_DATABASE_ID="${activeFirestoreDatabaseId}"

VITE_GAS_WEBAPP_URL="${config.webAppUrl || 'https://script.google.com/macros/s/DEPLOYMENT_ID/exec'}"
VITE_GAS_SHARED_TOKEN="${config.sharedToken || 'GANTI_DENGAN_TOKEN_RAHASIA_MSQ'}"`;

  return (
    <div className="space-y-6">
      {/* Teacher / Wali Kelas Quick Sync Card */}
      {!isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Sinkronisasi Tabungan ke Google Spreadsheet
                </h2>
                {config.webAppUrl ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3" />
                    Spreadsheet Terhubung
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                    Belum Dikonfigurasi
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Kirim data mutasi tabungan kelas binaan ke Google Spreadsheet madrasah dengan satu kali klik.
              </p>
            </div>

            <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 shrink-0">
              <span className="text-slate-500">Petugas:</span>{' '}
              <strong className="text-slate-800">{currentUser.name}</strong> ·{' '}
              <span className="text-[#004aad] font-medium">
                Wali Kelas {currentUser.assignedClassName || '-'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-[#E1F5FE]/40 border border-[#004aad]/15 rounded-lg text-xs">
            <div>
              <p className="text-slate-500">Data Siswa Ditampilkan</p>
              <p className="text-base font-bold text-slate-900 mt-0.5 font-mono-num">
                {students.length} Siswa
              </p>
            </div>
            <div>
              <p className="text-slate-500">Data Transaksi Mutasi</p>
              <p className="text-base font-bold text-slate-900 mt-0.5 font-mono-num">
                {transactions.length} Transaksi
              </p>
            </div>
            <div>
              <p className="text-slate-500">Total Saldo Terdata</p>
              <p className="text-base font-bold text-[#004aad] mt-0.5 font-mono-num">
                {formatRupiah(totalBalance)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={busy || !config.webAppUrl}
              onClick={() => handleSync('sync_snapshot')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-xl cursor-pointer shadow-xs disabled:opacity-50"
            >
              <CloudUpload className="w-4 h-4" />
              {busy ? 'Sedang Mengirim ke Spreadsheet...' : 'Sinkronkan Sekarang ke Google Sheets'}
            </button>
            <button
              type="button"
              disabled={busy || !config.webAppUrl}
              onClick={handleTest}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-xl cursor-pointer disabled:opacity-50"
            >
              <Wifi className="w-3.5 h-3.5" />
              Cek Status Koneksi
            </button>
          </div>

          {!config.webAppUrl && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                URL Web App Google Sheets belum diatur oleh Bendahara / Admin. Silakan hubungi Admin untuk mengisi konfigurasi spreadsheet.
              </span>
            </div>
          )}

          {syncResult && (
            <div
              className={`p-3.5 rounded-lg border text-xs ${
                syncResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <p className="font-semibold">{syncResult.message}</p>
              <p className="text-[11px] opacity-80 mt-1 font-mono-num">
                {new Date(syncResult.timestamp).toLocaleString('id-ID')}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Admin GAS Endpoint Configuration & Sync Triggers */}
      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Jembatan Google Apps Script (Google Sheets & Drive Backup)
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Sinkronkan snapshot siswa, log transaksi, rekap kelas, dan rekap bulanan dari SiTabung MSQ ke Google Sheets secara real-time atau terjadwal.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                URL Web App Google Apps Script (`VITE_GAS_WEBAPP_URL`)
              </label>
              <input
                type="url"
                value={config.webAppUrl}
                onChange={(e) => setConfig({ ...config, webAppUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Shared Secret Token (`VITE_GAS_SHARED_TOKEN`)
              </label>
              <input
                type="password"
                value={config.sharedToken}
                onChange={(e) => setConfig({ ...config, sharedToken: e.target.value })}
                placeholder="Harus sama dengan Script Property SITABUNG_TOKEN"
                className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSaveConfig}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Simpan Konfigurasi
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleTest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <Wifi className="w-3.5 h-3.5" />
              Uji Koneksi Endpoint
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSync('sync_snapshot')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              Sinkronkan Sekarang ke Google Sheets
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSync('daily_backup')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#FF8C00] hover:bg-[#e67e00] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              Trigger Backup Google Drive
            </button>
          </div>

          {syncResult && (
            <div
              className={`p-3.5 rounded-lg border text-xs ${
                syncResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <p className="font-semibold">{syncResult.message}</p>
              <p className="text-[11px] opacity-80 mt-1 font-mono-num">
                {new Date(syncResult.timestamp).toLocaleString('id-ID')}
                {syncResult.details && typeof syncResult.details.backupFileUrl === 'string' && syncResult.details.backupFileUrl
                  ? ` · File Backup: ${syncResult.details.backupFileUrl}`
                  : ''}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Code.gs Viewer & Download */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileCode2 className="w-5 h-5 text-[#004aad]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Kode Google Apps Script (`Code.gs`) Siap Pakai
              </h3>
              <p className="text-xs text-slate-500">
                Mendukung `doGet` ping, `doPost` multi-tab Google Sheets, autentikasi token, dan backup Google Drive.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Tersalin' : 'Salin Code.gs'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCodeGs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Code.gs
            </button>
          </div>
        </div>
        <pre className="p-5 bg-slate-900 text-slate-100 text-xs font-mono-num overflow-x-auto max-h-80 leading-relaxed">
          {GAS_CODE_GS}
        </pre>
      </div>

      {/* .env & Firestore Architecture Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Contoh Konfigurasi `.env`
            </h3>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(envSnippet);
                setCopiedEnv(true);
                setTimeout(() => setCopiedEnv(false), 2000);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#004aad] hover:underline cursor-pointer"
            >
              {copiedEnv ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedEnv ? 'Tersalin' : 'Salin .env'}
            </button>
          </div>
          <pre className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono-num text-slate-800 overflow-x-auto">
            {envSnippet}
          </pre>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Struktur Koleksi & Firestore Security Rules
          </h3>
          <ul className="text-xs text-slate-700 space-y-2 leading-relaxed">
            <li>
              <strong className="font-mono-num text-[#004aad]">/settings/madrasah</strong>: Profil, logo, dan metadata Kop Madrasah (tulis khusus Admin).
            </li>
            <li>
              <strong className="font-mono-num text-[#004aad]">/classes/{'{classId}'}</strong>: Master rombel kelas & wali kelas (baca terfilter oleh `assignedClassId`).
            </li>
            <li>
              <strong className="font-mono-num text-[#004aad]">/users/{'{uid}'}</strong>: Pemetaan role (`admin` / `wali_kelas`) & kelas binaan (PII terisolasi).
            </li>
            <li>
              <strong className="font-mono-num text-[#004aad]">/students/{'{studentId}'}</strong>: Data siswa & saldo aktif (Wali Kelas terbatas pada kelasnya).
            </li>
            <li>
              <strong className="font-mono-num text-[#004aad]">/transactions/{'{txId}'}</strong>: Ledger atomik setoran/penarikan (`getAfter` sinkronisasi saldo, pembatalan khusus Admin).
            </li>
          </ul>
          <p className="text-[11px] text-slate-500 pt-1">
            Proyek Firebase Aktif: <span className="font-mono-num">{activeFirebaseProjectId}</span> · Database: <span className="font-mono-num">{activeFirestoreDatabaseId}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
