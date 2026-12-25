import React, { useState } from 'react';
import { DoanVien, ChiDoan, SystemUser, MemberStatus, DoanPhi, DanhGiaXepLoai } from '../types';
import { Search, Edit2, Trash2, Check, X, User, ShieldAlert, QrCode, CheckCircle2, AlertTriangle, CheckSquare } from 'lucide-react';
import { canAccessBranch, getRoleLabel, getRoleScopeLabel } from '../utils/permissions';
import {
  formatPhoneNumber,
  getPhoneValidationError,
  matchesPhoneSearch,
} from '../utils/phone';
import {
  getCccdValidationError,
  getMemberDisplayCode,
  matchBranchByHometown,
  ParsedQrMember,
  sanitizeCccd,
} from '../utils/qrMemberParser';
import QrScannerModal from './QrScannerModal';
import MemberProfileCardModal from './MemberProfileCardModal';

interface MemberManagerProps {
  members: DoanVien[];
  branches: ChiDoan[];
  users?: SystemUser[];
  fees?: DoanPhi[];
  evaluations?: DanhGiaXepLoai[];
  currentUser: SystemUser;
  onAddMember: (member: Omit<DoanVien, 'id' | 'createdAt'>) => void;
  onUpdateMember: (member: DoanVien) => void;
  onDeleteMember: (id: string) => void;
  onDeleteMembers?: (ids: string[]) => void;
}

