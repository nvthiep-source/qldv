import React, { useState } from 'react';
import { BranchScope, ChiDoan, DoanVien, SystemUser } from '../types';
import {
  Plus,
  Edit2,
  Trash2,
  Users,
  Phone,
  Shield,
  FileText,
  Check,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  canAccessBranch,
  getBranchScope,
  getBranchScopeBadge,
  getRoleLabel,
  getRoleScopeLabel,
} from '../utils/permissions';
import { formatPhoneNumber, getPhoneValidationError } from '../utils/phone';

interface BranchManagerProps {
  branches: ChiDoan[];
  members: DoanVien[];
  currentUser: SystemUser;
  onAddBranch: (branch: Omit<ChiDoan, 'id'>) => void;
  onUpdateBranch: (branch: ChiDoan) => void;
  onDeleteBranch: (id: string) => void;
}

const CUSTOM_BRANCH_OPTION = '__CUSTOM__';

const PRESET_BRANCHES: Array<{ name: string; scope: BranchScope }> = [
  { name: 'Chi đoàn Thôn Thanh Lâm', scope: 'VILLAGE' },
  { name: 'Chi đoàn Thôn Cường Tráng', scope: 'VILLAGE' },
  { name: 'Chi đoàn Thôn An Trụ', scope: 'VILLAGE' },
  { name: 'Chi đoàn Thôn Lôi Châu', scope: 'VILLAGE' },
  { name: 'Chi đoàn Thôn Bồng Lai', scope: 'VILLAGE' },
  { name: 'Chi đoàn Trường Mầm non Trung Kênh', scope: 'SCHOOL' },
  { name: 'Chi đoàn Trường Mầm non An Thịnh', scope: 'SCHOOL' },
  { name: 'Chi đoàn Trường Mầm non An Tập', scope: 'SCHOOL' },
  { name: 'Chi đoàn Trường Tiểu học Trung Kênh', scope: 'SCHOOL' },
  { name: 'Chi đoàn Trường THCS Trung Kênh', scope: 'SCHOOL' },
  { name: 'Chi đoàn Trường THPT Lương Tài 2', scope: 'SCHOOL' },
];

