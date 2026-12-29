import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  FileSpreadsheet,
  GraduationCap,
  Landmark,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AppMode, MadrasahSettings, NavSection, UserProfile } from '../types';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  currentUser: UserProfile;
  settings: MadrasahSettings;
  mode: AppMode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSwitchDemoRole?: () => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  currentUser,
  settings,
  mode,
  mobileOpen,
  onCloseMobile,
  onSwitchDemoRole,
  onLogout,
}) => {
  const isAdmin = currentUser.role === 'admin';

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.FC<{ className?: string }>;
    adminOnly?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Ringkasan Utama', icon: LayoutDashboard },
    { id: 'transactions', label: 'Transaksi Tabungan', icon: ArrowLeftRight },
    { id: 'bank_deposits', label: 'Setor Bank / Pihak Ke-3', icon: Landmark },
    { id: 'recaps', label: 'Rekap & Mutasi', icon: BarChart3 },
    { id: 'students', label: 'Data Siswa & Excel', icon: GraduationCap },
    { id: 'teachers', label: 'Guru & Wali Kelas', icon: Users, adminOnly: true },
    { id: 'settings', label: 'Profil Madrasah', icon: Settings, adminOnly: true },
    { id: 'gas_integration', label: 'Sinkronisasi Sheets', icon: FileSpreadsheet },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#004aad] text-white w-64">
      {/* Brand Lockup */}
      <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo
            logoUrl={settings.logoUrl}
            schoolName={settings.schoolName}
            className="w-10 h-10 bg-white rounded-lg p-0.5"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white truncate">
              SiTabung MSQ
            </p>
            <p className="text-[11px] text-blue-100 truncate">
              {settings.schoolName}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onLogout}
            title="Keluar Akun"
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-blue-100 hover:bg-white/10 cursor-pointer"
            aria-label="Tutup menu navigasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white text-[#004aad] shadow-sm font-semibold'
                  : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[#FF8C00]' : 'text-blue-200'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Account Footer */}
      <div className="p-4 border-t border-white/15 bg-[#003a8c]/50 space-y-3 shrink-0">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">
            {currentUser.name}
          </p>
          <p className="text-[11px] text-blue-100/90 mt-0.5 truncate">
            {isAdmin
              ? 'Admin / Bendahara'
              : `Wali Kelas ${currentUser.assignedClassName || '-'}`}
            {' · '}
            {mode === 'demo' ? 'Mode Simulasi' : 'Firebase Live'}
          </p>
        </div>

        {mode === 'demo' && onSwitchDemoRole && (
          <button
            type="button"
            onClick={onSwitchDemoRole}
            className="w-full px-3 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors text-left cursor-pointer"
          >
            {isAdmin ? 'Uji Tampilan Wali Kelas 1A' : 'Kembali ke Demo Admin'}
          </button>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#FF8C00] hover:bg-[#e67e00] rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar Akun
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block shrink-0 no-print sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full max-h-screen flex flex-col">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
