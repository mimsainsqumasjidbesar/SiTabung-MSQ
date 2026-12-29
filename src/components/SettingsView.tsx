import React, { useEffect, useState } from 'react';
import { CheckCircle2, Database, RotateCcw, Save, Upload } from 'lucide-react';
import { AppMode, MadrasahSettings } from '../types';
import { BrandLogo } from './BrandLogo';
import { compressLogoFile, DEFAULT_MADRASAH_LOGO } from '../utils/formatters';

interface SettingsViewProps {
  mode: AppMode;
  settings: MadrasahSettings;
  onSaveSettings: (next: MadrasahSettings) => Promise<void>;
  onSeedFirestore?: () => Promise<void>;
  onResetDemo?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  mode,
  settings,
  onSaveSettings,
  onSeedFirestore,
  onResetDemo,
}) => {
  const [form, setForm] = useState<MadrasahSettings>({ ...settings });
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm({ ...settings });
  }, [settings]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressedDataUrl = await compressLogoFile(file, 240);
      setForm((prev) => ({ ...prev, logoUrl: compressedDataUrl }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await onSaveSettings(form);
      setFeedback('Profil madrasah dan konfigurasi Kop Cetak berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSeedLive = async () => {
    if (!onSeedFirestore) return;
    setError(null);
    setFeedback(null);
    setSeeding(true);
    try {
      await onSeedFirestore();
      setFeedback(
        'Data awal (7 kelas, 18 siswa, dan 43 mutasi tabungan) berhasil disemai ke Cloud Firestore.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {/* Live Kop Madrasah Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <p className="text-xs font-semibold text-slate-500 mb-3">
          Pratinjau Kop Surat & Kartu Mutasi
        </p>
        <div className="flex items-center gap-5 pb-4 border-b-[3px] border-double border-slate-900">
          <BrandLogo
            logoUrl={form.logoUrl}
            schoolName={form.schoolName}
            className="w-16 h-16"
          />
          <div className="flex-1 text-center">
            {(form.supervisingBody ?? '').trim() && (
              <p className="text-[11px] font-semibold tracking-wide uppercase text-slate-600">
                {form.supervisingBody}
              </p>
            )}
            <h2 className="text-lg sm:text-xl font-extrabold uppercase text-slate-900">
              {form.schoolName || "MI Muhammadiyah Sains Qur'an"}
            </h2>
            <p className="text-xs text-slate-700">
              NSM: {form.nsm || '-'} · NPSN: {form.npsn || '-'} · Tahun Ajaran {form.academicYear}
            </p>
            <p className="text-xs text-slate-500">{form.address}</p>
          </div>
        </div>
      </div>

      {/* Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
          Pengaturan Identitas Madrasah
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Naungan / Lembaga Penyelenggara Madrasah
            </label>
            <input
              type="text"
              value={form.supervisingBody ?? ''}
              onChange={(e) => setForm({ ...form, supervisingBody: e.target.value })}
              maxLength={150}
              placeholder="Contoh: Majelis Pendidikan Dasar dan Menengah Muhammadiyah / Kementerian Agama RI"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Ditampilkan pada baris atas Kop Surat &amp; Kartu Mutasi cetak. Kosongkan jika tidak diperlukan.
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Madrasah *
            </label>
            <input
              type="text"
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              NSM (Nomor Statistik Madrasah)
            </label>
            <input
              type="text"
              value={form.nsm}
              onChange={(e) => setForm({ ...form, nsm: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              NPSN
            </label>
            <input
              type="text"
              value={form.npsn}
              onChange={(e) => setForm({ ...form, npsn: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Alamat Lengkap Madrasah *
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tahun Ajaran Aktif *
            </label>
            <input
              type="text"
              value={form.academicYear}
              onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
              placeholder="2026/2027"
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Kepala Madrasah *
            </label>
            <input
              type="text"
              value={form.principalName}
              onChange={(e) => setForm({ ...form, principalName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              NIP / NBM Kepala Madrasah
            </label>
            <input
              type="text"
              value={form.principalNip}
              onChange={(e) => setForm({ ...form, principalNip: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Bendahara Tabungan *
            </label>
            <input
              type="text"
              value={form.treasurerName}
              onChange={(e) => setForm({ ...form, treasurerName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              NIP / NBM Bendahara
            </label>
            <input
              type="text"
              value={form.treasurerNip}
              onChange={(e) => setForm({ ...form, treasurerNip: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
            />
          </div>
        </div>

        {/* Logo Upload or URL */}
        <div className="pt-2 border-t border-slate-100 space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            Logo Madrasah (Upload Gambar atau Tempel URL)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg cursor-pointer">
              <Upload className="w-4 h-4" />
              Unggah File Logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setForm({ ...form, logoUrl: DEFAULT_MADRASAH_LOGO })}
              className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Gunakan Logo Bawaan MSQ
            </button>
          </div>
          <input
            type="text"
            value={form.logoUrl}
            onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
            placeholder="https://... atau Data URL logo"
            className="w-full px-3 py-2 text-xs font-mono-num border border-slate-300 rounded-lg focus:outline-none focus:border-[#004aad]"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#004aad] hover:bg-[#003a8c] rounded-lg disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Profil Madrasah'}
          </button>
        </div>
      </form>

      {/* Database Seed / Reset Utilities */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            {mode === 'firebase'
              ? 'Inisialisasi Data Awal Cloud Firestore'
              : 'Reset Data Simulasi Lokal'}
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            {mode === 'firebase'
              ? 'Isi database Firestore dengan contoh 7 rombel, 18 siswa, dan riwayat mutasi awal untuk pengujian cepat.'
              : 'Kembalikan seluruh data simulasi lokal ke kondisi awal (seed default).'}
          </p>
        </div>
        {mode === 'firebase' && onSeedFirestore ? (
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedLive}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#FF8C00] hover:bg-[#e67e00] rounded-lg shrink-0 disabled:opacity-60 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Menyemai Data...' : 'Isi Data Awal ke Firestore'}
          </button>
        ) : (
          onResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#004aad] bg-[#E1F5FE] hover:bg-blue-100 rounded-lg shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Data Demo
            </button>
          )
        )}
      </div>
    </div>
  );
};
