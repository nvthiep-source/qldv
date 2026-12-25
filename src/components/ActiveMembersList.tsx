import React, { useEffect, useMemo, useState } from 'react';
import { ChiDoan, DanhGiaXepLoai, DoanPhi, DoanVien, SystemUser } from '../types';
import {
  Search,
  UserCheck,
  Phone,
  Coins,
  Award,
  UserPlus,
  QrCode,
  CheckCircle2,
  X,
  CreditCard,
  Calendar,
} from 'lucide-react';
import { formatPhoneNumber } from '../utils/phone';
import { getMemberDisplayCode } from '../utils/qrMemberParser';
import { BASE_WORKING_YEAR, filterMembersForYear } from '../utils/yearFilter';
import AdmitMemberModal from './AdmitMemberModal';
import MemberProfileCardModal from './MemberProfileCardModal';
import { ChuyenSinhHoat } from '../types';

interface ActiveMembersListProps {
  members: DoanVien[];
  branches: ChiDoan[];
  fees: DoanPhi[];
  evaluations: DanhGiaXepLoai[];
  transfers?: ChuyenSinhHoat[];
  users?: SystemUser[];
  currentUser?: SystemUser;
  canViewProfile?: boolean;
  canAdmit?: boolean;
  onAddMember?: (member: Omit<DoanVien, 'id' | 'createdAt'>) => void;
  onUpdateMember?: (member: DoanVien) => void;
  onNavigateToTab: (tabId: string) => void;
}

