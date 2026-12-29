import React from 'react';
import { LogOut, Menu, Plus } from 'lucide-react';
import { AppMode, MadrasahSettings, NavSection, UserProfile } from '../types';

interface TopBarProps {
  activeSection: NavSection;
  settings: MadrasahSettings;
  currentUser: UserProfile;
  mode: AppMode;
  onOpenMobileMenu: () => void;
  onOpenQuickTransaction: () => void;
  onLogout: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Ringkasan Tabungan',
  transactions: 'Transaksi Masuk & Keluar',
  bank_deposits: 'Setor Bank & Pihak Ketiga',
  recaps: 'Rekapitulasi & Buku Mutasi',
  students: 'Manajemen Data Siswa',
  teachers: 'Manajemen Guru & Wali Kelas',
  settings: 'Profil & Kop Madrasah',
  gas_integration: 'Sinkronisasi Google Sheets',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  settings,
  currentUser,
  mode,
  onOpenMobileMenu,
  onOpenQuickTransaction,
  onLogout,
}) => {
  return (
    <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 shrink-0 no-print">
      {/* Zone 1: Mobile Menu Trigger + Section Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate whitespace-nowrap">
          {SECTION_LABELS[activeSection]}
        </h1>
      </div>

      {/* Zone 2: Quiet inline context metadata (zero pills) */}
      <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0">
        <span>TA {settings.academicYear}</span>
        <span aria-hidden="true">·</span>
        <span>
          {currentUser.role === 'admin'
            ? 'Akses Penuh Bendahara'
            : `Kelas Binaan ${currentUser.assignedClassName || '-'}`}
        </span>
        <span aria-hidden="true">·</span>
        <span className={mode === 'demo' ? 'text-[#FF8C00] font-medium' : 'text-[#004aad] font-medium'}>
          {mode === 'demo' ? 'Mode Simulasi' : 'Cloud Firestore'}
        </span>
      </div>

      {/* Zone 3: Primary Actions */}
      <div className="shrink-0 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenQuickTransaction}
          className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#FF8C00] hover:bg-[#e67e00] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Catat Transaksi</span>
          <span className="sm:hidden">Catat</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-red-700 bg-slate-100 hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          title="Keluar dari akun"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-600 group-hover:text-red-600" />
          <span>Keluar</span>
        </button>
      </div>
    </header>
  );
};
