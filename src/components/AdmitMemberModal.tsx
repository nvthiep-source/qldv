import React, { useState } from 'react';
import { ChiDoan, DoanVien, MemberStatus, SystemUser } from '../types';
import { getRoleLabel, getRoleScopeLabel } from '../utils/permissions';
import { formatPhoneNumber, getPhoneValidationError } from '../utils/phone';
import {
  getCccdValidationError,
  matchBranchByHometown,
  ParsedQrMember,
  sanitizeCccd,
} from '../utils/qrMemberParser';
import QrScannerModal from './QrScannerModal';
import {
  User,
  X,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Check,
} from 'lucide-react';

interface AdmitMemberModalProps {
  branches: ChiDoan[];
  currentUser: SystemUser;
  initialOpenQr?: boolean;
  onClose: () => void;
  onAddMember: (member: Omit<DoanVien, 'id' | 'createdAt'>) => void;
}

export default function AdmitMemberModal({
  branches,
  currentUser,
  initialOpenQr = false,
  onClose,
  onAddMember,
}: AdmitMemberModalProps) {
  const isAdmin = currentUser.role === 'ADMIN';
  const defaultBranchId = currentUser.branchId || branches[0]?.id || '';

  const [cccd, setCccd] = useState('');
  const [cccdError, setCccdError] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [dob, setDob] = useState('2008-01-01');
  const [joinDate, setJoinDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [position, setPosition] = useState('Đoàn viên');
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [email, setEmail] = useState('');
  const [hometown, setHometown] = useState('');
  const [status, setStatus] = useState<MemberStatus>('ACTIVE');
  const [isNewMember, setIsNewMember] = useState(true);
  const [isPartyMember, setIsPartyMember] = useState(false);

  const [isQrModalOpen, setIsQrModalOpen] = useState(initialOpenQr);
  const [qrNotice, setQrNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(
    null
  );
  const [autoBranchHint, setAutoBranchHint] = useState<{
    type: 'matched' | 'missing';
    text: string;
  } | null>(null);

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
        text: `Quê quán thuộc ${matchedVillageName}, nhưng chi đoàn này chưa thuộc phạm vi quản lý của bạn hoặc chưa có trong danh mục.`,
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
        text: `Đã quét QR (${filledFields.join(', ')}). Quê quán thuộc ${branchResult.matchedVillageName} nhưng chi đoàn này chưa có trong phạm vi của bạn.`,
      });
    } else {
      setQrNotice({
        type: 'success',
        text: `Đã quét QR thành công (${filledFields.join(', ')}). Vui lòng kiểm tra lại chi đoàn sinh hoạt.`,
      });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !branchId) return;

    const cleanCccd = sanitizeCccd(cccd);
    const cccdMsg = getCccdValidationError(cleanCccd);
    if (cccdMsg) {
      setCccdError(cccdMsg);
      return;
    }

    const validationMsg = getPhoneValidationError(phone);
    if (validationMsg) {
      setPhoneError(validationMsg);
      return;
    }

    onAddMember({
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
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-100 animate-scale-up text-left">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3.5 mb-5">
          <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
            <User className="text-indigo-600" />
            Lập hồ sơ kết nạp Đoàn viên mới
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 rounded-full p-1.5 hover:bg-slate-100 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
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

          {!isAdmin && (
            <div className="bg-amber-50 rounded-xl p-3 border border-amber-100 text-amber-900 text-xs flex gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>
                Bạn đang đăng nhập vai trò <strong>{getRoleLabel(currentUser.role)}</strong> — chỉ kết nạp trong phạm vi{' '}
                <strong>{getRoleScopeLabel(currentUser.role)}</strong> được phân công.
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
                  if (cccdError && next.length === 12) setCccdError('');
                  else if (cccdError && next.length === 0) setCccdError('');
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
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Họ và tên đoàn viên <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Nguyễn Văn A"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Giới tính <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-4 py-1.5">
                <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    checked={gender === 'Nam'}
                    onChange={() => setGender('Nam')}
                    className="text-indigo-600 border-slate-300 focus:ring-indigo-500"
                  />
                  Nam
                </label>
                <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 cursor-pointer">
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
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Ngày sinh <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Ngày vào Đoàn <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                required
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Chi đoàn sinh hoạt <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Chức vụ trong tổ chức <span className="text-red-500">*</span>
              </label>
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm outline-none"
              >
                <option value="Đoàn viên">Đoàn viên</option>
                <option value="Bí thư Chi đoàn">Bí thư Chi đoàn</option>
                <option value="Phó Bí thư">Phó Bí thư</option>
                <option value="Ủy viên BCH">Ủy viên BCH</option>
              </select>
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
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Hộp thư điện tử (Email)
              </label>
              <input
                type="email"
                placeholder="ten.doanvien@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm outline-none"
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
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3 py-2 text-sm outline-none"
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
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Tình trạng Đoàn tịch
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm outline-none"
              >
                <option value="ACTIVE">Đang sinh hoạt tại Chi đoàn</option>
                <option value="TRANSFERRED">Đã chuyển đi (Transferred)</option>
                <option value="RETIRED">Trưởng thành Đoàn (Retired)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-5">
              <label
                htmlFor="admit-chk-new-rec"
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  id="admit-chk-new-rec"
                  checked={isNewMember}
                  onChange={(e) => setIsNewMember(e.target.checked)}
                  className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                />
                Kết nạp mới năm nay
              </label>
              <label
                htmlFor="admit-chk-party-member"
                className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  id="admit-chk-party-member"
                  checked={isPartyMember}
                  onChange={(e) => setIsPartyMember(e.target.checked)}
                  className="w-4 h-4 text-rose-600 border-rose-300 rounded focus:ring-rose-500"
                />
                Là Đảng viên
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={branches.length === 0}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-5 py-2 rounded-xl text-sm font-semibold shadow-sm cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Lưu hồ sơ kết nạp
            </button>
          </div>
        </form>
      </div>

      {isQrModalOpen && (
        <QrScannerModal
          onClose={() => setIsQrModalOpen(false)}
          onDecoded={handleQrDecoded}
        />
      )}
    </div>
  );
}
