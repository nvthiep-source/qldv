import React, { useMemo, useState } from 'react';
import { BranchScope, ChiDoan, DoanVien, Role, SystemUser } from '../types';
import {
  getBranchScope,
  getRoleLabel,
  getUserScopeDescription,
} from '../utils/permissions';
import {
  generateTemporaryPassword,
  getDefaultPasswordForUsername,
  hashPassword,
} from '../utils/passwordHash';
import {
  provisionOfficerAuthAccount,
  updateCurrentAuthPassword,
} from '../utils/firebaseAuthHelpers';
import {
  formatPhoneNumber,
  getPhoneValidationError,
  matchesPhoneSearch,
} from '../utils/phone';
import {
  UserCog,
  Plus,
  Search,
  Edit2,
  Trash2,
  Shield,
  CheckCircle2,
  Lock,
  ArrowRightLeft,
  X,
  Phone,
  AlertTriangle,
  School,
  Home,
  KeyRound,
  Eye,
  EyeOff,
  RotateCcw,
  Copy,
  Check,
  Download,
} from 'lucide-react';

interface AccountManagerProps {
  users: SystemUser[];
  branches: ChiDoan[];
  members: DoanVien[];
  currentUser: SystemUser;
  onAddUser: (newUser: Omit<SystemUser, 'id'>) => void;
  onUpdateUser: (updatedUser: SystemUser) => void;
  onDeleteUser: (id: string) => void;
  onSwitchUser: (user: SystemUser) => void;
}

interface SecretaryCandidate {
  key: string;
  fullName: string;
  branchId: string;
  branchName: string;
  scope: BranchScope;
  phone: string;
  source: 'BRANCH' | 'MEMBER';
  positionLabel: string;
}

const ROLE_BADGE_MAP: Record<Role, string> = {
  ADMIN: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  SCHOOL_OFFICER: 'bg-blue-50 text-blue-700 border-blue-200',
  VILLAGE_OFFICER: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const CUSTOM_NAME_OPTION = '__CUSTOM__';

function getScopeForRole(role: Role): BranchScope | undefined {
  if (role === 'SCHOOL_OFFICER') return 'SCHOOL';
  if (role === 'VILLAGE_OFFICER') return 'VILLAGE';
  return undefined;
}

function normalizeUsername(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '');
}

function buildBranchSlug(branchName: string, role: Role): string {
  const cleaned = branchName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();

  if (!cleaned) return '';

  const withoutPrefix =
    role === 'VILLAGE_OFFICER'
      ? cleaned
          .replace(/^chi\s*doan\s*/i, '')
          .replace(/^thanh\s*nien\s*/i, '')
          .replace(/^thon\s*/i, '')
      : cleaned
          .replace(/^chi\s*doan\s*/i, '')
          .replace(/^truong\s*/i, '');

  return withoutPrefix.replace(/[^a-z0-9]/g, '');
}

function buildSuggestedUsername(branchName: string, role: Role): string {
  if (role === 'ADMIN') return 'admin';
  const prefix = role === 'VILLAGE_OFFICER' ? 'bt_thon_' : 'bt_truong_';
  const slug = buildBranchSlug(branchName, role);
  return normalizeUsername(slug ? `${prefix}${slug}` : prefix);
}

