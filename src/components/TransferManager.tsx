import React, { useState } from 'react';
import { ChuyenSinhHoat, DoanVien, ChiDoan, TransferType, TransferStatus } from '../types';
import {
  ArrowLeftRight,
  CheckCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Plus,
  Edit2,
  Trash2,
  X,
  AlertTriangle,
} from 'lucide-react';

interface TransferManagerProps {
  transfers: ChuyenSinhHoat[];
  members: DoanVien[];
  branches: ChiDoan[];
  onAddTransfer: (transfer: Omit<ChuyenSinhHoat, 'id' | 'status'>) => void;
  onUpdateTransfer: (updated: ChuyenSinhHoat) => void;
  onDeleteTransfer: (id: string) => void;
  onProcessTransfer: (id: string, status: TransferStatus, note?: string) => void;
}

export default function TransferManager({
  transfers,
  members,
  branches,
  onAddTransfer,
  onUpdateTransfer,
  onDeleteTransfer,
  onProcessTransfer,
}: TransferManagerProps) {
  const [isAdding, setIsAdding] = useState(false);

  // Add form states
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [transferType, setTransferType] = useState<TransferType>('OUTGOING');
  const [fromUnit, setFromUnit] = useState('Chi đoàn 12A1 - THPT X');
  const [toUnit, setToUnit] = useState('');
  const [transferDate, setTransferDate] = useState('2026-06-01');
  const [note, setNote] = useState('');

  // Process states
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [processNote, setProcessNote] = useState('');

  // Edit modal states
  const [editingTransfer, setEditingTransfer] = useState<ChuyenSinhHoat | null>(null);
  const [editMemberId, setEditMemberId] = useState('');
  const [editType, setEditType] = useState<TransferType>('OUTGOING');
  const [editFromUnit, setEditFromUnit] = useState('');
  const [editToUnit, setEditToUnit] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState<TransferStatus>('PENDING');
  const [editNote, setEditNote] = useState('');
  const [editError, setEditError] = useState('');

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<ChuyenSinhHoat | null>(null);

  // Inline feedback notice
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const currentActiveMembers = members.filter((m) => m.status === 'ACTIVE');

  // Submit new transfer
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId || !fromUnit || !toUnit) return;

    onAddTransfer({
      memberId: selectedMemberId,
      transferType,
      fromUnit: fromUnit.trim(),
      toUnit: toUnit.trim(),
      transferDate,
      note: note.trim(),
    });

    setIsAdding(false);
    setSelectedMemberId('');
    setToUnit('');
    setNote('');
    showNotice('success', 'Đã lập hồ sơ yêu cầu chuyển sinh hoạt mới.');
  };

  const handleProcessAction = (id: string, statusDetail: TransferStatus) => {
    onProcessTransfer(id, statusDetail, processNote);
    setProcessingId(null);
    setProcessNote('');
    showNotice(
      'success',
      statusDetail === 'APPROVED'
        ? 'Đã phê duyệt hồ sơ chuyển sinh hoạt.'
        : 'Đã từ chối hồ sơ chuyển sinh hoạt.'
    );
  };

  const openEditModal = (record: ChuyenSinhHoat) => {
    setEditingTransfer(record);
    setEditMemberId(record.memberId);
    setEditType(record.transferType);
    setEditFromUnit(record.fromUnit);
    setEditToUnit(record.toUnit);
    setEditDate(record.transferDate);
    setEditStatus(record.status);
    setEditNote(record.note || '');
    setEditError('');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTransfer) return;

    if (!editMemberId) {
      setEditError('Vui lòng chọn đoàn viên liên quan.');
      return;
    }
    if (!editFromUnit.trim()) {
      setEditError('Vui lòng nhập đơn vị chuyển đi (nguồn).');
      return;
    }
    if (!editToUnit.trim()) {
      setEditError('Vui lòng nhập đơn vị tiếp nhận (đích).');
      return;
    }
    if (!editDate) {
      setEditError('Vui lòng chọn ngày thực hiện chuyển dịch.');
      return;
    }

    onUpdateTransfer({
      ...editingTransfer,
      memberId: editMemberId,
      transferType: editType,
      fromUnit: editFromUnit.trim(),
      toUnit: editToUnit.trim(),
      transferDate: editDate,
      status: editStatus,
      note: editNote.trim(),
    });

    setEditingTransfer(null);
    setEditError('');
    showNotice('success', `Đã cập nhật hồ sơ điều chuyển ${editingTransfer.id}.`);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (processingId === deleteTarget.id) {
      setProcessingId(null);
      setProcessNote('');
    }
    onDeleteTransfer(deleteTarget.id);
    showNotice('success', `Đã xóa hồ sơ điều chuyển ${deleteTarget.id}.`);
    setDeleteTarget(null);
  };

  return (
    <div id="transfer-manager-root" className="space-y-6 text-left">
      {/* Title block */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Điều Chuyển Sinh Hoạt Đoàn</h2>
          <p className="text-sm text-gray-500">
            Tiếp nhận hồ sơ chuyển sinh hoạt Đoàn từ nơi khác đến, hoặc làm thủ tục chuyển đi cho đoàn viên ra trường.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding(!isAdding)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4 py-2.5 text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" /> LẬP HỒ SƠ YÊU CẦU MỚI
        </button>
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

      {/* Add transfer form */}
      {isAdding && (
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 border-2 border-indigo-100 animate-slide-up space-y-4">
          <h3 className="font-bold text-gray-950 text-base mb-1 pb-2 border-b border-gray-100 flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-indigo-600" /> Đăng ký Quy trình chuyển sinh hoạt Đoàn tịch
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Loại luân chuyển <span className="text-red-500">*</span>
              </label>
              <select
                value={transferType}
                onChange={(e) => {
                  const val = e.target.value as TransferType;
                  setTransferType(val);
                  if (val === 'OUTGOING') {
                    setFromUnit('Đoàn cơ sở THPT X');
                    setToUnit('');
                  } else {
                    setFromUnit('');
                    setToUnit('Đoàn cơ sở THPT X');
                  }
                }}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-800"
              >
                <option value="OUTGOING">Chuyển Sinh Hoạt ĐI (Outgoing)</option>
                <option value="INCOMING">Tiếp nhận đoàn viên ĐẾN (Incoming)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Đoàn viên yêu cầu <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-800"
              >
                <option value="">-- Chọn Đoàn viên liên quan --</option>
                {transferType === 'OUTGOING'
                  ? currentActiveMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} ({branches.find((b) => b.id === m.branchId)?.name || 'Chưa nhóm'})
                      </option>
                    ))
                  : members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} (Toàn bộ: {m.status})
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Đơn vị Chuyển đi (Nguồn) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ví dụ: Đoàn Trường THPT X"
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Đơn vị Tiếp nhận (Đích) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Ví dụ: Xã đoàn Tiên Dương"
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Ngày thực hiện chuyển dịch</label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Ghi chú kèm theo lý do</label>
              <input
                type="text"
                placeholder="Ghi chú thêm thông tin hồ sơ đi kèm"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Lưu & Chờ duyệt hồ sơ
            </button>
          </div>
        </form>
      )}

      {/* List of transfer records */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-6 overflow-hidden">
        <h3 className="font-bold text-gray-900 border-b border-slate-100 pb-3 mb-4">
          Lịch sử / Log Điều chuyển đoàn tịch ({transfers.length} bản ghi)
        </h3>

        <div className="space-y-4">
          {transfers.length === 0 ? (
            <p className="text-slate-400 text-center py-6 italic">Chưa có lịch sử giao dịch điều chuyển nào.</p>
          ) : (
            transfers.map((t) => {
              const matchedMember = members.find((m) => m.id === t.memberId);
              const isPending = t.status === 'PENDING';

              return (
                <div
                  id={`transfer-item-${t.id}`}
                  key={t.id}
                  className="bg-slate-50 rounded-2xl p-4 border border-slate-200 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-dashed border-slate-200">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full ${
                          t.transferType === 'INCOMING'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {t.transferType === 'INCOMING' ? 'TIẾP NHẬN ĐẾN' : 'CHUYỂN ĐI'}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 font-mono">
                        Số hồ sơ: {t.id}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {t.status === 'APPROVED' && (
                        <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> HOÀN THÀNH / ĐÃ DUYỆT
                        </span>
                      )}
                      {t.status === 'REJECTED' && (
                        <span className="text-xs font-bold text-red-600 bg-red-50 px-2.5 py-1 rounded-full border border-red-200 flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" /> TỪ CHỐI / HUỶ BỎ
                        </span>
                      )}
                      {t.status === 'PENDING' && (
                        <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> ĐANG CHỜ DUYỆT
                        </span>
                      )}

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          title="Sửa hồ sơ điều chuyển"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 text-[11px] font-bold transition-all cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" /> Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(t)}
                          title="Xóa hồ sơ điều chuyển"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 text-[11px] font-bold transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Xóa
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3.5">
                    <div>
                      <span className="block text-[10px] uppercase font-bold text-slate-400">Đoàn viên liên quan</span>
                      <p className="text-sm font-bold text-slate-800">
                        {matchedMember ? matchedMember.fullName : 'Không tìm thấy thông tin'}
                      </p>
                      <span className="text-[11px] text-slate-400 block font-mono">
                        Mã số: {matchedMember?.cccd || t.memberId}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[10px] uppercase font-bold text-slate-400">Luồng Di chuyển</span>
                      <p className="text-xs font-medium text-slate-700">
                        <strong>Từ:</strong> {t.fromUnit}
                      </p>
                      <p className="text-xs font-medium text-slate-700 mt-0.5">
                        <strong>Đến:</strong> {t.toUnit}
                      </p>
                    </div>

                    <div>
                      <span className="block text-[10px] uppercase font-bold text-slate-400">Ngày chuyển & Ghi chú</span>
                      <p className="text-xs text-slate-700 font-mono">🗓 {t.transferDate}</p>
                      {t.note && (
                        <p className="text-xs text-slate-500 italic mt-1 bg-white p-1.5 rounded border border-gray-100">
                          "{t.note}"
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Processing triggers only for Pending */}
                  {isPending && (
                    <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-100/50 -mx-4 -mb-4 p-4 rounded-b-2xl">
                      {processingId !== t.id ? (
                        <div className="flex justify-end gap-2 w-full">
                          <button
                            type="button"
                            onClick={() => setProcessingId(t.id)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                          >
                            Xử lý phê duyệt hồ sơ
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row gap-2 w-full">
                          <input
                            type="text"
                            placeholder="Nhập ý kiến phê duyệt / lý do từ chối..."
                            value={processNote}
                            onChange={(e) => setProcessNote(e.target.value)}
                            className="bg-white border border-slate-200 text-xs px-3 py-1.5 rounded-lg flex-grow"
                          />
                          <div className="flex gap-1.5 self-end">
                            <button
                              type="button"
                              onClick={() => handleProcessAction(t.id, 'APPROVED')}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all cursor-pointer"
                            >
                              Đồng ý duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() => handleProcessAction(t.id, 'REJECTED')}
                              className="bg-red-600 hover:bg-rose-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all cursor-pointer"
                            >
                              Từ chối
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setProcessingId(null);
                                setProcessNote('');
                              }}
                              className="bg-gray-100 hover:bg-gray-200 text-slate-600 text-xs font-bold px-3.5 py-1.5 rounded-lg cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Edit Transfer Modal */}
      {editingTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl my-8 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Edit2 className="w-4 h-4 text-indigo-600" />
                <h3 className="text-base font-extrabold text-slate-900">
                  Sửa hồ sơ điều chuyển ({editingTransfer.id})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingTransfer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} noValidate className="p-6 space-y-4">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Loại luân chuyển <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as TransferType)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                  >
                    <option value="OUTGOING">Chuyển Sinh Hoạt ĐI</option>
                    <option value="INCOMING">Tiếp nhận đoàn viên ĐẾN</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Trạng thái <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as TransferStatus)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                  >
                    <option value="PENDING">Đang chờ duyệt</option>
                    <option value="APPROVED">Hoàn thành / Đã duyệt</option>
                    <option value="REJECTED">Từ chối / Hủy bỏ</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                  Đoàn viên liên quan <span className="text-rose-500">*</span>
                </label>
                <select
                  value={editMemberId}
                  onChange={(e) => setEditMemberId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none"
                >
                  <option value="">-- Chọn Đoàn viên liên quan --</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({branches.find((b) => b.id === m.branchId)?.name || 'Chưa phân chi đoàn'})
                    </option>
                  ))}
                  {editMemberId && !members.some((m) => m.id === editMemberId) && (
                    <option value={editMemberId}>Mã hồ sơ: {editMemberId} (không tìm thấy)</option>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Đơn vị Chuyển đi (Nguồn) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editFromUnit}
                    onChange={(e) => {
                      setEditFromUnit(e.target.value);
                      if (editError) setEditError('');
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-slate-800 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Đơn vị Tiếp nhận (Đích) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editToUnit}
                    onChange={(e) => {
                      setEditToUnit(e.target.value);
                      if (editError) setEditError('');
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Ngày thực hiện chuyển dịch <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => {
                      setEditDate(e.target.value);
                      if (editError) setEditError('');
                    }}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-slate-800 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                    Ghi chú kèm theo lý do
                  </label>
                  <input
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Ghi chú thêm thông tin hồ sơ..."
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2.5 text-xs text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingTransfer(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white shadow-sm cursor-pointer"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Xác nhận xóa hồ sơ điều chuyển
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Bạn có chắc muốn xóa hồ sơ <strong className="font-mono">{deleteTarget.id}</strong> của đoàn viên{' '}
                  <strong>
                    {members.find((m) => m.id === deleteTarget.memberId)?.fullName || deleteTarget.memberId}
                  </strong>
                  ? Hành động này không thể hoàn tác.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-sm cursor-pointer"
              >
                Xóa hồ sơ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
