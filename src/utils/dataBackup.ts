import {
  ChiDoan,
  ChuyenSinhHoat,
  DanhGiaXepLoai,
  DoanPhi,
  DoanVien,
  SystemUser,
} from '../types';
import { triggerBlobDownload } from './pdfExport';

export const REVIEW_SLIP_DEFAULTS_KEY = 'y_review_slip_defaults';

export interface AppBackupData {
  branches: ChiDoan[];
  members: DoanVien[];
  fees: DoanPhi[];
  transfers: ChuyenSinhHoat[];
  evaluations: DanhGiaXepLoai[];
  users: SystemUser[];
  reviewSlipDefaults?: Record<string, string>;
}

export interface AppBackupFile {
  format: 'trung-kenh-youth-union-backup';
  version: 1;
  exportedAt: string;
  data: AppBackupData;
}

export function safeReadJsonArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

export function safeWriteJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readReviewSlipDefaults(): Record<string, string> | undefined {
  try {
    const raw = localStorage.getItem(REVIEW_SLIP_DEFAULTS_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return undefined;
    }
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') {
        clean[k] = v;
      }
    }
    return Object.keys(clean).length > 0 ? clean : undefined;
  } catch {
    return undefined;
  }
}

export function getBackupFilename(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `sao-luu-doan-vien-${yyyy}-${mm}-${dd}_${hh}${min}.json`;
}

export function exportAppBackup(data: AppBackupData): string {
  const payload: AppBackupFile = {
    format: 'trung-kenh-youth-union-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      branches: data.branches,
      members: data.members,
      fees: data.fees,
      transfers: data.transfers,
      evaluations: data.evaluations,
      users: data.users,
      reviewSlipDefaults: readReviewSlipDefaults() ?? data.reviewSlipDefaults,
    },
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const filename = getBackupFilename();
  triggerBlobDownload(blob, filename);
  return filename;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasStringId(item: unknown): item is Record<string, unknown> & { id: string } {
  return isPlainObject(item) && typeof item.id === 'string' && item.id.trim().length > 0;
}

export function parseAppBackup(rawText: string): {
  ok: true;
  backup: AppBackupFile;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Tệp không đúng định dạng JSON hợp lệ.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Cấu trúc tệp sao lưu không hợp lệ.' };
  }

  const dataNode =
    parsed.format === 'trung-kenh-youth-union-backup' && isPlainObject(parsed.data)
      ? parsed.data
      : parsed;

  const { branches, members, fees, transfers, evaluations, users, reviewSlipDefaults } =
    dataNode;

  if (
    !Array.isArray(branches) ||
    !Array.isArray(members) ||
    !Array.isArray(fees) ||
    !Array.isArray(transfers) ||
    !Array.isArray(evaluations) ||
    !Array.isArray(users)
  ) {
    return {
      ok: false,
      error:
        'Tệp sao lưu thiếu một hoặc nhiều nhóm dữ liệu (Chi đoàn, Đoàn viên, Đoàn phí, Chuyển sinh hoạt, Đánh giá, Tài khoản).',
    };
  }

  const validBranches = branches.filter(
    (b): b is ChiDoan => hasStringId(b) && typeof b.name === 'string'
  );
  const validMembers = members.filter(
    (m): m is DoanVien => hasStringId(m) && typeof m.fullName === 'string'
  );
  const validFees = fees.filter(
    (f): f is DoanPhi =>
      hasStringId(f) &&
      typeof f.memberId === 'string' &&
      typeof f.year === 'number' &&
      typeof f.month === 'number'
  );
  const validTransfers = transfers.filter(
    (t): t is ChuyenSinhHoat => hasStringId(t) && typeof t.memberId === 'string'
  );
  const validEvaluations = evaluations.filter(
    (e): e is DanhGiaXepLoai =>
      hasStringId(e) && typeof e.memberId === 'string' && typeof e.year === 'number'
  );
  const validUsers = users.filter(
    (u): u is SystemUser =>
      hasStringId(u) && typeof u.username === 'string' && typeof u.role === 'string'
  );

  const hasActiveAdmin = validUsers.some(
    (u) => u.role === 'ADMIN' && u.isActive !== false
  );
  if (!hasActiveAdmin) {
    return {
      ok: false,
      error:
        'Tệp sao lưu phải có ít nhất 1 tài khoản Admin đang hoạt động để tránh bị khóa truy cập.',
    };
  }

  let cleanDefaults: Record<string, string> | undefined;
  if (isPlainObject(reviewSlipDefaults)) {
    const tmp: Record<string, string> = {};
    for (const [k, v] of Object.entries(reviewSlipDefaults)) {
      if (typeof v === 'string') tmp[k] = v;
    }
    if (Object.keys(tmp).length > 0) cleanDefaults = tmp;
  }

  return {
    ok: true,
    backup: {
      format: 'trung-kenh-youth-union-backup',
      version: 1,
      exportedAt:
        typeof parsed.exportedAt === 'string'
          ? parsed.exportedAt
          : new Date().toISOString(),
      data: {
        branches: validBranches,
        members: validMembers,
        fees: validFees,
        transfers: validTransfers,
        evaluations: validEvaluations,
        users: validUsers,
        reviewSlipDefaults: cleanDefaults,
      },
    },
  };
}
