import { ChiDoan } from '../types';
import { getBranchScope } from './permissions';

export interface ParsedQrMember {
  fullName?: string;
  dob?: string; // YYYY-MM-DD
  gender?: 'Nam' | 'Nữ';
  hometown?: string;
  cccd?: string;
  raw: string;
}

export function sanitizeCccd(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 12);
}

export function getCccdValidationError(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length !== 12) {
    return `Số CCCD phải gồm đúng 12 chữ số (hiện tại mới có ${digits.length}/12 số).`;
  }
  return '';
}

export function getMemberDisplayCode(member: { id: string; cccd?: string }): string {
  const cleanCccd = (member.cccd || '').trim();
  return cleanCccd || member.id.toUpperCase();
}

export function normalizeVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDateToIso(raw: string): string | undefined {
  const cleaned = raw.trim();
  if (!cleaned) return undefined;

  let day = 0;
  let month = 0;
  let year = 0;

  if (/^\d{8}$/.test(cleaned)) {
    // Vietnamese CCCD format: DDMMYYYY
    day = Number(cleaned.slice(0, 2));
    month = Number(cleaned.slice(2, 4));
    year = Number(cleaned.slice(4, 8));
  } else {
    const dmy = cleaned.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (dmy) {
      day = Number(dmy[1]);
      month = Number(dmy[2]);
      year = Number(dmy[3]);
    } else {
      const ymd = cleaned.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
      if (ymd) {
        year = Number(ymd[1]);
        month = Number(ymd[2]);
        day = Number(ymd[3]);
      }
    }
  }

  if (year < 1930 || year > 2035 || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseGender(raw: string): 'Nam' | 'Nữ' | undefined {
  const norm = normalizeVietnamese(raw);
  if (!norm) return undefined;
  if (norm === 'nam' || norm === 'male' || norm === 'm') return 'Nam';
  if (norm === 'nu' || norm === 'female' || norm === 'f') return 'Nữ';
  return undefined;
}

/**
 * Parse Vietnamese CCCD QR code or simple member QR payload.
 * Standard CCCD format: CCCD|CMND|Họ tên|DDMMYYYY|Giới tính|Địa chỉ thường trú|Ngày cấp
 */
export function parseMemberQrText(rawText: string): ParsedQrMember | null {
  const raw = rawText.trim();
  if (!raw) return null;

  // 1. JSON format
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const rawCccd = String(obj.cccd || obj.soCccd || obj.idNumber || obj.cmnd || '').trim();
      const cccdDigits = sanitizeCccd(rawCccd);
      const cccd = cccdDigits.length >= 9 ? cccdDigits : undefined;
      const fullName = String(obj.fullName || obj.name || obj.hoTen || '').trim() || undefined;
      const dob = parseDateToIso(String(obj.dob || obj.birthDate || obj.ngaySinh || ''));
      const gender = parseGender(String(obj.gender || obj.gioiTinh || ''));
      const hometown = String(obj.hometown || obj.address || obj.queQuan || obj.diaChi || '').trim() || undefined;
      if (cccd || fullName || dob || gender || hometown) {
        return { cccd, fullName, dob, gender, hometown, raw };
      }
    } catch {
      // Continue to pipe/text parsing
    }
  }

  // 2. Pipe-delimited format (Standard Vietnamese CCCD QR)
  if (raw.includes('|')) {
    const parts = raw.split('|').map((p) => p.trim());
    if (parts.length >= 5) {
      // CCCD has 12-digit number in index 0, name in index 2, DDMMYYYY in index 3, gender in index 4
      const looksLikeCccd = /^\d{9,12}$/.test(parts[0]);
      if (looksLikeCccd) {
        const result: ParsedQrMember = {
          cccd: parts[0],
          fullName: parts[2] || undefined,
          dob: parseDateToIso(parts[3] || ''),
          gender: parseGender(parts[4] || ''),
          hometown: parts[5] || undefined,
          raw,
        };
        if (result.cccd || result.fullName || result.dob || result.gender || result.hometown) {
          return result;
        }
      }
    }

    // Simplified pipe format: Họ tên|Ngày sinh|Giới tính|Quê quán
    if (parts.length >= 2) {
      const result: ParsedQrMember = {
        fullName: parts[0] || undefined,
        dob: parseDateToIso(parts[1] || ''),
        gender: parseGender(parts[2] || ''),
        hometown: parts[3] || undefined,
        raw,
      };
      if (result.fullName || result.dob || result.gender || result.hometown) {
        return result;
      }
    }
  }

  // 3. Key-value multi-line format (fallback)
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2) {
    let cccd: string | undefined;
    let fullName: string | undefined;
    let dob: string | undefined;
    let gender: 'Nam' | 'Nữ' | undefined;
    let hometown: string | undefined;

    for (const line of lines) {
      const sepIdx = line.indexOf(':');
      if (sepIdx === -1) continue;
      const key = normalizeVietnamese(line.slice(0, sepIdx));
      const val = line.slice(sepIdx + 1).trim();
      if (!val) continue;

      if (
        key.includes('cccd') ||
        key.includes('can cuoc') ||
        key.includes('cmnd') ||
        key.includes('so the') ||
        key.includes('ma so')
      ) {
        const digits = sanitizeCccd(val);
        if (digits.length >= 9) cccd = digits;
      } else if (key.includes('ho ten') || key.includes('ho va ten') || key === 'ten') {
        fullName = val;
      } else if (key.includes('ngay sinh') || key.includes('dob')) {
        dob = parseDateToIso(val);
      } else if (key.includes('gioi tinh') || key.includes('gender')) {
        gender = parseGender(val);
      } else if (key.includes('que quan') || key.includes('dia chi') || key.includes('thuong tru')) {
        hometown = val;
      }
    }

    if (cccd || fullName || dob || gender || hometown) {
      return { cccd, fullName, dob, gender, hometown, raw };
    }
  }

  return null;
}

