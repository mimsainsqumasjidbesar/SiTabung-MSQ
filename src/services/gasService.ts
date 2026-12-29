import {
  ClassRoom,
  GasConfig,
  GasSyncResult,
  MadrasahSettings,
  SavingsTransaction,
  Student,
} from '../types';

const GAS_CONFIG_KEY = 'sitabung_msq_gas_config_v1';

export function getGasConfig(): GasConfig {
  const envUrl = import.meta.env.VITE_GAS_WEBAPP_URL || '';
  const envToken = import.meta.env.VITE_GAS_SHARED_TOKEN || '';
  try {
    const raw = localStorage.getItem(GAS_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GasConfig>;
      return {
        webAppUrl: parsed.webAppUrl || envUrl,
        sharedToken: parsed.sharedToken || envToken,
      };
    }
  } catch {
    // ignore
  }
  return { webAppUrl: envUrl, sharedToken: envToken };
}

export function saveGasConfig(config: GasConfig): void {
  localStorage.setItem(GAS_CONFIG_KEY, JSON.stringify(config));
}

export async function testGasEndpoint(config: GasConfig): Promise<GasSyncResult> {
  if (!config.webAppUrl.trim()) {
    return {
      ok: false,
      message: 'URL Web App Google Apps Script belum diisi.',
      timestamp: new Date().toISOString(),
    };
  }
  const url = `${config.webAppUrl.trim()}?action=ping&token=${encodeURIComponent(config.sharedToken.trim())}`;
  try {
    const res = await fetch(url, { method: 'GET' });
    const data = (await res.json()) as { ok?: boolean; message?: string; sheetName?: string };
    return {
      ok: Boolean(data.ok),
      message: data.message || (res.ok ? 'Koneksi GAS berhasil.' : `HTTP ${res.status}`),
      timestamp: new Date().toISOString(),
      details: data,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal terhubung ke GAS endpoint: ${err instanceof Error ? err.message : String(err)}`,
      timestamp: new Date().toISOString(),
    };
  }
}

export async function syncSnapshotToGas(
  config: GasConfig,
  action: 'sync_snapshot' | 'daily_backup',
  payload: {
    settings: MadrasahSettings;
    classes: ClassRoom[];
    students: Student[];
    transactions: SavingsTransaction[];
  },
): Promise<GasSyncResult> {
  if (!config.webAppUrl.trim()) {
    return {
      ok: false,
      message: 'URL Web App Google Apps Script belum diisi.',
      timestamp: new Date().toISOString(),
    };
  }
  try {
    // Use text/plain to avoid CORS preflight failures against GAS Web App endpoints
    const res = await fetch(config.webAppUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        token: config.sharedToken.trim(),
        exportedAt: new Date().toISOString(),
        settings: {
          schoolName: payload.settings.schoolName,
          nsm: payload.settings.nsm,
          npsn: payload.settings.npsn,
          academicYear: payload.settings.academicYear,
        },
        classes: payload.classes,
        students: payload.students,
        transactions: payload.transactions,
      }),
    });
    const text = await res.text();
    let parsed: { ok?: boolean; message?: string; [k: string]: unknown } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { ok: res.ok, message: text || `HTTP ${res.status}` };
    }
    return {
      ok: Boolean(parsed.ok),
      message: parsed.message || 'Sinkronisasi berhasil dikirim ke Google Apps Script.',
      timestamp: new Date().toISOString(),
      details: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal mengirim data ke GAS: ${err instanceof Error ? err.message : String(err)}`,
      timestamp: new Date().toISOString(),
    };
  }
}