export default function BranchManager({
  branches,
  members,
  currentUser,
  onAddBranch,
  onUpdateBranch,
  onDeleteBranch,
}: BranchManagerProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingBranch, setEditingBranch] = useState<ChiDoan | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ChiDoan | null>(null);
  const [selectedBranchForMembers, setSelectedBranchForMembers] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form states
  const [selectedBranchPreset, setSelectedBranchPreset] = useState('');
  const [name, setName] = useState('');
  const [leader, setLeader] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<BranchScope>('SCHOOL');
  const [formError, setFormError] = useState('');

  const isAdmin = currentUser.role === 'ADMIN';

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const resetForm = () => {
    setSelectedBranchPreset('');
    setName('');
    setLeader('');
    setContactPhone('');
    setDescription('');
    setFormError('');
    setScope(currentUser.role === 'VILLAGE_OFFICER' ? 'VILLAGE' : 'SCHOOL');
  };

  const closeModal = () => {
    setIsAdding(false);
    setEditingBranch(null);
    resetForm();
  };

  const handleOpenAdd = () => {
    setEditingBranch(null);
    resetForm();
    setIsAdding(true);
  };

  const handleStartEdit = (branch: ChiDoan) => {
    setIsAdding(false);
    setEditingBranch(branch);
    const matchedPreset = PRESET_BRANCHES.find(
      (p) => p.name.toLowerCase() === branch.name.trim().toLowerCase()
    );
    setSelectedBranchPreset(matchedPreset ? matchedPreset.name : CUSTOM_BRANCH_OPTION);
    setName(branch.name);
    setLeader(branch.leader || '');
    setContactPhone(formatPhoneNumber(branch.contactPhone || ''));
    setDescription(branch.description || '');
    setScope(getBranchScope(branch));
    setFormError('');
  };

  const handleSelectBranchPreset = (value: string) => {
    setSelectedBranchPreset(value);
    setFormError('');
    if (value === CUSTOM_BRANCH_OPTION) {
      if (!editingBranch) {
        setName('');
      }
      return;
    }
    if (!value) {
      setName('');
      return;
    }
    const preset = PRESET_BRANCHES.find((p) => p.name === value);
    if (preset) {
      setName(preset.name);
      if (isAdmin) {
        setScope(preset.scope);
      }
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError(
        selectedBranchPreset === CUSTOM_BRANCH_OPTION
          ? 'Vui lòng nhập tên Chi đoàn mới.'
          : 'Vui lòng chọn Chi đoàn hoặc chọn "Thêm mới" để nhập tên.'
      );
      return;
    }
    const phoneError = getPhoneValidationError(contactPhone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }
    const formattedPhone = formatPhoneNumber(contactPhone);
    onAddBranch({
      name: trimmedName,
      leader: leader.trim(),
      contactPhone: formattedPhone,
      description: description.trim(),
      scope: isAdmin ? scope : currentUser.role === 'VILLAGE_OFFICER' ? 'VILLAGE' : 'SCHOOL',
    });
    closeModal();
    showNotice('success', `Đã thêm mới chi đoàn "${trimmedName}".`);
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBranch) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Vui lòng nhập tên Chi đoàn.');
      return;
    }
    const phoneError = getPhoneValidationError(contactPhone);
    if (phoneError) {
      setFormError(phoneError);
      return;
    }
    const formattedPhone = formatPhoneNumber(contactPhone);
    onUpdateBranch({
      id: editingBranch.id,
      name: trimmedName,
      leader: leader.trim(),
      contactPhone: formattedPhone,
      description: description.trim(),
      scope: isAdmin ? scope : getBranchScope(editingBranch),
    });
    closeModal();
    showNotice('success', `Đã cập nhật chi đoàn "${trimmedName}".`);
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const deletedName = pendingDelete.name;
    onDeleteBranch(pendingDelete.id);
    if (selectedBranchForMembers === pendingDelete.id) {
      setSelectedBranchForMembers(null);
    }
    setPendingDelete(null);
    showNotice('success', `Đã xóa chi đoàn "${deletedName}".`);
  };

  const canEditBranch = (branch: ChiDoan) => {
    return canAccessBranch(currentUser, branch);
  };

  return (
    <div id="branch-manager-root" className="space-y-6 animate-fade-in text-left">
      {/* Header section with permissions status */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 uppercase">DANH SÁCH CHI ĐOÀN XÃ TRUNG KÊNH</h2>
          <p className="text-sm text-gray-500">
            Xem và hiệu chỉnh danh mục Chi đoàn cơ sở, phân nhóm đoàn viên sinh hoạt tự động.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs bg-slate-100 border border-slate-200 text-slate-700 px-3 py-1.5 rounded-full flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-indigo-600" />
            <span>
              <strong>{getRoleLabel(currentUser.role)}</strong> • {getRoleScopeLabel(currentUser.role)}
            </span>
          </span>
          {isAdmin && (
            <button
              id="btn-add-branch-trigger"
              type="button"
              onClick={handleOpenAdd}
              className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4 py-2 text-sm font-medium transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> THÊM CHI ĐOÀN MỚI
            </button>
          )}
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
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Branches grid list */}
      {branches.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-sm text-slate-500">
          Chưa có chi đoàn nào thuộc phạm vi <strong>{getRoleScopeLabel(currentUser.role)}</strong>. Quản trị viên (Admin) có thể thêm mới chi đoàn.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {branches.map((branch) => {
            const branchMembers = members.filter((m) => m.branchId === branch.id);
            const activeMembersCount = branchMembers.filter((m) => m.status === 'ACTIVE').length;
            const hasEditPermission = canEditBranch(branch);
            const scopeBadge = getBranchScopeBadge(getBranchScope(branch));

            return (
              <div
                id={`branch-${branch.id}`}
                key={branch.id}
                className="bg-white rounded-2xl p-5 border border-slate-100 hover:border-indigo-100 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div className="bg-indigo-50 p-2.5 rounded-xl text-indigo-600">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="flex gap-1.5">
                      {hasEditPermission ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(branch)}
                            className="p-1.5 px-2.5 text-xs font-semibold bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            title="Chỉnh sửa Chi đoàn và số điện thoại"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Sửa
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(branch)}
                              className="p-1.5 px-2.5 text-xs font-semibold bg-red-50 text-red-600 hover:bg-red-100 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                              title="Xóa Chi đoàn"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Xóa
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] bg-slate-50 border border-slate-100 text-slate-400 px-2 py-0.5 rounded-md">
                          Chỉ xem
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mb-1.5">
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${scopeBadge.className}`}
                    >
                      {scopeBadge.label}
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900 text-lg mb-1">{branch.name}</h3>
                  <p className="text-xs text-gray-500 mb-3 ml-0.5 font-medium flex items-center gap-1">
                    <strong>Bí thư:</strong> {branch.leader || 'Chưa chỉ định'}
                  </p>

                  {branch.description && (
                    <p className="text-xs text-gray-600 bg-slate-50 p-2 rounded-lg border border-slate-100 mb-4 italic">
                      &ldquo;{branch.description}&rdquo;
                    </p>
                  )}
                </div>

                <div>
                  {/* Stats bar */}
                  <div className="grid grid-cols-2 gap-2 text-center bg-slate-50 rounded-xl p-2.5 mb-4 border border-slate-100">
                    <div>
                      <span className="block text-[10px] uppercase font-bold text-slate-400">
                        Đoàn viên
                      </span>
                      <span className="text-sm font-extrabold text-slate-800">
                        {branchMembers.length} người
                      </span>
                    </div>
                    <div className="border-l border-slate-200">
                      <span className="block text-[10px] uppercase font-bold text-slate-400">
                        Đang sinh hoạt
                      </span>
                      <span className="text-sm font-extrabold text-emerald-600">
                        {activeMembersCount} người
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    <span className="truncate font-mono">
                      {branch.contactPhone ? formatPhoneNumber(branch.contactPhone) : 'Không có SĐT liên hệ'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedBranchForMembers(
                        selectedBranchForMembers === branch.id ? null : branch.id
                      )
                    }
                    className="w-full mt-4 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {selectedBranchForMembers === branch.id
                      ? 'Thu gọn danh sách'
                      : 'Xem danh bạ đoàn viên'}
                  </button>
                </div>

                {/* Sub list of members if expanded */}
                {selectedBranchForMembers === branch.id && (
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 max-h-48 overflow-y-auto animate-fade-in text-xs">
                    <p className="font-bold text-gray-700">Danh sách đoàn viên:</p>
                    {branchMembers.length === 0 ? (
                      <p className="text-slate-400 italic">Chưa có đoàn viên nào tham gia.</p>
                    ) : (
                      branchMembers.map((m) => (
                        <div
                          key={m.id}
                          className="flex justify-between items-center bg-slate-50 p-1.5 rounded border border-slate-200/55"
                        >
                          <span>
                            <strong>{m.fullName}</strong>{' '}
                            {m.position !== 'Đoàn viên' && (
                              <span className="text-[10px] bg-red-50 text-red-600 px-1.5 py-0.5 rounded ml-1 font-semibold">
                                {m.position}
                              </span>
                            )}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                              m.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-600'
                                : m.status === 'TRANSFERRED'
                                  ? 'bg-amber-50 text-amber-600'
                                  : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {m.status === 'ACTIVE'
                              ? 'Đang SH'
                              : m.status === 'TRANSFERRED'
                                ? 'Đã chuyển'
                                : 'Trưởng thành'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Centered Add / Edit Modal */}
      {(isAdding || editingBranch) && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl my-8 overflow-hidden animate-scale-up">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  {isAdding ? <Plus className="w-5 h-5" /> : <Edit2 className="w-4 h-4" />}
                </div>
                <h3 className="font-bold text-gray-900 text-base sm:text-lg">
                  {isAdding ? 'Tạo mới Chi đoàn cơ sở' : `Chỉnh sửa: ${editingBranch?.name}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={isAdding ? handleCreate : handleUpdate} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Tên Chi đoàn <span className="text-red-500">*</span>
                  </label>
                  <select
                    required={selectedBranchPreset !== CUSTOM_BRANCH_OPTION}
                    value={selectedBranchPreset}
                    onChange={(e) => handleSelectBranchPreset(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-sm outline-none"
                  >
                    <option value="">-- Chọn chi đoàn --</option>
                    <optgroup label="Chi đoàn thôn">
                      {PRESET_BRANCHES.filter((p) => p.scope === 'VILLAGE').map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Chi đoàn nhà trường">
                      {PRESET_BRANCHES.filter((p) => p.scope === 'SCHOOL').map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                    <option value={CUSTOM_BRANCH_OPTION}>+ Thêm mới (tự nhập tên chi đoàn)</option>
                  </select>
                  {selectedBranchPreset === CUSTOM_BRANCH_OPTION && (
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder="Nhập tên Chi đoàn mới..."
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (formError) setFormError('');
                      }}
                      className="w-full mt-2 bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-sm outline-none"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Phân loại chi đoàn
                  </label>
                  <select
                    disabled={!isAdmin}
                    value={scope}
                    onChange={(e) => setScope(e.target.value as BranchScope)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-sm disabled:opacity-70 outline-none"
                  >
                    <option value="SCHOOL">Chi đoàn nhà trường</option>
                    <option value="VILLAGE">Chi đoàn thôn</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Họ tên Bí thư Chi đoàn
                  </label>
                  <input
                    type="text"
                    placeholder="Họ và tên Bí thư"
                    value={leader}
                    onChange={(e) => setLeader(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Số điện thoại liên hệ
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="0xxx.xxx.xxx"
                    value={contactPhone}
                    onChange={(e) => {
                      setContactPhone(formatPhoneNumber(e.target.value));
                      if (formError) setFormError('');
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-sm font-mono outline-none"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Đủ 10 số, tự định dạng <span className="font-mono">0xxx.xxx.xxx</span>
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Mô tả tóm tắt
                </label>
                <textarea
                  rows={2}
                  placeholder="Mô tả thông tin chi đoàn (Xếp loại năm học, số hiệu,...)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-sm outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeModal}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {isAdding ? 'Lưu Chi đoàn' : 'Cập nhật thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-Page Delete Confirmation Modal (avoids iframe-blocked window.confirm) */}
      {pendingDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Xác nhận xóa chi đoàn
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Bạn có chắc muốn xóa chi đoàn <strong>{pendingDelete.name}</strong>? Hồ sơ các đoàn viên thuộc chi đoàn này vẫn được giữ nguyên, nhưng sẽ để trống chi đoàn.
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
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                Xóa chi đoàn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