const RATING_LABELS: Record<string, { label: string; className: string }> = {
  EXCELLENT: { label: 'Xuất sắc', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  GOOD: { label: 'Khá', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  AVERAGE: { label: 'Trung bình', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  WEAK: { label: 'Yếu', className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function ActiveMembersList({
  members,
  branches,
  fees,
  evaluations,
  transfers = [],
  users = [],
  currentUser,
  canAdmit = false,
  onAddMember,
  onUpdateMember,
}: ActiveMembersListProps) {
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const currentYear = selectedYear;
  const isAdmin = currentUser?.role === 'ADMIN';
  const lockedBranchId = useMemo(() => {
    if (isAdmin) return null;
    if (currentUser?.branchId && branches.some((b) => b.id === currentUser.branchId)) {
      return currentUser.branchId;
    }
    return branches[0]?.id || null;
  }, [isAdmin, currentUser?.branchId, branches]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<string>(() => lockedBranchId || 'ALL');
  const [profileMemberId, setProfileMemberId] = useState<string | null>(null);
  const [admitModalState, setAdmitModalState] = useState<{ open: boolean; openQr: boolean }>({
    open: false,
    openQr: false,
  });
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin && lockedBranchId && selectedBranch !== lockedBranchId) {
      setSelectedBranch(lockedBranchId);
    } else if (isAdmin && selectedBranch !== 'ALL' && !branches.some((b) => b.id === selectedBranch)) {
      setSelectedBranch('ALL');
    }
  }, [isAdmin, lockedBranchId, selectedBranch, branches]);

  const effectiveBranch = !isAdmin && lockedBranchId ? lockedBranchId : selectedBranch;

  const scopedActiveMembers = useMemo(() => {
    const branchActiveMembers = members.filter((m) => {
      if (m.status !== 'ACTIVE') return false;
      if (effectiveBranch !== 'ALL' && m.branchId !== effectiveBranch) return false;
      return true;
    });
    return filterMembersForYear(branchActiveMembers, currentYear, fees, evaluations, transfers);
  }, [members, effectiveBranch, currentYear, fees, evaluations, transfers]);

  const activeMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = searchQuery.replace(/\D/g, '');
    return scopedActiveMembers.filter((m) => {
      if (!q) return true;
      const branchName = (branches.find((b) => b.id === m.branchId)?.name || '').toLowerCase();
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        (qDigits.length > 0 && (m.cccd || '').includes(qDigits)) ||
        m.position.toLowerCase().includes(q) ||
        branchName.includes(q)
      );
    });
  }, [scopedActiveMembers, branches, searchQuery]);

  const getBranchName = (branchId: string) =>
    branches.find((b) => b.id === branchId)?.name || 'Chưa phân chi đoàn';

  const getFeeCount = (memberId: string) =>
    fees.filter((f) => f.memberId === memberId && f.year === currentYear && f.status === 'PAID')
      .length;

  const getRating = (memberId: string) =>
    evaluations.find((e) => e.memberId === memberId && e.year === currentYear)?.rating;

  const totalActiveCount = scopedActiveMembers.length;
  const newCount = scopedActiveMembers.filter(
    (m) =>
      (m.joinDate || '').startsWith(String(currentYear)) ||
      (currentYear === BASE_WORKING_YEAR && m.isNewMember)
  ).length;
  const partyCount = scopedActiveMembers.filter((m) => m.isPartyMember).length;
  const maleCount = scopedActiveMembers.filter((m) => m.gender === 'Nam').length;
  const femaleCount = scopedActiveMembers.filter((m) => m.gender === 'Nữ').length;
  const currentBranchLabel =
    effectiveBranch !== 'ALL' ? getBranchName(effectiveBranch) : 'toàn xã Trung Kênh';

  return (
    <div id="active-members-list-root" className="space-y-6 text-left">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 uppercase tracking-tight">
              {isAdmin
                ? 'DANH SÁCH ĐOÀN VIÊN XÃ TRUNG KÊNH'
                : 'DANH SÁCH ĐOÀN VIÊN ĐANG SINH HOẠT TẠI THÔN'}
            </h2>
            <p className="text-sm text-slate-500">
              Theo dõi đoàn viên đang sinh hoạt tại {currentBranchLabel} năm {currentYear}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-center">
            <span className="block text-[9px] uppercase font-bold text-emerald-600">
              Đang SH
            </span>
            <span className="text-lg font-extrabold text-emerald-700 leading-none">
              {totalActiveCount}
            </span>
          </div>
          <div className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-center">
            <span className="block text-[9px] uppercase font-bold text-rose-600">
              Đảng viên
            </span>
            <span className="text-lg font-extrabold text-rose-700 leading-none">
              {partyCount}
            </span>
          </div>
          <div className="bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 text-center">
            <span className="block text-[9px] uppercase font-bold text-sky-600">
              Nam / Nữ
            </span>
            <span className="text-lg font-extrabold text-sky-700 leading-none">
              {maleCount}/{femaleCount}
            </span>
          </div>
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2 text-center">
            <span className="block text-[9px] uppercase font-bold text-indigo-600">
              Mới kết nạp
            </span>
            <span className="text-lg font-extrabold text-indigo-700 leading-none">
              +{newCount}
            </span>
          </div>
        </div>
      </div>

      {/* Admission action bar for non-Admin branch officers */}
      {canAdmit && currentUser && onAddMember && (
        <div className="bg-white rounded-2xl p-4 shadow-xs border border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Kết nạp đoàn viên mới trực tiếp vào chi đoàn phụ trách (hỗ trợ quét mã QR CCCD nhập nhanh).
          </p>
          <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setAdmitModalState({ open: true, openQr: true })}
              className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl px-4 py-2 text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              QUÉT QR KẾT NẠP
            </button>
            <button
              type="button"
              onClick={() => setAdmitModalState({ open: true, openQr: false })}
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl px-4 py-2 text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              KẾT NẠP ĐOÀN VIÊN MỚI
            </button>
          </div>
        </div>
      )}

      {successNotice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            {successNotice}
          </span>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 flex flex-col md:flex-row gap-3">
        <div className="relative flex-grow">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo họ tên, số CCCD, mã đoàn viên, chức vụ hoặc chi đoàn..."
            className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl py-2.5 pl-10 pr-4 text-xs text-slate-800 outline-none transition-all"
          />
        </div>
        <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex-shrink-0">
          <Calendar className="w-4 h-4 text-indigo-600 flex-shrink-0" />
          <label htmlFor="active-members-year-select" className="text-xs font-bold text-slate-600 whitespace-nowrap">
            Năm:
          </label>
          <select
            id="active-members-year-select"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="bg-transparent text-xs font-extrabold text-indigo-700 focus:outline-none cursor-pointer pr-1"
          >
            <option value={2026}>2026</option>
            <option value={2027}>2027</option>
            <option value={2028}>2028</option>
            <option value={2029}>2029</option>
            <option value={2030}>2030</option>
          </select>
        </div>
        {isAdmin ? (
          <select
            value={effectiveBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            className="md:w-64 bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-700 outline-none"
          >
            <option value="ALL">Tất cả Chi đoàn</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="md:w-64 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center justify-center sm:justify-start truncate">
            {effectiveBranch !== 'ALL' ? getBranchName(effectiveBranch) : 'Chưa gán chi đoàn'}
          </div>
        )}
      </div>

      {/* Active Members Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-extrabold tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3.5">STT</th>
                <th className="px-4 py-3.5">Họ và tên</th>
                <th className="px-4 py-3.5">Số CCCD</th>
                <th className="px-4 py-3.5">Chi đoàn</th>
                <th className="px-4 py-3.5">Chức vụ</th>
                <th className="px-4 py-3.5">Liên hệ</th>
                <th className="px-4 py-3.5 text-center">Đoàn phí {currentYear}</th>
                <th className="px-4 py-3.5 text-center">Xếp loại {currentYear}</th>
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {activeMembers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-slate-400 italic">
                    {totalActiveCount === 0
                      ? `Chưa có đoàn viên nào trong năm ${currentYear}.`
                      : 'Không tìm thấy đoàn viên đang sinh hoạt phù hợp.'}
                  </td>
                </tr>
              ) : (
                activeMembers.map((m, idx) => {
                  const paidMonths = getFeeCount(m.id);
                  const rating = getRating(m.id);
                  const ratingInfo = rating ? RATING_LABELS[rating] : null;
                  const memberCode = getMemberDisplayCode(m);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3.5 font-semibold text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900">{m.fullName}</span>
                          {m.isPartyMember && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-extrabold uppercase">
                              Đảng viên
                            </span>
                          )}
                          {m.isNewMember && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px] font-extrabold uppercase">
                              Mới
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 font-mono">
                          Mã: {memberCode} • {m.gender}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-700 whitespace-nowrap">
                        {m.cccd ? (
                          <span className="font-semibold text-slate-800">{m.cccd}</span>
                        ) : (
                          <span className="text-slate-400 italic font-sans">Chưa cập nhật</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-slate-700">
                        {getBranchName(m.branchId)}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{m.position}</td>
                      <td className="px-5 py-3.5 text-slate-600">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {m.phone ? formatPhoneNumber(m.phone) : '—'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                            paidMonths > 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          <Coins className="w-3 h-3" />
                          {paidMonths > 0 ? `Đã đóng ${paidMonths} thg` : 'Chưa đóng'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        {ratingInfo ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${ratingInfo.className}`}
                          >
                            <Award className="w-3 h-3" />
                            {ratingInfo.label}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">Chưa xếp</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setProfileMemberId(m.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 font-bold text-xs transition-colors cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Xem hồ sơ</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>Hiển thị {activeMembers.length} / {totalActiveCount} đoàn viên đang sinh hoạt</span>
          <span>Cập nhật: {new Date().toLocaleDateString('vi-VN')}</span>
        </div>
      </div>

      {/* Admit New Member Modal (non-Admin branch officers) */}
      {canAdmit && admitModalState.open && currentUser && onAddMember && (
        <AdmitMemberModal
          branches={branches}
          currentUser={currentUser}
          initialOpenQr={admitModalState.openQr}
          onClose={() => setAdmitModalState({ open: false, openQr: false })}
          onAddMember={(newMember) => {
            onAddMember(newMember);
            const targetBranchName =
              branches.find((b) => b.id === newMember.branchId)?.name || 'chi đoàn';
            const msg = `Đã kết nạp đoàn viên "${newMember.fullName}" vào ${targetBranchName}.`;
            setSuccessNotice(msg);
            window.setTimeout(() => {
              setSuccessNotice((prev) => (prev === msg ? null : prev));
            }, 4000);
          }}
        />
      )}
      {/* Member Profile & Union Card Modal */}
      {profileMemberId && (() => {
        const target = members.find((m) => m.id === profileMemberId);
        if (!target) return null;
        const targetBranch = branches.find((b) => b.id === target.branchId);
        return (
          <MemberProfileCardModal
            member={target}
            branch={targetBranch}
            users={users}
            fees={fees}
            evaluations={evaluations}
            selectedYear={currentYear}
            onClose={() => setProfileMemberId(null)}
            onUpdateMember={onUpdateMember}
          />
        );
      })()}
    </div>
  );
}
