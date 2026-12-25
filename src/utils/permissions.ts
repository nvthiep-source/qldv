import { BranchScope, ChiDoan, Role, SystemUser } from '../types';

export function getBranchScope(branch: Pick<ChiDoan, 'name' | 'scope'>): BranchScope {
  if (branch.scope === 'SCHOOL' || branch.scope === 'VILLAGE') {
    return branch.scope;
  }
  const lower = branch.name.toLowerCase();
  if (/thôn|xóm|khu|tổ|ấp|phố|làng|dân cư/.test(lower)) {
    return 'VILLAGE';
  }
  return 'SCHOOL';
}

export function getRoleLabel(role: Role): string {
  switch (role) {
    case 'ADMIN':
      return 'Quản trị viên (Admin)';
    case 'SCHOOL_OFFICER':
      return 'Bí thư đoàn trường';
    case 'VILLAGE_OFFICER':
      return 'Bí thư thôn';
  }
}

export function getRoleScopeLabel(role: Role): string {
  switch (role) {
    case 'ADMIN':
      return 'Toàn quyền (Trường & Thôn)';
    case 'SCHOOL_OFFICER':
      return 'Chi đoàn nhà trường';
    case 'VILLAGE_OFFICER':
      return 'Chi đoàn thôn';
  }
}

export const NON_ADMIN_ALLOWED_TABS = new Set([
  'dashboard',
  'active-members',
  'fees',
  'transfers',
  'evaluations',
  'help',
]);

export function canAccessBranch(user: SystemUser, branch: Pick<ChiDoan, 'id' | 'name' | 'scope'>): boolean {
  if (user.isActive === false) return false;
  if (user.role === 'ADMIN') return true;
  const scope = getBranchScope(branch);
  if (user.role === 'SCHOOL_OFFICER') {
    if (scope !== 'SCHOOL') return false;
    return user.branchId ? branch.id === user.branchId : true;
  }
  if (user.role === 'VILLAGE_OFFICER') {
    if (scope !== 'VILLAGE') return false;
    return user.branchId ? branch.id === user.branchId : true;
  }
  return false;
}

export function getUserScopeDescription(user: SystemUser, branches: Pick<ChiDoan, 'id' | 'name'>[]): string {
  if (user.role === 'ADMIN') {
    return 'Toàn quyền (Trường & Thôn)';
  }
  if (user.branchId) {
    const matched = branches.find((b) => b.id === user.branchId);
    if (matched) return matched.name;
  }
  return user.role === 'VILLAGE_OFFICER'
    ? 'Tất cả Chi đoàn thôn'
    : 'Tất cả Chi đoàn nhà trường';
}

export function getBranchScopeBadge(scope: BranchScope): { label: string; className: string } {
  if (scope === 'VILLAGE') {
    return {
      label: 'Chi đoàn thôn',
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  return {
    label: 'Chi đoàn nhà trường',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  };
}

/**
 * Phiếu nhận xét (Mẫu 3 - Quy định 77) chỉ áp dụng cho:
 * - Chi đoàn thôn (địa bàn dân cư)
 * - Chi đoàn khối THPT (lớp/khối 10, 11, 12 hoặc THPT)
 */
export function isReviewSlipEligibleBranch(
  branch?: Pick<ChiDoan, 'name' | 'scope'> | null
): boolean {
  if (!branch) return false;
  const lower = branch.name.toLowerCase();

  // Chi đoàn thôn luôn được áp dụng
  if (
    getBranchScope(branch) === 'VILLAGE' ||
    /thôn|xóm|khu|tổ|ấp|phố|làng|dân cư/.test(lower)
  ) {
    return true;
  }

  // Loại trừ các chi đoàn Mầm non, Tiểu học, THCS, Cán bộ giáo viên
  if (
    /mầm\s*non|\bmn\b|tiểu\s*học|\bth\b|thcs|cán bộ|giáo viên|cbgv|\bgv\b/.test(lower)
  ) {
    return false;
  }

  // Áp dụng cho chi đoàn khối THPT (10, 11, 12 hoặc ghi rõ THPT / Lương Tài 2)
  return /thpt|lương tài\s*2|(?:^|[^0-9])(10|11|12)(?:\s*[a-zà-ỹ0-9]|$|[^0-9])/.test(
    lower
  );
}