const KNOWN_VILLAGES = [
  'Thanh Lâm',
  'Cường Tráng',
  'An Trụ',
  'Lôi Châu',
  'Bồng Lai',
  'An Thịnh',
  'Trung Kênh',
];

function stripBranchPrefix(name: string): string {
  return normalizeVietnamese(name)
    .replace(/^(chi doan|doan)\s+/i, '')
    .replace(/^(truong)\s+/i, '')
    .replace(/^(thon|xom|khu|to|ap|pho|lang|khu pho)\s+/i, '')
    .trim();
}

/**
 * Matches a member's hometown / permanent address to the exact Chi đoàn sinh hoạt.
 * Example: "Thôn Thanh Lâm, Xã Trung Kênh, Lương Tài, Bắc Ninh" -> "Chi đoàn Thôn Thanh Lâm".
 * Prioritizes explicit "Thôn X" matches before commune-level names like "Xã Trung Kênh".
 */
export function matchBranchByHometown(
  hometown: string,
  branches: ChiDoan[]
): { branch: ChiDoan | null; matchedVillageName?: string } {
  const normHome = normalizeVietnamese(hometown);
  if (!normHome) return { branch: null };

  const villageBranches = branches.filter((b) => getBranchScope(b) === 'VILLAGE');

  // Step 1: Match explicit "thon <name>" inside hometown first (prevents "Xa Trung Kenh" overriding "Thon Thanh Lam")
  const explicitVillageMatches: Array<{ branch: ChiDoan; coreLen: number }> = [];
  for (const branch of villageBranches) {
    const core = stripBranchPrefix(branch.name);
    if (!core) continue;
    const explicitPattern = new RegExp(`(?:^|\\s)(?:thon|xom|khu|to|ap|pho|lang)\\s+${core}(?:\\s|$)`);
    if (explicitPattern.test(normHome)) {
      explicitVillageMatches.push({ branch, coreLen: core.length });
    }
  }
  if (explicitVillageMatches.length > 0) {
    explicitVillageMatches.sort((a, b) => b.coreLen - a.coreLen);
    return { branch: explicitVillageMatches[0].branch };
  }

  // Step 2: Check village branches without commune suffix confusion (ignore "xa <core>")
  const homeWithoutCommune = normHome.replace(/\bxa\s+trung\s+kenh\b/g, ' ').replace(/\s+/g, ' ').trim();
  const fuzzyVillageMatches: Array<{ branch: ChiDoan; coreLen: number }> = [];
  for (const branch of villageBranches) {
    const core = stripBranchPrefix(branch.name);
    if (!core) continue;
    const pattern = new RegExp(`(?:^|\\s)${core}(?:\\s|$)`);
    if (pattern.test(homeWithoutCommune)) {
      fuzzyVillageMatches.push({ branch, coreLen: core.length });
    }
  }
  if (fuzzyVillageMatches.length > 0) {
    fuzzyVillageMatches.sort((a, b) => b.coreLen - a.coreLen);
    return { branch: fuzzyVillageMatches[0].branch };
  }

  // Step 3: Check if hometown mentions a known village that isn't created yet
  for (const village of KNOWN_VILLAGES) {
    const normVillage = normalizeVietnamese(village);
    const pattern = new RegExp(`(?:^|\\s)${normVillage}(?:\\s|$)`);
    if (pattern.test(homeWithoutCommune)) {
      return { branch: null, matchedVillageName: `Chi đoàn Thôn ${village}` };
    }
  }

  // Step 4: Try matching school branches if hometown/unit specifies a school
  const schoolBranches = branches.filter((b) => getBranchScope(b) === 'SCHOOL');
  const schoolMatches: Array<{ branch: ChiDoan; coreLen: number }> = [];
  for (const branch of schoolBranches) {
    const core = stripBranchPrefix(branch.name);
    if (!core) continue;
    const pattern = new RegExp(`(?:^|\\s)${core}(?:\\s|$)`);
    if (pattern.test(homeWithoutCommune)) {
      schoolMatches.push({ branch, coreLen: core.length });
    }
  }
  if (schoolMatches.length > 0) {
    schoolMatches.sort((a, b) => b.coreLen - a.coreLen);
    return { branch: schoolMatches[0].branch };
  }

  return { branch: null };
}