export const GAS_CODE_GS = `/**
 * SiTabung MSQ — Google Apps Script Bridge (Code.gs)
 * MI Muhammadiyah Sains Qur'an
 *
 * Cara Pasang:
 * 1. Buka Google Sheets baru -> Ekstensi -> Apps Script.
 * 2. Tempel seluruh kode ini ke Code.gs.
 * 3. Buka Project Settings (ikon gerigi) -> Script Properties -> Tambahkan:
 *    - SITABUNG_TOKEN : Token rahasia yang sama dengan VITE_GAS_SHARED_TOKEN
 *    - BACKUP_FOLDER_ID : (Opsional) ID Folder Google Drive untuk arsip backup JSON/CSV
 * 4. Klik Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Salin Web App URL ke .env (VITE_GAS_WEBAPP_URL) atau menu Integrasi GAS di aplikasi.
 */

function getExpectedToken_() {
  var props = PropertiesService.getScriptProperties();
  return props.getProperty('SITABUNG_TOKEN') || 'GANTI_DENGAN_TOKEN_RAHASIA_MSQ';
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  if (params.token !== getExpectedToken_()) {
    return jsonResponse_({ ok: false, message: 'Unauthorized: Token GAS tidak cocok.' });
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return jsonResponse_({
    ok: true,
    message: 'Endpoint SiTabung MSQ aktif dan siap menerima sinkronisasi.',
    spreadsheetName: ss.getName(),
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  try {
    var rawBody = e && e.postData ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    if (!payload.token || payload.token !== getExpectedToken_()) {
      return jsonResponse_({ ok: false, message: 'Unauthorized: Token tidak valid.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = payload.action || 'sync_snapshot';

    if (action === 'sync_snapshot' || action === 'daily_backup') {
      writeSheetStudents_(ss, payload.students || []);
      writeSheetTransactions_(ss, payload.transactions || []);
      writeSheetClassSummary_(ss, payload.classes || [], payload.students || []);
      writeSheetMonthlySummary_(ss, payload.transactions || []);
      writeSyncLog_(ss, action, payload);
    }

    var backupUrl = '';
    if (action === 'daily_backup') {
      backupUrl = createDriveBackup_(payload);
    }

    return jsonResponse_({
      ok: true,
      action: action,
      message: action === 'daily_backup'
        ? 'Snapshot Google Sheets & Backup Google Drive berhasil dibuat.'
        : 'Sinkronisasi ke 4 tab Google Sheets berhasil diperbarui.',
      studentCount: (payload.students || []).length,
      transactionCount: (payload.transactions || []).length,
      backupFileUrl: backupUrl,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      message: 'Terjadi kesalahan GAS: ' + err.message
    });
  }
}

function getOrCreateSheet_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function writeSheetStudents_(ss, students) {
  var sheet = getOrCreateSheet_(ss, 'Rekap_Siswa');
  sheet.clearContents();
  var headers = [['No', 'NIS', 'NISN', 'Nama Lengkap', 'L/P', 'Kelas', 'Wali Murid', 'Status', 'Total Masuk', 'Total Keluar', 'Saldo Aktif']];
  var rows = students.map(function(s, idx) {
    return [
      idx + 1, s.nis || '', s.nisn || '', s.fullName || '', s.gender || '',
      s.className || '', s.guardianName || '', s.status || 'aktif',
      Number(s.totalDeposit || 0), Number(s.totalWithdraw || 0), Number(s.balance || 0)
    ];
  });
  var all = headers.concat(rows);
  sheet.getRange(1, 1, all.length, headers[0].length).setValues(all);
  sheet.getRange(1, 1, 1, headers[0].length).setFontWeight('bold').setBackground('#004aad').setFontColor('#ffffff');
}

function writeSheetTransactions_(ss, transactions) {
  var sheet = getOrCreateSheet_(ss, 'Log_Transaksi');
  sheet.clearContents();
  var headers = [['ID', 'Tanggal', 'Bulan', 'NIS', 'Nama Siswa', 'Kelas', 'Jenis', 'Nominal', 'Saldo Sebelum', 'Saldo Sesudah', 'Keterangan', 'Petugas', 'Status']];
  var rows = transactions.map(function(t) {
    return [
      t.id || '', t.date || '', t.monthKey || '', t.studentNis || '',
      t.studentName || '', t.className || '',
      t.type === 'deposit' ? 'Masuk' : 'Keluar',
      Number(t.amount || 0), Number(t.balanceBefore || 0), Number(t.balanceAfter || 0),
      t.note || '', t.recordedByName || '', t.status === 'valid' ? 'Valid' : 'Dibatalkan'
    ];
  });
  var all = headers.concat(rows);
  sheet.getRange(1, 1, all.length, headers[0].length).setValues(all);
  sheet.getRange(1, 1, 1, headers[0].length).setFontWeight('bold').setBackground('#004aad').setFontColor('#ffffff');
}

function writeSheetClassSummary_(ss, classes, students) {
  var sheet = getOrCreateSheet_(ss, 'Rekap_Per_Kelas');
  sheet.clearContents();
  var headers = [['Kelas', 'Tingkat', 'Wali Kelas', 'Jumlah Siswa', 'Total Masuk', 'Total Keluar', 'Total Saldo Aktif']];
  var rows = classes.map(function(c) {
    var classStudents = students.filter(function(s) { return s.classId === c.id; });
    var masuk = classStudents.reduce(function(acc, s) { return acc + Number(s.totalDeposit || 0); }, 0);
    var keluar = classStudents.reduce(function(acc, s) { return acc + Number(s.totalWithdraw || 0); }, 0);
    var saldo = classStudents.reduce(function(acc, s) { return acc + Number(s.balance || 0); }, 0);
    return [c.name, c.grade, c.homeroomTeacherName || '-', classStudents.length, masuk, keluar, saldo];
  });
  var all = headers.concat(rows);
  sheet.getRange(1, 1, all.length, headers[0].length).setValues(all);
  sheet.getRange(1, 1, 1, headers[0].length).setFontWeight('bold').setBackground('#004aad').setFontColor('#ffffff');
}

function writeSheetMonthlySummary_(ss, transactions) {
  var sheet = getOrCreateSheet_(ss, 'Rekap_Per_Bulan');
  sheet.clearContents();
  var map = {};
  transactions.forEach(function(t) {
    if (t.status === 'cancelled') return;
    var key = t.monthKey || (t.date ? t.date.substring(0, 7) : 'Unknown');
    if (!map[key]) map[key] = { count: 0, masuk: 0, keluar: 0 };
    map[key].count += 1;
    if (t.type === 'deposit') map[key].masuk += Number(t.amount || 0);
    else map[key].keluar += Number(t.amount || 0);
  });
  var keys = Object.keys(map).sort();
  var headers = [['Bulan (YYYY-MM)', 'Jumlah Transaksi', 'Total Masuk', 'Total Keluar', 'Selisih Bersih']];
  var rows = keys.map(function(k) {
    return [k, map[k].count, map[k].masuk, map[k].keluar, map[k].masuk - map[k].keluar];
  });
  var all = headers.concat(rows);
  sheet.getRange(1, 1, all.length, headers[0].length).setValues(all);
  sheet.getRange(1, 1, 1, headers[0].length).setFontWeight('bold').setBackground('#004aad').setFontColor('#ffffff');
}

function writeSyncLog_(ss, action, payload) {
  var sheet = getOrCreateSheet_(ss, 'Log_Sinkronisasi');
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Waktu Sinkronisasi', 'Aksi', 'Madrasah', 'Jumlah Siswa', 'Jumlah Transaksi']);
  }
  sheet.appendRow([
    new Date().toISOString(),
    action,
    payload.settings ? payload.settings.schoolName : 'MI Muhammadiyah Sains Quran',
    (payload.students || []).length,
    (payload.transactions || []).length
  ]);
}

function createDriveBackup_(payload) {
  var folderId = PropertiesService.getScriptProperties().getProperty('BACKUP_FOLDER_ID');
  var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  var dateTag = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd_HHmm');
  var fileName = 'Backup_SiTabung_MSQ_' + dateTag + '.json';
  var file = folder.createFile(fileName, JSON.stringify(payload, null, 2), MimeType.PLAIN_TEXT);
  return file.getUrl();
}
`;