export default function AccountManager({
  users,
  branches,
  members,
  currentUser,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
  onSwitchUser,
}: AccountManagerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');

  // Create / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [selectedSecretaryKey, setSelectedSecretaryKey] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('bt_thon_');
  const [isUsernameManuallyEdited, setIsUsernameManuallyEdited] = useState(false);
  const [role, setRole] = useState<Role>('VILLAGE_OFFICER');
  const [branchId, setBranchId] = useState('');
  const [phone, setPhone] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [isActive, setIsActive] = useState(true);

  // Password state (never persisted in plaintext; hashed on submit)
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [formError, setFormError] = useState('');

  // In-page delete confirmation state
  const [pendingDelete, setPendingDelete] = useState<SystemUser | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  // Build dynamic list of Bí thư đoàn from branches + members
  const secretaryCandidates = useMemo<SecretaryCandidate[]>(() => {
    const list: SecretaryCandidate[] = [];
    const seenNames = new Set<string>();

    branches.forEach((b) => {
      const name = b.leader?.trim();
      if (!name) return;
      const scope = getBranchScope(b);
      list.push({
        key: `branch:${b.id}`,
        fullName: name,
        branchId: b.id,
        branchName: b.name,
        scope,
        phone: b.contactPhone || '',
        source: 'BRANCH',
        positionLabel: 'Bí thư Chi đoàn',
      });
      seenNames.add(`${name.toLowerCase()}::${b.id}`);
    });

    members.forEach((m) => {
      if (m.status !== 'ACTIVE') return;
      const posLower = (m.position || '').toLowerCase();
      if (!posLower.includes('bí thư')) return;
      const dedupeKey = `${m.fullName.trim().toLowerCase()}::${m.branchId}`;
      if (seenNames.has(dedupeKey)) return;
      const branch = branches.find((b) => b.id === m.branchId);
      if (!branch) return;
      list.push({
        key: `member:${m.id}`,
        fullName: m.fullName.trim(),
        branchId: branch.id,
        branchName: branch.name,
        scope: getBranchScope(branch),
        phone: m.phone || '',
        source: 'MEMBER',
        positionLabel: m.position,
      });
      seenNames.add(dedupeKey);
    });

    return list;
  }, [branches, members]);

  const branchSecretaries = useMemo(
    () => secretaryCandidates.filter((c) => c.source === 'BRANCH'),
    [secretaryCandidates]
  );

  const memberSecretaries = useMemo(
    () => secretaryCandidates.filter((c) => c.source === 'MEMBER'),
    [secretaryCandidates]
  );

  const activeAdminCount = useMemo(
    () => users.filter((u) => u.role === 'ADMIN' && u.isActive !== false).length,
    [users]
  );

  const stats = useMemo(() => {
    return {
      total: users.length,
      admins: users.filter((u) => u.role === 'ADMIN').length,
      school: users.filter((u) => u.role === 'SCHOOL_OFFICER').length,
      village: users.filter((u) => u.role === 'VILLAGE_OFFICER').length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (branchFilter === 'ADMIN_ALL') {
        if (u.role !== 'ADMIN') return false;
      } else if (branchFilter === 'UNASSIGNED') {
        if (u.role === 'ADMIN' || Boolean(u.branchId)) return false;
      } else if (branchFilter !== 'ALL') {
        if (u.branchId !== branchFilter) return false;
      }
      if (!q) return true;
      const scopeDesc = getUserScopeDescription(u, branches).toLowerCase();
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.googleEmail || '').toLowerCase().includes(q) ||
        matchesPhoneSearch(u.phone || '', q) ||
        getRoleLabel(u.role).toLowerCase().includes(q) ||
        scopeDesc.includes(q)
      );
    });
  }, [users, branches, searchQuery, roleFilter, branchFilter]);

  const branchAssignmentGroups = useMemo(() => {
    const village = branches
      .filter((b) => getBranchScope(b) === 'VILLAGE')
      .map((branch) => ({
        branch,
        accounts: users.filter((u) => u.branchId === branch.id),
      }));
    const school = branches
      .filter((b) => getBranchScope(b) === 'SCHOOL')
      .map((branch) => ({
        branch,
        accounts: users.filter((u) => u.branchId === branch.id),
      }));
    const unassignedOfficers = users.filter((u) => u.role !== 'ADMIN' && !u.branchId);
    return { village, school, unassignedOfficers };
  }, [branches, users]);

  const scopedBranchesForForm = useMemo(() => {
    const targetScope = getScopeForRole(role);
    if (!targetScope) return [];
    return branches.filter((b) => getBranchScope(b) === targetScope);
  }, [branches, role]);

  const resetPasswordFields = () => {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setIsResettingPassword(false);
    setResetNewPassword('');
    setResetConfirmPassword('');
    setShowResetPassword(false);
    setCopiedKey(null);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setSelectedSecretaryKey('');
    setFullName('');
    setRole('VILLAGE_OFFICER');
    setBranchId('');
    setUsername('bt_thon_');
    setIsUsernameManuallyEdited(false);
    setPhone('');
    setGoogleEmail('');
    setIsActive(true);
    resetPasswordFields();
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (user: SystemUser) => {
    setEditingUser(user);
    const matchingCandidate = secretaryCandidates.find(
      (c) =>
        c.fullName.toLowerCase() === user.fullName.toLowerCase() &&
        (!user.branchId || c.branchId === user.branchId)
    );
    setSelectedSecretaryKey(matchingCandidate ? matchingCandidate.key : CUSTOM_NAME_OPTION);
    setFullName(user.fullName);
    setUsername(user.username);
    setIsUsernameManuallyEdited(true);
    setRole(user.role);
    setBranchId(user.branchId || '');
    setPhone(formatPhoneNumber(user.phone || ''));
    setGoogleEmail(user.googleEmail || '');
    setIsActive(user.isActive !== false);
    resetPasswordFields();
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSelectSecretary = (key: string) => {
    setSelectedSecretaryKey(key);
    setFormError('');

    if (key === CUSTOM_NAME_OPTION) {
      if (!editingUser) {
        setFullName('');
      }
      return;
    }

    if (!key) {
      setFullName('');
      return;
    }

    const chosen = secretaryCandidates.find((c) => c.key === key);
    if (!chosen) return;

    const nextRole: Role = chosen.scope === 'VILLAGE' ? 'VILLAGE_OFFICER' : 'SCHOOL_OFFICER';
    setFullName(chosen.fullName);
    if (chosen.phone) {
      setPhone(formatPhoneNumber(chosen.phone));
    }
    setRole(nextRole);
    setBranchId(chosen.branchId);
    if (!editingUser && !isUsernameManuallyEdited) {
      setUsername(buildSuggestedUsername(chosen.branchName, nextRole));
    }
  };

  const handleRoleChange = (nextRole: Role) => {
    setRole(nextRole);
    const nextScope = getScopeForRole(nextRole);
    let nextBranchName = '';
    if (!nextScope) {
      setBranchId('');
    } else {
      const existingMatch = branches.find(
        (b) => b.id === branchId && getBranchScope(b) === nextScope
      );
      if (!existingMatch) {
        setBranchId('');
      } else {
        nextBranchName = existingMatch.name;
      }
    }
    if (!editingUser && !isUsernameManuallyEdited) {
      setUsername(buildSuggestedUsername(nextBranchName, nextRole));
    }
  };

  const handleBranchChange = (nextBranchId: string) => {
    setBranchId(nextBranchId);
    if (!editingUser && !isUsernameManuallyEdited) {
      const selectedBranch = branches.find((b) => b.id === nextBranchId);
      setUsername(buildSuggestedUsername(selectedBranch?.name || '', role));
    }
  };

  const handleGeneratePassword = (target: 'create' | 'reset') => {
    const temp = generateTemporaryPassword(8);
    if (target === 'create') {
      setPassword(temp);
      setConfirmPassword(temp);
      setShowPassword(true);
    } else {
      setResetNewPassword(temp);
      setResetConfirmPassword(temp);
      setShowResetPassword(true);
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable; user can select manually
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const cleanUsername = normalizeUsername(username.trim());

    if (!trimmedName) {
      setFormError('Vui lòng chọn Bí thư đoàn hoặc nhập họ và tên.');
      return;
    }
    if (!cleanUsername || cleanUsername.length < 3) {
      setFormError('Tên đăng nhập cần tối thiểu 3 ký tự (chữ thường không dấu, số hoặc dấu gạch dưới).');
      return;
    }
    if (cleanUsername === 'bt_thon_' || cleanUsername === 'bt_truong_') {
      setFormError('Vui lòng chọn chi đoàn phụ trách hoặc bổ sung tên đơn vị sau tiền tố tài khoản (VD: bt_thon_thanhlam).');
      return;
    }
    const duplicate = users.find(
      (u) => u.username.toLowerCase() === cleanUsername && u.id !== editingUser?.id
    );
    if (duplicate) {
      setFormError(`Tên đăng nhập "${cleanUsername}" đã tồn tại. Vui lòng chọn tên khác.`);
      return;
    }

    const phoneError = getPhoneValidationError(phone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }

    const usingDefaultCreatePassword =
      !editingUser && password === '' && confirmPassword === '';
    const usingDefaultResetPassword =
      Boolean(editingUser) &&
      isResettingPassword &&
      resetNewPassword === '' &&
      resetConfirmPassword === '';

    if (!editingUser) {
      if (!usingDefaultCreatePassword) {
        if (password.length < 4) {
          setFormError('Mật khẩu cần tối thiểu 4 ký tự (hoặc để trống để dùng mật khẩu mặc định).');
          return;
        }
        if (password !== confirmPassword) {
          setFormError('Xác nhận mật khẩu chưa khớp.');
          return;
        }
      }
    } else if (isResettingPassword && !usingDefaultResetPassword) {
      if (resetNewPassword.length < 4) {
        setFormError('Mật khẩu mới cần tối thiểu 4 ký tự (hoặc để trống để dùng mật khẩu mặc định).');
        return;
      }
      if (resetNewPassword !== resetConfirmPassword) {
        setFormError('Xác nhận mật khẩu mới chưa khớp.');
        return;
      }
    }

    if (editingUser && editingUser.id === 'u-1') {
      if (cleanUsername !== 'admin' || role !== 'ADMIN' || !isActive) {
        setFormError('Tài khoản Admin gốc (u-1) luôn giữ tên đăng nhập "admin", quyền Admin và trạng thái hoạt động.');
        return;
      }
    }

    if (
      editingUser &&
      editingUser.role === 'ADMIN' &&
      editingUser.isActive !== false &&
      activeAdminCount <= 1 &&
      (role !== 'ADMIN' || !isActive)
    ) {
      setFormError('Hệ thống phải có ít nhất 1 Quản trị viên (Admin) đang hoạt động.');
      return;
    }

    if (editingUser && editingUser.id === currentUser.id && !isActive) {
      setFormError('Không thể tạm khóa tài khoản đang sử dụng.');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanGoogleEmail = googleEmail.trim().toLowerCase();
      if (cleanGoogleEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanGoogleEmail)) {
        setFormError('Email Google chưa đúng định dạng (VD: ten@gmail.com).');
        return;
      }
      const effectiveRole: Role = editingUser?.id === 'u-1' ? 'ADMIN' : role;
      const effectiveUsername = editingUser?.id === 'u-1' ? 'admin' : cleanUsername;
      const effectiveIsActive = editingUser?.id === 'u-1' ? true : isActive;
      const basePayload = {
        fullName: trimmedName,
        username: effectiveUsername,
        role: effectiveRole,
        scope: getScopeForRole(effectiveRole),
        branchId: effectiveRole === 'ADMIN' ? undefined : branchId || undefined,
        phone: phone.trim() ? formatPhoneNumber(phone) : undefined,
        googleEmail: cleanGoogleEmail || undefined,
        isActive: effectiveIsActive,
      };

      const resolvedDefaultPassword = getDefaultPasswordForUsername(effectiveUsername);

      if (editingUser) {
        const nextRawPassword = usingDefaultResetPassword
          ? resolvedDefaultPassword
          : resetNewPassword;

        let editingOtherPasswordNotice = false;
        if (isResettingPassword) {
          if (editingUser.id === currentUser.id) {
            const pwRes = await updateCurrentAuthPassword(nextRawPassword);
            if ('message' in pwRes) {
              setFormError(pwRes.message);
              return;
            }
          } else {
            editingOtherPasswordNotice = true;
          }
        }

        const updatedPasswordMeta = isResettingPassword
          ? await hashPassword(nextRawPassword)
          : {
              passwordHash: editingUser.passwordHash,
              passwordSalt: editingUser.passwordSalt,
              passwordUpdatedAt: editingUser.passwordUpdatedAt,
            };

        onUpdateUser({
          ...editingUser,
          ...basePayload,
          ...updatedPasswordMeta,
        });

        if (editingOtherPasswordNotice) {
          showNotice(
            'success',
            `Đã cập nhật hồ sơ "${trimmedName}". Lưu ý: mật khẩu đăng nhập Firebase của tài khoản khác không thể ghi đè trực tiếp từ trình duyệt — nếu cán bộ quên mật khẩu, hãy khóa/xóa tài khoản cũ và tạo tên đăng nhập mới.`
          );
        } else {
          showNotice(
            'success',
            isResettingPassword
              ? usingDefaultResetPassword
                ? `Đã đổi mật khẩu cho "${trimmedName}" về mặc định (${resolvedDefaultPassword}).`
                : `Đã cập nhật tài khoản và đổi mật khẩu cho "${trimmedName}".`
              : `Đã cập nhật tài khoản "${trimmedName}".`
          );
        }
      } else {
        const rawCreatePassword = usingDefaultCreatePassword
          ? resolvedDefaultPassword
          : password;

        if (!cleanGoogleEmail) {
          const prov = await provisionOfficerAuthAccount(
            effectiveUsername,
            rawCreatePassword
          );
          const provAlreadyExists = 'alreadyExists' in prov && Boolean(prov.alreadyExists);
          if ('message' in prov && !provAlreadyExists) {
            setFormError(prov.message);
            return;
          }
        }

        const passwordMeta = await hashPassword(rawCreatePassword);
        onAddUser({
          ...basePayload,
          ...passwordMeta,
        });

        showNotice(
          'success',
          cleanGoogleEmail
            ? `Đã cấp quyền cho "${trimmedName}". Cán bộ có thể bấm "Đăng nhập bằng Google" bằng email ${cleanGoogleEmail} ngay.`
            : `Đã tạo tài khoản "${trimmedName}" (${getRoleLabel(effectiveRole)}).`
        );
      }

      setIsModalOpen(false);
    } catch {
      setFormError('Không thể lưu tài khoản lúc này. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.id === 'u-1') {
      showNotice('error', 'Không thể xóa tài khoản Admin gốc của hệ thống.');
      setPendingDelete(null);
      return;
    }
    if (pendingDelete.id === currentUser.id) {
      showNotice('error', 'Không thể xóa tài khoản đang đăng nhập.');
      setPendingDelete(null);
      return;
    }
    if (
      pendingDelete.role === 'ADMIN' &&
      pendingDelete.isActive !== false &&
      activeAdminCount <= 1
    ) {
      showNotice('error', 'Phải giữ lại ít nhất 1 Quản trị viên (Admin) đang hoạt động.');
      setPendingDelete(null);
      return;
    }
    onDeleteUser(pendingDelete.id);
    showNotice('success', `Đã xóa tài khoản "${pendingDelete.fullName}".`);
    setPendingDelete(null);
  };

  const handleExportAccounts = () => {
    if (filteredUsers.length === 0) {
      showNotice('error', 'Không có tài khoản nào để xuất.');
      return;
    }

    const csvEscape = (val: string | number | undefined | null) => {
      const text = String(val ?? '');
      return `"${text.replace(/"/g, '""')}"`;
    };

    const headers = [
      'STT',
      'Họ và tên',
      'Tên đăng nhập',
      'Vai trò',
      'Khối phụ trách',
      'Chi đoàn phụ trách',
      'Số điện thoại',
      'Trạng thái',
      'Mật khẩu (ghi chú)',
      'Chữ ký điện tử',
      'Con dấu',
    ];

    const rows = filteredUsers.map((u, idx) => {
      const assignedBranch = u.branchId
        ? branches.find((b) => b.id === u.branchId)
        : undefined;
      const groupLabel =
        u.role === 'ADMIN'
          ? 'Toàn xã (Trường & Thôn)'
          : u.role === 'SCHOOL_OFFICER'
            ? 'Khối nhà trường'
            : 'Khối thôn';
      const branchLabel =
        u.role === 'ADMIN'
          ? 'Tất cả chi đoàn'
          : assignedBranch
            ? assignedBranch.name
            : u.role === 'SCHOOL_OFFICER'
              ? 'Chưa gán chi đoàn cụ thể (tất cả chi đoàn trường)'
              : 'Chưa gán chi đoàn cụ thể (tất cả chi đoàn thôn)';
      const passwordNote = u.passwordHash
        ? 'Đã mã hóa bảo mật (không hiển thị)'
        : `Mặc định (${getDefaultPasswordForUsername(u.username)})`;

      return [
        idx + 1,
        u.fullName,
        u.username,
        getRoleLabel(u.role),
        groupLabel,
        branchLabel,
        u.phone ? formatPhoneNumber(u.phone) : '',
        u.isActive !== false ? 'Hoạt động' : 'Tạm khóa',
        passwordNote,
        u.signatureImage ? 'Đã tải lên' : 'Chưa có',
        u.stampImage ? 'Đã tải lên' : 'Chưa có',
      ]
        .map(csvEscape)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(csvEscape).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `danh-sach-tai-khoan-doan-xa-trung-kenh-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showNotice('success', `Đã xuất ${filteredUsers.length} tài khoản ra file Excel (.csv).`);
  };

  return (
    <div id="account-manager-root" className="space-y-6 text-left">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <UserCog className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Quản lý Tài khoản
            </h2>
            <p className="text-sm text-slate-500">
              Chọn bí thư từ danh sách đoàn, cấp tài khoản, mật khẩu, reset mật khẩu và phân rõ từng người phụ trách chi đoàn nào.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
          <button
            type="button"
            onClick={handleExportAccounts}
            className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất tài khoản
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm tài khoản
          </button>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            )}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider block">
            Tổng tài khoản
          </span>
          <span className="text-2xl font-extrabold text-slate-900">{stats.total}</span>
        </div>
        <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-indigo-500 tracking-wider block">
            Quản trị viên (Admin)
          </span>
          <span className="text-2xl font-extrabold text-indigo-700">{stats.admins}</span>
        </div>
        <div className="bg-white rounded-2xl border border-blue-200 p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-blue-500 tracking-wider block">
            Bí thư đoàn trường
          </span>
          <span className="text-2xl font-extrabold text-blue-700">{stats.school}</span>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs">
          <span className="text-[10px] font-bold uppercase text-emerald-600 tracking-wider block">
            Bí thư thôn
          </span>
          <span className="text-2xl font-extrabold text-emerald-700">{stats.village}</span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-grow">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo họ tên, tên đăng nhập, SĐT hoặc chi đoàn phụ trách..."
            className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl py-2.5 pl-10 pr-4 text-xs text-slate-800 outline-none transition-all"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'ALL' | Role)}
          className="lg:w-52 bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-700 outline-none"
        >
          <option value="ALL">Tất cả vai trò</option>
          <option value="ADMIN">Quản trị viên (Admin)</option>
          <option value="SCHOOL_OFFICER">Bí thư đoàn trường</option>
          <option value="VILLAGE_OFFICER">Bí thư thôn</option>
        </select>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="lg:w-64 bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-700 outline-none"
        >
          <option value="ALL">Tất cả chi đoàn phụ trách</option>
          <option value="ADMIN_ALL">Toàn xã (Admin)</option>
          <option value="UNASSIGNED">Chưa gán chi đoàn cụ thể</option>
          <optgroup label="Chi đoàn thôn">
            {branches
              .filter((b) => getBranchScope(b) === 'VILLAGE')
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </optgroup>
          <optgroup label="Chi đoàn nhà trường">
            {branches
              .filter((b) => getBranchScope(b) === 'SCHOOL')
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </optgroup>
        </select>
      </div>

      {/* Accounts Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-extrabold tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">STT</th>
                <th className="px-5 py-3.5">Bí thư / Người dùng</th>
                <th className="px-5 py-3.5">Vai trò</th>
                <th className="px-5 py-3.5">Chi đoàn phụ trách</th>
                <th className="px-5 py-3.5 text-center">Mật khẩu</th>
                <th className="px-5 py-3.5 text-center">Trạng thái</th>
                <th className="px-5 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400 italic">
                    Không tìm thấy tài khoản phù hợp.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user, idx) => {
                  const isCurrent = user.id === currentUser.id;
                  const active = user.isActive !== false;
                  const isOnlyAdmin =
                    user.role === 'ADMIN' && active && activeAdminCount <= 1;
                  const scopeDesc = getUserScopeDescription(user, branches);
                  const hasPassword = Boolean(user.passwordHash);

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-slate-400">{idx + 1}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{user.fullName}</span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[9px] font-extrabold uppercase">
                              Đang dùng
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-0.5 text-[11px] text-slate-400 flex-wrap">
                          <span className="font-mono">@{user.username}</span>
                          {user.googleEmail && (
                            <span className="font-mono text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                              {user.googleEmail}
                            </span>
                          )}
                          {user.phone && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Phone className="w-3 h-3" />
                              {formatPhoneNumber(user.phone)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${ROLE_BADGE_MAP[user.role]}`}
                        >
                          <Shield className="w-3 h-3" />
                          {getRoleLabel(user.role)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        {(() => {
                          const assignedBranch = user.branchId
                            ? branches.find((b) => b.id === user.branchId)
                            : undefined;
                          if (user.role === 'ADMIN') {
                            return (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <Shield className="w-3.5 h-3.5" />
                                  Toàn xã (Trường &amp; Thôn)
                                </span>
                              </div>
                            );
                          }
                          if (assignedBranch) {
                            const isVillage = getBranchScope(assignedBranch) === 'VILLAGE';
                            return (
                              <div className="space-y-0.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                    isVillage
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-blue-50 text-blue-800 border-blue-200'
                                  }`}
                                >
                                  {isVillage ? (
                                    <Home className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                                  ) : (
                                    <School className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                                  )}
                                  {assignedBranch.name}
                                </span>
                                <span className="block text-[10px] text-slate-400 font-medium pl-1">
                                  {isVillage ? 'Khối chi đoàn thôn' : 'Khối chi đoàn nhà trường'}
                                </span>
                              </div>
                            );
                          }
                          return (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                                Chưa gán chi đoàn cụ thể
                              </span>
                              <span className="block text-[10px] text-slate-400 font-medium pl-1">
                                Hiện xem: {scopeDesc}
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                            hasPassword
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          <KeyRound className="w-3 h-3" />
                          {hasPassword ? 'Đã thiết lập' : 'Chưa đặt'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                            active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          {active ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              Hoạt động
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" />
                              Tạm khóa
                            </>
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!isCurrent && active && (
                            <button
                              type="button"
                              onClick={() => onSwitchUser(user)}
                              title="Chuyển sang dùng tài khoản này"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white font-bold text-[11px] transition-all cursor-pointer"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              Dùng ngay
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            title="Sửa tài khoản / Reset mật khẩu"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 transition-all cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(user)}
                            disabled={user.id === 'u-1' || isCurrent || isOnlyAdmin}
                            title={
                              user.id === 'u-1'
                                ? 'Không thể xóa tài khoản Admin gốc'
                                : isCurrent
                                  ? 'Không thể xóa tài khoản đang dùng'
                                  : isOnlyAdmin
                                    ? 'Phải giữ lại ít nhất 1 Admin'
                                    : 'Xóa tài khoản'
                            }
                            className={`p-1.5 rounded-lg border transition-all ${
                              user.id === 'u-1' || isCurrent || isOnlyAdmin
                                ? 'border-slate-100 text-slate-300 cursor-not-allowed'
                                : 'border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 cursor-pointer'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>Hiển thị {filteredUsers.length} / {users.length} tài khoản</span>
          <span>Mật khẩu được mã hóa an toàn (SHA-256) và không lưu dạng chữ thường</span>
        </div>
      </div>

      {/* Grouped Branch Responsibility Overview */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
              Phân công tài khoản phụ trách theo từng Chi đoàn
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng hợp rõ từng chi đoàn thôn và chi đoàn nhà trường đang do tài khoản nào phụ trách.
            </p>
          </div>
          {branchAssignmentGroups.unassignedOfficers.length > 0 && (
            <button
              type="button"
              onClick={() => setBranchFilter('UNASSIGNED')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold self-start sm:self-center cursor-pointer transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {branchAssignmentGroups.unassignedOfficers.length} tài khoản chưa gán chi đoàn cụ thể
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Village branches */}
          <div className="space-y-2.5">
            <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              <Home className="w-4 h-4" />
              Chi đoàn thôn ({branchAssignmentGroups.village.length})
            </h4>
            <div className="space-y-2">
              {branchAssignmentGroups.village.length === 0 ? (
                <p className="text-xs text-slate-400 italic bg-slate-50 rounded-xl p-3 border border-slate-100">
                  Chưa có chi đoàn thôn nào.
                </p>
              ) : (
                branchAssignmentGroups.village.map(({ branch, accounts }) => (
                  <div
                    key={branch.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{branch.name}</p>
                      <p className="text-[10px] text-slate-500">
                        Bí thư danh mục: {branch.leader || 'Chưa cập nhật'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 sm:justify-end">
                      {accounts.length === 0 ? (
                        <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-500 border border-slate-200">
                          Chưa cấp tài khoản
                        </span>
                      ) : (
                        accounts.map((acc) => (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => openEditModal(acc)}
                            className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                              acc.isActive !== false
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                            title="Bấm để xem hoặc chỉnh sửa tài khoản"
                          >
                            <span>{acc.fullName}</span>
                            <span className="font-mono opacity-75">@{acc.username}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* School branches */}
          <div className="space-y-2.5">
            <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-blue-700">
              <School className="w-4 h-4" />
              Chi đoàn nhà trường ({branchAssignmentGroups.school.length})
            </h4>
            <div className="space-y-2">
              {branchAssignmentGroups.school.length === 0 ? (
                <p className="text-xs text-slate-400 italic bg-slate-50 rounded-xl p-3 border border-slate-100">
                  Chưa có chi đoàn nhà trường nào.
                </p>
              ) : (
                branchAssignmentGroups.school.map(({ branch, accounts }) => (
                  <div
                    key={branch.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{branch.name}</p>
                      <p className="text-[10px] text-slate-500">
                        Bí thư danh mục: {branch.leader || 'Chưa cập nhật'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 sm:justify-end">
                      {accounts.length === 0 ? (
                        <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-500 border border-slate-200">
                          Chưa cấp tài khoản
                        </span>
                      ) : (
                        accounts.map((acc) => (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => openEditModal(acc)}
                            className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                              acc.isActive !== false
                                ? 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                            title="Bấm để xem hoặc chỉnh sửa tài khoản"
                          >
                            <span>{acc.fullName}</span>
                            <span className="font-mono opacity-75">@{acc.username}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Permissions Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
          Quy định quyền hạn theo vai trò
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3.5 space-y-1">
            <span className="font-extrabold text-indigo-800 block">Quản trị viên (Admin)</span>
            <p className="text-indigo-700/90 leading-relaxed">
              Toàn quyền quản lý cả chi đoàn nhà trường và chi đoàn thôn, thêm/xóa chi đoàn, hồ sơ đoàn viên và quản lý tài khoản.
            </p>
          </div>
          <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-3.5 space-y-1">
            <span className="font-extrabold text-blue-800 block">Bí thư đoàn trường</span>
            <p className="text-blue-700/90 leading-relaxed">
              Truy cập đúng 6 mục: <strong>Tổng quan</strong>, <strong>Danh sách đoàn viên</strong>, <strong>Đoàn phí & Quỹ</strong>, <strong>Chuyển sinh hoạt</strong>, <strong>Đánh giá xếp loại</strong> và <strong>Hướng dẫn sử dụng</strong> thuộc Chi đoàn nhà trường (hoặc chi đoàn được gán).
            </p>
          </div>
          <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-3.5 space-y-1">
            <span className="font-extrabold text-emerald-800 block">Bí thư thôn</span>
            <p className="text-emerald-700/90 leading-relaxed">
              Truy cập đúng 6 mục: <strong>Tổng quan</strong>, <strong>Danh sách đoàn viên</strong>, <strong>Đoàn phí & Quỹ</strong>, <strong>Chuyển sinh hoạt</strong>, <strong>Đánh giá xếp loại</strong> và <strong>Hướng dẫn sử dụng</strong> thuộc Chi đoàn thôn (hoặc chi đoàn được gán).
            </p>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl my-8 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserCog className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-extrabold text-slate-900">
                  {editingUser ? 'Chỉnh sửa tài khoản' : 'Tạo tài khoản mới'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Chọn Bí thư đoàn */}
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                  Họ và tên (Chọn từ danh sách Bí thư đoàn) <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedSecretaryKey}
                  onChange={(e) => handleSelectSecretary(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                >
                  <option value="">-- Chọn Bí thư đoàn --</option>
                  {branchSecretaries.length > 0 && (
                    <optgroup label="Bí thư Chi đoàn (từ Danh sách Chi đoàn)">
                      {branchSecretaries.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.fullName} — {c.branchName} ({c.scope === 'VILLAGE' ? 'Thôn' : 'Trường'})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {memberSecretaries.length > 0 && (
                    <optgroup label="Bí thư / Phó Bí thư (từ Hồ sơ Đoàn viên)">
                      {memberSecretaries.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.fullName} — {c.positionLabel}, {c.branchName}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <option value={CUSTOM_NAME_OPTION}>+ Nhập họ tên khác...</option>
                </select>

                {selectedSecretaryKey === CUSTOM_NAME_OPTION && (
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nhập họ và tên người dùng..."
                    className="mt-2 w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs text-slate-800 outline-none"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-[11px] font-bold uppercase text-slate-500">
                      Tài khoản (Tên đăng nhập) <span className="text-rose-500">*</span>
                    </label>
                    {role !== 'ADMIN' && branchId && (
                      <button
                        type="button"
                        onClick={() => {
                          const selectedBranch = branches.find((b) => b.id === branchId);
                          if (!selectedBranch) return;
                          setUsername(buildSuggestedUsername(selectedBranch.name, role));
                          setIsUsernameManuallyEdited(false);
                          if (formError) setFormError('');
                        }}
                        className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        Theo chi đoàn
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={username}
                    disabled={editingUser?.id === 'u-1'}
                    onChange={(e) => {
                      setUsername(normalizeUsername(e.target.value));
                      setIsUsernameManuallyEdited(true);
                      if (formError) setFormError('');
                    }}
                    placeholder="vd: bt_thon_thanhlam"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white disabled:bg-slate-100 disabled:text-slate-500 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-800 outline-none"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Mặc định theo phân quyền: <span className="font-mono">bt_thon_</span> + tên thôn (VD: <span className="font-mono">bt_thon_thanhlam</span>)
                  </p>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={12}
                    value={phone}
                    onChange={(e) => {
                      setPhone(formatPhoneNumber(e.target.value));
                      if (formError) setFormError('');
                    }}
                    placeholder="0xxx.xxx.xxx"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-800 outline-none"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Đủ 10 số, tự định dạng <span className="font-mono">0xxx.xxx.xxx</span>
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                  Email Google (tùy chọn — để đăng nhập bằng Google ngay)
                </label>
                <input
                  type="email"
                  value={googleEmail}
                  onChange={(e) => {
                    setGoogleEmail(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="vd: canbo.trungkenh@gmail.com"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-800 outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Nhập Gmail của cán bộ để họ bấm &ldquo;Đăng nhập bằng Google&rdquo; là vào đúng chi đoàn ngay, không cần bật Email/Password.
                </p>
              </div>

              {/* Password section for CREATE */}
              {!editingUser && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-slate-600">
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                      Thiết lập mật khẩu
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const defaultPw = getDefaultPasswordForUsername(username);
                          setPassword(defaultPw);
                          setConfirmPassword(defaultPw);
                          setShowPassword(true);
                        }}
                        className="text-[11px] font-bold text-slate-600 hover:text-indigo-700 cursor-pointer"
                      >
                        Dùng mặc định
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGeneratePassword('create')}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Tạo ngẫu nhiên
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Mật khẩu
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Để trống để dùng mặc định"
                          autoComplete="new-password"
                          className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-xl pl-3 pr-16 py-2 text-xs text-slate-800 outline-none"
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          {password && (
                            <button
                              type="button"
                              onClick={() => handleCopyText(password, 'create')}
                              title="Sao chép mật khẩu"
                              className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                            >
                              {copiedKey === 'create' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Xác nhận mật khẩu
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Nhập lại nếu tự đặt"
                        autoComplete="new-password"
                        className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-600 bg-white border border-slate-200/80 rounded-xl px-3 py-2 leading-relaxed">
                    <strong className="text-slate-800">Ghi chú:</strong> Mật khẩu tự đặt tối thiểu 4 ký tự. Nếu để trống, hệ thống sẽ tự đặt mặc định là{' '}
                    <span className="font-mono font-bold text-indigo-700">
                      {getDefaultPasswordForUsername(username)}
                    </span>.
                  </p>
                </div>
              )}

              {/* Password RESET section for EDIT */}
              {editingUser && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-amber-900">
                        <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                        Mật khẩu tài khoản
                      </span>
                      <p className="text-[11px] text-amber-800/80 mt-0.5">
                        {editingUser.passwordHash
                          ? editingUser.passwordUpdatedAt
                            ? `Đã thiết lập (cập nhật: ${new Date(editingUser.passwordUpdatedAt).toLocaleDateString('vi-VN')})`
                            : 'Đã thiết lập mật khẩu'
                          : 'Tài khoản này chưa được đặt mật khẩu'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsResettingPassword((prev) => !prev);
                        setResetNewPassword('');
                        setResetConfirmPassword('');
                        setFormError('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                        isResettingPassword
                          ? 'bg-white border border-amber-300 text-amber-800 hover:bg-amber-100'
                          : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {isResettingPassword ? 'Hủy reset mật khẩu' : 'Reset mật khẩu'}
                    </button>
                  </div>

                  {isResettingPassword && (
                    <div className="pt-2 border-t border-amber-200/80 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-amber-900 font-semibold">
                          Nhập mật khẩu mới hoặc để trống để về mặc định:
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              const defaultPw = getDefaultPasswordForUsername(username);
                              setResetNewPassword(defaultPw);
                              setResetConfirmPassword(defaultPw);
                              setShowResetPassword(true);
                            }}
                            className="text-[11px] font-bold text-amber-800 hover:text-amber-950 cursor-pointer"
                          >
                            Dùng mặc định
                          </button>
                          <button
                            type="button"
                            onClick={() => handleGeneratePassword('reset')}
                            className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Tạo ngẫu nhiên
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-amber-900/80 mb-1">
                            Mật khẩu mới
                          </label>
                          <div className="relative">
                            <input
                              type={showResetPassword ? 'text' : 'password'}
                              value={resetNewPassword}
                              onChange={(e) => setResetNewPassword(e.target.value)}
                              placeholder="Để trống để dùng mặc định"
                              autoComplete="new-password"
                              className="w-full bg-white border border-amber-300 focus:border-indigo-500 rounded-xl pl-3 pr-16 py-2 text-xs text-slate-800 outline-none"
                            />
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                              {resetNewPassword && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(resetNewPassword, 'reset')}
                                  title="Sao chép mật khẩu mới"
                                  className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                                >
                                  {copiedKey === 'reset' ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setShowResetPassword((prev) => !prev)}
                                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {showResetPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-amber-900/80 mb-1">
                            Xác nhận mật khẩu mới
                          </label>
                          <input
                            type={showResetPassword ? 'text' : 'password'}
                            value={resetConfirmPassword}
                            onChange={(e) => setResetConfirmPassword(e.target.value)}
                            placeholder="Nhập lại nếu tự đặt"
                            autoComplete="new-password"
                            className="w-full bg-white border border-amber-300 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none"
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-amber-900 bg-white/90 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
                        <strong>Ghi chú:</strong> Mật khẩu mới tối thiểu 4 ký tự. Nếu để trống, hệ thống sẽ tự đặt mặc định là{' '}
                        <span className="font-mono font-bold text-indigo-700">
                          {getDefaultPasswordForUsername(username)}
                        </span>.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Vai trò <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={role}
                    disabled={editingUser?.id === 'u-1'}
                    onChange={(e) => handleRoleChange(e.target.value as Role)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white disabled:bg-slate-100 disabled:text-slate-500 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                  >
                    <option value="ADMIN">Quản trị viên (Admin)</option>
                    <option value="SCHOOL_OFFICER">Bí thư đoàn trường</option>
                    <option value="VILLAGE_OFFICER">Bí thư thôn</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Trạng thái
                  </label>
                  <select
                    value={isActive ? 'ACTIVE' : 'LOCKED'}
                    disabled={editingUser?.id === 'u-1'}
                    onChange={(e) => setIsActive(e.target.value === 'ACTIVE')}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white disabled:bg-slate-100 disabled:text-slate-500 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                  >
                    <option value="ACTIVE">Đang hoạt động</option>
                    <option value="LOCKED">Tạm khóa</option>
                  </select>
                </div>
              </div>

              {role !== 'ADMIN' && (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Chi đoàn phụ trách
                  </label>
                  <select
                    value={branchId}
                    onChange={(e) => handleBranchChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                  >
                    <option value="">
                      {role === 'VILLAGE_OFFICER'
                        ? 'Tất cả Chi đoàn thôn'
                        : 'Tất cả Chi đoàn nhà trường'}
                    </option>
                    {scopedBranchesForForm.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Nếu chọn một chi đoàn cụ thể, tài khoản này chỉ nhìn thấy và thao tác trên đoàn viên thuộc đúng chi đoàn đó.
                  </p>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-xs font-bold text-white shadow-sm cursor-pointer"
                >
                  {isSubmitting
                    ? 'Đang lưu...'
                    : editingUser
                      ? 'Lưu thay đổi'
                      : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Xác nhận xóa tài khoản
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Bạn có chắc muốn xóa tài khoản <strong>{pendingDelete.fullName}</strong> (
                  <span className="font-mono">@{pendingDelete.username}</span>) với vai trò{' '}
                  <strong>{getRoleLabel(pendingDelete.role)}</strong>? Hành động này không thể hoàn tác.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                Xóa tài khoản
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