export default function MemberManager({
  members,
  branches,
  users = [],
  fees = [],
  evaluations = [],
  currentUser,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onDeleteMembers,
}: MemberManagerProps) {
  // Queries
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Modal / Form toggle states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<DoanVien | null>(null);
  const [viewingMemberId, setViewingMemberId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DoanVien | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState<{
    mode: 'SELECTED' | 'ALL';
    ids: string[];
  } | null>(null);
  const [formError, setFormError] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Form input states
  const [cccd, setCccd] = useState('');
  const [cccdError, setCccdError] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [dob, setDob] = useState('2008-01-01');
  const [joinDate, setJoinDate] = useState('2024-03-26');
  const [position, setPosition] = useState('Đoàn viên');
  const [branchId, setBranchId] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [hometown, setHometown] = useState('');
  const [status, setStatus] = useState<MemberStatus>('ACTIVE');
  const [isNewMember, setIsNewMember] = useState(false);
  const [isPartyMember, setIsPartyMember] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrNotice, setQrNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const [autoBranchHint, setAutoBranchHint] = useState<{ type: 'matched' | 'missing'; text: string } | null>(null);

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    window.setTimeout(() => {
      setActionNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Pagination or visual limit
  const [displayCount, setDisplayCount] = useState(20);

  const isAdmin = currentUser.role === 'ADMIN';

  // Default branch inside current user's accessible scope
  const defaultBranchForUser = branches[0]?.id || '';

  const openAddForm = (openScannerImmediately = false) => {
    setEditingMember(null);
    setCccd('');
    setCccdError('');
    setFullName('');
    setGender('Nam');
    setDob('2008-01-01');
    setJoinDate(new Date().toISOString().slice(0, 10));
    setPosition('Đoàn viên');
    setBranchId(defaultBranchForUser);
    setPhone('');
    setPhoneError('');
    setEmail('');
    setHometown('');
    setStatus('ACTIVE');
    setIsNewMember(true);
    setIsPartyMember(false);
    setQrNotice(null);
    setAutoBranchHint(null);
    setIsFormOpen(true);
    if (openScannerImmediately) {
      setIsQrModalOpen(true);
    }
  };

  const applyHometownBranchMatch = (addressText: string) => {
    const { branch: matchedBranch, matchedVillageName } = matchBranchByHometown(
      addressText,
      branches
    );
    if (matchedBranch) {
      setBranchId(matchedBranch.id);
      setAutoBranchHint({
        type: 'matched',
        text: `Đã tự chọn chi đoàn "${matchedBranch.name}" theo quê quán.`,
      });
      return { matchedBranch, matchedVillageName };
    }
    if (matchedVillageName) {
      setAutoBranchHint({
        type: 'missing',
        text: `Quê quán thuộc ${matchedVillageName}, nhưng chi đoàn này chưa có trong Danh sách Chi đoàn. Vui lòng thêm mới hoặc chọn thủ công.`,
      });
      return { matchedBranch: null, matchedVillageName };
    }
    setAutoBranchHint(null);
    return { matchedBranch: null, matchedVillageName: undefined };
  };

  const handleQrDecoded = (parsed: ParsedQrMember) => {
    setIsQrModalOpen(false);
    if (parsed.cccd) {
      const cleanCccd = sanitizeCccd(parsed.cccd);
      setCccd(cleanCccd);
      setCccdError(getCccdValidationError(cleanCccd));
    }
    if (parsed.fullName) setFullName(parsed.fullName);
    if (parsed.dob) setDob(parsed.dob);
    if (parsed.gender) setGender(parsed.gender);

    let branchResult: { matchedBranch: ChiDoan | null; matchedVillageName?: string } = {
      matchedBranch: null,
    };
    if (parsed.hometown) {
      setHometown(parsed.hometown);
      branchResult = applyHometownBranchMatch(parsed.hometown);
    }

    const filledFields: string[] = [];
    if (parsed.cccd) filledFields.push('Số CCCD');
    if (parsed.fullName) filledFields.push('Họ tên');
    if (parsed.dob) filledFields.push('Ngày sinh');
    if (parsed.gender) filledFields.push('Giới tính');
    if (parsed.hometown) filledFields.push('Quê quán');

    if (branchResult.matchedBranch) {
      setQrNotice({
        type: 'success',
        text: `Đã quét QR thành công (${filledFields.join(', ')}) và tự động xếp về "${branchResult.matchedBranch.name}".`,
      });
    } else if (branchResult.matchedVillageName) {
      setQrNotice({
        type: 'warning',
        text: `Đã quét QR (${filledFields.join(', ')}). Quê quán thuộc ${branchResult.matchedVillageName} nhưng chi đoàn này chưa được tạo trong danh mục.`,
      });
    } else {
      setQrNotice({
        type: 'success',
        text: `Đã quét QR thành công (${filledFields.join(', ')}). Vui lòng kiểm tra lại chi đoàn sinh hoạt.`,
      });
    }
  };

  const openEditForm = (member: DoanVien) => {
    setEditingMember(member);
    setCccd(member.cccd || '');
    setCccdError('');
    setFormError('');
    setFullName(member.fullName || '');
    setGender(member.gender === 'Nữ' ? 'Nữ' : 'Nam');
    setDob(member.dob || '2008-01-01');
    setJoinDate(member.joinDate || new Date().toISOString().slice(0, 10));
    setPosition(member.position || 'Đoàn viên');
    const resolvedBranchId =
      member.branchId && branches.some((b) => b.id === member.branchId)
        ? member.branchId
        : branches[0]?.id || '';
    setBranchId(resolvedBranchId);
    setPhone(formatPhoneNumber(member.phone || ''));
    setPhoneError('');
    setEmail(member.email || '');
    setHometown(member.hometown || '');
    setStatus(member.status || 'ACTIVE');
    setIsNewMember(Boolean(member.isNewMember));
    setIsPartyMember(Boolean(member.isPartyMember));
    setQrNotice(null);
    setAutoBranchHint(null);
    setIsFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!fullName.trim()) {
      setFormError('Vui lòng nhập họ và tên đoàn viên.');
      return;
    }

    if (!branchId) {
      setFormError('Vui lòng chọn Chi đoàn sinh hoạt.');
      return;
    }

    const cleanCccd = sanitizeCccd(cccd);
    const cccdMsg = getCccdValidationError(cleanCccd);
    if (cccdMsg) {
      setCccdError(cccdMsg);
      setFormError(cccdMsg);
      return;
    }

    const validationMsg = getPhoneValidationError(phone);
    if (validationMsg) {
      setPhoneError(validationMsg);
      setFormError(validationMsg);
      return;
    }

    const dataPayload = {
      cccd: cleanCccd || undefined,
      fullName: fullName.trim(),
      gender,
      dob,
      joinDate,
      position,
      branchId,
      phone: formatPhoneNumber(phone),
      email: email.trim(),
      hometown: hometown.trim(),
      status,
      isNewMember,
      isPartyMember,
    };

    if (editingMember) {
      onUpdateMember({
        ...editingMember,
        ...dataPayload,
      });
      showNotice(`Đã lưu cập nhật hồ sơ đoàn viên "${dataPayload.fullName}".`);
    } else {
      onAddMember(dataPayload);
      showNotice(`Đã kết nạp đoàn viên "${dataPayload.fullName}".`);
    }
    setIsFormOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const deletedName = deleteTarget.fullName;
    const deletedId = deleteTarget.id;
    onDeleteMember(deletedId);
    setSelectedIds((prev) => prev.filter((id) => id !== deletedId));
    if (viewingMemberId === deletedId) {
      setViewingMemberId(null);
    }
    setDeleteTarget(null);
    showNotice(`Đã xóa đoàn viên "${deletedName}" khỏi hệ thống.`);
  };

  const handleConfirmBulkDelete = () => {
    if (!bulkDeleteTarget || bulkDeleteTarget.ids.length === 0) {
      setBulkDeleteTarget(null);
      return;
    }
    const idsToDelete = bulkDeleteTarget.ids;
    const deleteSet = new Set(idsToDelete);
    if (onDeleteMembers) {
      onDeleteMembers(idsToDelete);
    } else {
      idsToDelete.forEach((id) => onDeleteMember(id));
    }
    setSelectedIds((prev) => prev.filter((id) => !deleteSet.has(id)));
    if (viewingMemberId && deleteSet.has(viewingMemberId)) {
      setViewingMemberId(null);
    }
    setBulkDeleteTarget(null);
    showNotice(
      bulkDeleteTarget.mode === 'ALL'
        ? `Đã xóa toàn bộ ${idsToDelete.length} hồ sơ đoàn viên trong danh sách hiện tại.`
        : `Đã xóa ${idsToDelete.length} hồ sơ đoàn viên đã chọn.`
    );
  };

  // Check if current user has permission to edit this specific member
  const canEditMember = (memberBranchId: string) => {
    if (isAdmin) return true;
    const targetBranch = branches.find((b) => b.id === memberBranchId);
    if (!targetBranch) return false;
    return canAccessBranch(currentUser, targetBranch);
  };

  // Filter list
  const filteredMembers = members.filter((m) => {
    // 1. Search term (full text match)
    const searchDigits = searchTerm.replace(/\D/g, '');
    const matchesSearch =
      m.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (searchDigits.length > 0 && (m.cccd || '').includes(searchDigits)) ||
      matchesPhoneSearch(m.phone, searchTerm) ||
      m.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.hometown.toLowerCase().includes(searchTerm.toLowerCase());

    // 2. Branch Filter
    const matchesBranch = selectedBranch === 'ALL' || m.branchId === selectedBranch;

    // 3. Status Filter
    const matchesStatus = selectedStatus === 'ALL' || m.status === selectedStatus;

    return matchesSearch && matchesBranch && matchesStatus;
  });

  // Bulk selection helpers (scoped to filtered members the user can modify)
  const deletableFilteredIds = filteredMembers
    .filter((m) => canEditMember(m.branchId))
    .map((m) => m.id);
  const selectedSet = new Set(selectedIds);
  const selectedVisibleIds = deletableFilteredIds.filter((id) => selectedSet.has(id));
  const isAllSelected =
    deletableFilteredIds.length > 0 &&
    selectedVisibleIds.length === deletableFilteredIds.length;
  const hasActiveFilter =
    searchTerm.trim() !== '' || selectedBranch !== 'ALL' || selectedStatus !== 'ALL';

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      const visibleSet = new Set(deletableFilteredIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...deletableFilteredIds])));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div id="member-manager-root" className="space-y-6 text-left">
      {/* Upper stats bar & triggers */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Quản Lý Hồ Sơ Đoàn Viên</h2>
          <p className="text-sm text-gray-500">Tra cứu thông tin, thêm lý lịch đoàn viên mới kết nạp hoặc cập nhật tình trạng đoàn tịch cơ sở.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs bg-indigo-50 border border-indigo-100 text-indigo-700 px-3 py-1.5 rounded-full flex items-center gap-1">
            <Check className="w-3.5 h-3.5 text-indigo-600" />
            Nhìn thấy: <strong>{filteredMembers.length} hồ sơ</strong>
          </span>

          {deletableFilteredIds.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-bold transition-colors cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                {isAllSelected
                  ? 'Bỏ chọn tất cả'
                  : `Chọn tất cả (${deletableFilteredIds.length})`}
              </button>

              {selectedVisibleIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setBulkDeleteTarget({ mode: 'SELECTED', ids: selectedVisibleIds })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa đã chọn ({selectedVisibleIds.length})
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setBulkDeleteTarget({ mode: 'ALL', ids: deletableFilteredIds })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa tất cả ({deletableFilteredIds.length})
              </button>
            </>
          )}
        </div>
      </div>

      {actionNotice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            {actionNotice}
          </span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Advanced Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-gray-100 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2 relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Search className="h-4.5 w-4.5 text-slate-400" />
            </div>
            <input
              type="text"
              placeholder="Tìm kiếm theo Tên đoàn viên, Số CCCD, Quê quán, Điện thoại, Mã số..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl text-sm"
            />
          </div>

          <div>
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 select-indigo py-2 px-3 rounded-xl text-sm text-slate-700 font-medium"
            >
              <option value="ALL">Tất cả Chi đoàn</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 py-2 px-3 rounded-xl text-sm text-slate-700 font-medium"
            >
              <option value="ALL">Mọi trạng thái sinh hoạt</option>
              <option value="ACTIVE">Đang sinh hoạt (Active)</option>
              <option value="TRANSFERRED">Đã chuyển sinh hoạt (Transferred)</option>
              <option value="RETIRED">Đã trưởng thành Đoàn (Retired)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Adding/Editing Modal Drawer Sheet */}
      {isFormOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-100 animate-scale-up text-left">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3.5 mb-5">
              <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                <User className="text-indigo-600" />
                {editingMember ? 'Cập nhật thông tin đoàn viên' : 'Lập hồ sơ kết nạp Đoàn viên mới'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-gray-400 hover:text-gray-600 rounded-full p-1.5 hover:bg-slate-100 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="space-y-4">
              {formError && (
                <div className="rounded-xl p-3 border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}
              {/* Quick QR Scan Banner */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <QrCode className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-extrabold text-emerald-900">
                      Quét mã QR CCCD để nhập nhanh
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      Tự điền Số CCCD (Mã đoàn viên), Họ tên, Ngày sinh, Giới tính, Quê quán và tự xếp đúng Chi đoàn thôn theo quê quán.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer flex-shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Quét QR ngay
                </button>
              </div>

              {qrNotice && (
                <div
                  className={`rounded-xl p-3 border text-xs font-semibold flex items-start gap-2 ${
                    qrNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {qrNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  )}
                  <span>{qrNotice.text}</span>
                </div>
              )}

              {/* Branch Permission note if scoped officer role */}
              {!isAdmin && (
                <div className="bg-amber-50 rounded-xl p-3 border border-amber-100 text-amber-900 text-xs flex gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <span>
                    Bạn đang đăng nhập vai trò <strong>{getRoleLabel(currentUser.role)}</strong> — chỉ thao tác trong phạm vi <strong>{getRoleScopeLabel(currentUser.role)}</strong>.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Số CCCD (Mã số đoàn viên)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="Quét mã QR hoặc nhập tay đủ 12 số CCCD"
                    value={cccd}
                    onChange={(e) => {
                      const next = sanitizeCccd(e.target.value);
                      setCccd(next);
                      if (cccdError && (next.length === 12 || next.length === 0)) setCccdError('');
                    }}
                    onBlur={() => {
                      setCccdError(getCccdValidationError(cccd));
                    }}
                    className={`w-full bg-slate-50 border focus:bg-white rounded-xl px-3 py-2 text-sm font-mono outline-none ${
                      cccdError
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-indigo-500'
                    }`}
                  />
                  {cccdError ? (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">{cccdError}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-1 flex items-center justify-between gap-2">
                      <span>
                        Bắt buộc đủ <strong className="text-slate-600">12 chữ số</strong> (dùng làm Mã số đoàn viên).
                      </span>
                      {cccd.length > 0 && (
                        <span className={`font-mono font-bold ${cccd.length === 12 ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {cccd.length}/12 số
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Họ và tên đoàn viên <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="Nguyễn Văn A"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Giới tính <span className="text-red-500">*</span></label>
                  <div className="flex items-center gap-4 py-1.5">
                    <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                      <input
                        type="radio"
                        checked={gender === 'Nam'}
                        onChange={() => setGender('Nam')}
                        className="text-indigo-600 border-slate-300 focus:ring-indigo-500"
                      />
                      Nam
                    </label>
                    <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                      <input
                        type="radio"
                        checked={gender === 'Nữ'}
                        onChange={() => setGender('Nữ')}
                        className="text-indigo-600 border-slate-300 focus:ring-indigo-500"
                      />
                      Nữ
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Ngày sinh <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Ngày vào Đoàn <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    required
                    value={joinDate}
                    onChange={(e) => setJoinDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Chi đoàn sinh hoạt <span className="text-red-500">*</span></label>
                  <select
                    required
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Chức vụ trong tổ chức <span className="text-red-500">*</span></label>
                  <select
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="Đoàn viên">Đoàn viên</option>
                    <option value="Bí thư Chi đoàn">Bí thư Chi đoàn</option>
                    <option value="Phó Bí thư">Phó Bí thư</option>
                    <option value="Ủy viên BCH">Ủy viên BCH</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Số điện thoại liên hệ</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="0xxx.xxx.xxx"
                    value={phone}
                    onChange={(e) => {
                      setPhone(formatPhoneNumber(e.target.value));
                      if (phoneError) setPhoneError('');
                    }}
                    className={`w-full bg-slate-50 border focus:bg-white rounded-xl px-3 py-2 text-sm font-mono outline-none ${
                      phoneError
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-indigo-500'
                    }`}
                  />
                  {phoneError ? (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">{phoneError}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-1">
                      Đủ 10 số, tự định dạng <span className="font-mono">0xxx.xxx.xxx</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Hộp thư điện tử (Email)</label>
                  <input
                    type="email"
                    placeholder="ten.doanvien@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Quê quán / Địa chỉ thường trú
                  </label>
                  <input
                    type="text"
                    placeholder="VD: Thôn Thanh Lâm, Xã Trung Kênh, Lương Tài, Bắc Ninh"
                    value={hometown}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHometown(val);
                      applyHometownBranchMatch(val);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm"
                  />
                  {autoBranchHint && (
                    <p
                      className={`text-[11px] font-semibold mt-1 flex items-center gap-1 ${
                        autoBranchHint.type === 'matched' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {autoBranchHint.type === 'matched' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                      )}
                      <span>{autoBranchHint.text}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Tình trạng Đoàn tịch</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MemberStatus)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="ACTIVE">Đang sinh hoạt tại Chi đoàn</option>
                    <option value="TRANSFERRED">Đã chuyển đi (Transferred)</option>
                    <option value="RETIRED">Trưởng thành Đoàn (Retired)</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-5">
                  <label htmlFor="chk-new-rec" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      id="chk-new-rec"
                      checked={isNewMember}
                      onChange={(e) => setIsNewMember(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                    />
                    Kết nạp mới năm nay
                  </label>
                  <label htmlFor="chk-party-member" className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer">
                    <input
                      type="checkbox"
                      id="chk-party-member"
                      checked={isPartyMember}
                      onChange={(e) => setIsPartyMember(e.target.checked)}
                      className="w-4 h-4 text-rose-600 border-rose-300 rounded focus:ring-rose-500"
                    />
                    Là Đảng viên
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 mt-6">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-medium transition-all"
                >
                  Đóng lại
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-sm font-medium transition-all"
                >
                  {editingMember ? 'Lưu cập nhật' : 'Xác nhận Kết nạp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Member Profile & Union Card Modal */}
      {viewingMemberId && (() => {
        const target = members.find((m) => m.id === viewingMemberId);
        if (!target) return null;
        const targetBranch = branches.find((b) => b.id === target.branchId);
        return (
          <MemberProfileCardModal
            member={target}
            branch={targetBranch}
            users={users}
            fees={fees}
            evaluations={evaluations}
            onClose={() => setViewingMemberId(null)}
            onUpdateMember={onUpdateMember}
          />
        );
      })()}

      {/* Delete Confirmation Modal (avoids blocked window.confirm in iframe) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Xác nhận xóa đoàn viên
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Bạn có chắc muốn xóa hồ sơ đoàn viên{' '}
                  <strong className="text-slate-900">&ldquo;{deleteTarget.fullName}&rdquo;</strong>{' '}
                  ({getMemberDisplayCode(deleteTarget)}) khỏi hệ thống? Thao tác này không thể hoàn tác.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {bulkDeleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setBulkDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {bulkDeleteTarget.mode === 'ALL'
                    ? 'Xác nhận xóa tất cả hồ sơ'
                    : 'Xác nhận xóa các hồ sơ đã chọn'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Bạn có chắc muốn xóa{' '}
                  <strong className="text-rose-700">{bulkDeleteTarget.ids.length} hồ sơ đoàn viên</strong>
                  {bulkDeleteTarget.mode === 'ALL' && hasActiveFilter
                    ? ' đang hiển thị theo bộ lọc hiện tại'
                    : bulkDeleteTarget.mode === 'ALL'
                      ? ' khỏi hệ thống'
                      : ' đã được đánh dấu chọn'}
                  ? Thao tác này không thể hoàn tác.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBulkDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xác nhận xóa ({bulkDeleteTarget.ids.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Members Directory table list */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-sans text-sm">
            <thead>
              <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-gray-100 text-[12px] uppercase tracking-wider">
                <th className="py-3 pl-4 pr-2 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    disabled={deletableFilteredIds.length === 0}
                    onChange={handleToggleSelectAll}
                    aria-label="Chọn tất cả hồ sơ đoàn viên"
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed"
                  />
                </th>
                <th className="py-3 px-4">Tên & Thông tin cơ bản</th>
                <th className="py-3 px-4">Chi đoàn</th>
                <th className="py-3 px-4">Chức danh</th>
                <th className="py-3 px-4">Điện thoại / Địa chỉ</th>
                <th className="py-3 px-4">Ngày kết nạp</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100/70">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 italic">
                    Không tìm thấy đoàn viên nào khớp với điều kiện lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredMembers.slice(0, displayCount).map((member) => {
                  const branchName = branches.find((b) => b.id === member.branchId)?.name || 'Chưa xếp Chi đoàn';
                  const hasModifyPermission = canEditMember(member.branchId);
                  const isRowSelected = selectedSet.has(member.id);

                  return (
                    <tr
                      id={`member-row-${member.id}`}
                      key={member.id}
                      className={`transition-all font-sans ${
                        isRowSelected ? 'bg-indigo-50/50 hover:bg-indigo-50/80' : 'hover:bg-slate-50/50'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 text-center">
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          disabled={!hasModifyPermission}
                          onChange={() => handleToggleSelectOne(member.id)}
                          aria-label={`Chọn hồ sơ ${member.fullName}`}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-indigo-600 flex items-center justify-center font-bold text-xs uppercase" title={member.fullName}>
                            {member.fullName.charAt(0)}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-slate-900">{member.fullName}</span>
                              {member.isPartyMember && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-extrabold uppercase">
                                  Đảng viên
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400 font-mono block">
                              Mã (CCCD): {getMemberDisplayCode(member)} • {member.gender}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-semibold text-indigo-600">{branchName}</span>
                      </td>

                      <td className="py-3 px-4 text-xs font-semibold text-indigo-600">
                        <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">
                          {member.position}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-700 block text-xs font-mono">{member.phone ? formatPhoneNumber(member.phone) : '(Không có)'}</span>
                        <span className="text-slate-400 text-[11px] block truncate max-w-[150px]">{member.hometown || 'Chưa nhập'}</span>
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                        {member.joinDate}
                      </td>

                      <td className="py-3 px-4">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold inline-block text-center ${
                          member.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' :
                          member.status === 'TRANSFERRED' ? 'bg-amber-50 text-amber-600 border border-amber-100' :
                          'bg-slate-200 text-slate-600'
                        }`}>
                          {member.status === 'ACTIVE' ? 'Đang hoạt động' : member.status === 'TRANSFERRED' ? 'Chuyển đi' : 'Trưởng thành'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setViewingMemberId(member.id)}
                            className="p-1.5 px-2.5 text-xs bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            title="Xem hồ sơ và Thẻ đoàn viên"
                          >
                            <User className="w-3.5 h-3.5" /> Xem
                          </button>

                          {hasModifyPermission ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(member)}
                                className="p-1.5 px-2.5 text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                                title="Chỉnh sửa lý lịch"
                              >
                                <Edit2 className="w-3.5 h-3.5" /> Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(member)}
                                className="p-1.5 px-2.5 text-xs bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                                title="Xóa vĩnh viễn"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Xóa
                              </button>
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-400 bg-slate-50 px-2 py-1 rounded border border-slate-100 cursor-not-allowed">Chỉ xem</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filteredMembers.length > displayCount && (
          <div className="p-3 bg-slate-50/70 border-t border-slate-100 text-center">
            <button
              onClick={() => setDisplayCount((prev) => prev + 20)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Hiển thị thêm (Hiện tại: +20 dòng)
            </button>
          </div>
        )}
      </div>

      {/* QR CCCD Scanner Modal */}
      {isQrModalOpen && (
        <QrScannerModal
          onClose={() => setIsQrModalOpen(false)}
          onDecoded={handleQrDecoded}
        />
      )}
    </div>
  );
}
