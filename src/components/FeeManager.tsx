import React, { useEffect, useMemo, useState } from 'react';
import { DoanVien, DoanPhi, ChiDoan, SystemUser, DanhGiaXepLoai, ChuyenSinhHoat } from '../types';
import { DollarSign, CheckCircle2, AlertCircle, Calendar, Coins, Filter, ShieldCheck } from 'lucide-react';
import { filterMembersForYear } from '../utils/yearFilter';

interface FeeManagerProps {
  members: DoanVien[];
  branches: ChiDoan[];
  fees: DoanPhi[];
  evaluations?: DanhGiaXepLoai[];
  transfers?: ChuyenSinhHoat[];
  currentUser?: SystemUser;
  onToggleFeeStatus: (memberId: string, year: number, month: number, isPaid: boolean, amount?: number) => void;
  onPayGroupFee: (memberIds: string[], year: number, month: number, amount: number) => void;
}

export default function FeeManager({
  members,
  branches,
  fees,
  evaluations = [],
  transfers = [],
  currentUser,
  onToggleFeeStatus,
  onPayGroupFee,
}: FeeManagerProps) {
  const isAdmin = currentUser?.role === 'ADMIN';
  const lockedBranchId = useMemo(() => {
    if (isAdmin) return null;
    if (currentUser?.branchId && branches.some((b) => b.id === currentUser.branchId)) {
      return currentUser.branchId;
    }
    return branches[0]?.id || null;
  }, [isAdmin, currentUser?.branchId, branches]);

  // Filters
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1); // Trực quan tháng hiện tại
  const [selectedBranch, setSelectedBranch] = useState<string>(() => lockedBranchId || 'ALL');

  useEffect(() => {
    if (!isAdmin && lockedBranchId && selectedBranch !== lockedBranchId) {
      setSelectedBranch(lockedBranchId);
    } else if (isAdmin && selectedBranch !== 'ALL' && !branches.some((b) => b.id === selectedBranch)) {
      setSelectedBranch('ALL');
    }
  }, [isAdmin, lockedBranchId, selectedBranch, branches]);

  const effectiveBranch = !isAdmin && lockedBranchId ? lockedBranchId : selectedBranch;

  // Input state for group fee operation
  const [groupPayAmount, setGroupPayAmount] = useState<number>(2000);

  // Active members under current branch & strict year filters (2027+ empty until data is added)
  const branchActiveMembers = members.filter((m) => {
    const matchesBranch = effectiveBranch === 'ALL' || m.branchId === effectiveBranch;
    return matchesBranch && m.status === 'ACTIVE';
  });
  const activeMembersInBranch = filterMembersForYear(
    branchActiveMembers,
    selectedYear,
    fees,
    evaluations,
    transfers
  );

  // Calculate statistics for matching subset
  const subsetStats = activeMembersInBranch.reduce(
    (acc, m) => {
      // Find fee record matching year and month for this member
      const feeRec = fees.find(
        (f) => f.memberId === m.id && f.year === selectedYear && f.month === selectedMonth
      );

      const isPaid = feeRec?.status === 'PAID';
      
      if (isPaid) {
        acc.paidCount += 1;
        acc.totalAmountCollected += feeRec.amount;
      } else {
        acc.unpaidCount += 1;
      }
      return acc;
    },
    { paidCount: 0, unpaidCount: 0, totalAmountCollected: 0 }
  );

  const totalMembersCount = activeMembersInBranch.length;
  const payPercentage = totalMembersCount > 0 ? Math.round((subsetStats.paidCount / totalMembersCount) * 100) : 0;

  // Bulk Payment Handler
  const handleBulkPayAll = () => {
    const unpaidMemberIds = activeMembersInBranch.filter((m) => {
      const feeRec = fees.find(
        (f) => f.memberId === m.id && f.year === selectedYear && f.month === selectedMonth
      );
      return !feeRec || feeRec.status === 'UNPAID';
    }).map((m) => m.id);

    if (unpaidMemberIds.length === 0) {
      alert('Tất cả đoàn viên trong danh sách lọc đã hoàn thành đóng đoàn phí của tháng này!');
      return;
    }

    if (confirm(`Xác nhận đóng đoàn phí ĐỒNG LOẠT cho ${unpaidMemberIds.length} đoàn viên chưa đóng?\nSố tiền: ${groupPayAmount.toLocaleString()} đ/người.`)) {
      onPayGroupFee(unpaidMemberIds, selectedYear, selectedMonth, groupPayAmount);
    }
  };

  return (
    <div id="fee-manager-root" className="space-y-6 text-left">
      {/* Title block */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Theo Dõi Thu Chi Đoàn Phí</h2>
          <p className="text-sm text-gray-500">Giám sát tiến độ đóng đoàn quỹ sinh hoạt định kỳ từng tháng, hỗ trợ ghi nhận đóng tiền nhanh.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <div className="flex rounded-xl border border-slate-255 bg-slate-50 overflow-hidden divide-x divide-slate-200">
            <div className="px-3.5 py-2 text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Thống kê theo bộ lọc:
            </div>
            <div className="px-3.5 py-2 text-xs font-bold text-indigo-650 flex items-center gap-1">
              Đã nộp: {subsetStats.paidCount} / {totalMembersCount} ({payPercentage}%)
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Instant Action Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Filters container */}
        <div className="bg-white rounded-2xl p-5 shadow-xs border border-gray-100 space-y-4 lg:col-span-2">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 mb-2">
            <Filter className="w-4.5 h-4.5 text-indigo-500" />
            Bộ phận lọc thu đoàn phí
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-405 mb-11">Năm thu quỹ</label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-700 font-semibold"
              >
                <option value={2026}>Năm 2026</option>
                <option value={2027}>Năm 2027</option>
                <option value={2028}>Năm 2028</option>
                <option value={2029}>Năm 2029</option>
                <option value={2030}>Năm 2030</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-405 mb-1">Tháng nộp</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-700 font-semibold"
              >
                {Array.from({ length: 12 }).map((_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    Tháng {idx + 1}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-405 mb-1">Chi đoàn lựa chọn</label>
              {isAdmin ? (
                <select
                  value={effectiveBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-700 font-semibold"
                >
                  <option value="ALL">Tất cả Chi đoàn</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="w-full bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-sm text-emerald-800 font-bold truncate">
                  {branches.find((b) => b.id === effectiveBranch)?.name || 'Chưa gán chi đoàn'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bulk Action Side container */}
        <div className="bg-white rounded-2xl p-5 shadow-xs border border-gray-100 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-850 uppercase tracking-wide flex items-center gap-1.5 mb-1.5">
              <Coins className="w-4.5 h-4.5 text-amber-500" />
              Thu Đoàn phí đồng loạt
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed mb-4">Ghi nhận thanh toán đồng loạt cho toàn bộ đoàn viên chưa đóng thuộc bộ lọc trên.</p>
            
            <div className="mb-4">
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Mức đoàn phí quy định</label>
              <div className="relative">
                <input
                  type="number"
                  value={groupPayAmount}
                  onChange={(e) => setGroupPayAmount(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl pl-8 pr-12 py-1.5 text-xs font-semibold font-mono"
                />
                <span className="absolute inset-y-0 left-3 flex items-center text-slate-400 text-xs font-bold">đ</span>
                <span className="absolute inset-y-0 right-3 flex items-center text-slate-400 text-xs font-semibold">VND/tháng</span>
              </div>
            </div>
          </div>

          <button
            onClick={handleBulkPayAll}
            className="w-full bg-amber-550 bg-amber-500 hover:bg-amber-600 text-white rounded-xl py-2 text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5"
          >
            <ShieldCheck className="w-4 h-4" /> DUYỆT ĐÓNG TOÀN DIỆN
          </button>
        </div>
      </div>

      {/* Main Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 flex items-center gap-3">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] text-slate-455 uppercase font-bold block">Tổng Đã Nộp</span>
            <span className="text-lg font-extrabold text-slate-800">{subsetStats.paidCount} người</span>
            <span className="text-[11px] text-emerald-590 font-medium block">Số tiền: {subsetStats.totalAmountCollected.toLocaleString()} VND</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 flex items-center gap-3">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] text-slate-455 uppercase font-bold block">Tổng Chưa Nộp</span>
            <span className="text-lg font-extrabold text-slate-800">{subsetStats.unpaidCount} người</span>
            <span className="text-[11px] text-rose-590 font-medium block">Dự kiến thu: {(subsetStats.unpaidCount * groupPayAmount).toLocaleString()} VND</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 flex items-center gap-3">
          <div className="p-3 bg-indigo-50 text-indigo-650 rounded-xl">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] text-slate-455 uppercase font-bold block">Tổng Quỹ Thu Thập</span>
            <span className="text-lg font-extrabold text-slate-800">{(subsetStats.paidCount * groupPayAmount).toLocaleString()} VND</span>
            <span className="text-[11px] text-indigo-595 font-medium block">Tỷ lệ nộp đạt {payPercentage}%</span>
          </div>
        </div>
      </div>

      {/* Grid List of members for visual toggle status */}
      <div className="bg-white rounded-3xl border border-gray-100 p-6 shadow-xs">
        <h3 className="font-bold text-gray-900 border-b border-slate-100 pb-3 mb-4 flex items-center justify-between">
          <span>Danh sách chi tiết Đoàn phí ({selectedMonth}/{selectedYear})</span>
          <span className="text-xs text-slate-500 font-normal italic">Ấn trực tiếp vào Trạng thái để chuyển dịch Đã nộp/Chưa nộp</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeMembersInBranch.length === 0 ? (
            <div className="col-span-full py-8 text-center text-slate-400 italic font-medium">
              Chưa có đoàn viên nào trong năm {selectedYear} thuộc bộ lọc hiện tại.
            </div>
          ) : (
            activeMembersInBranch.map((m) => {
              const feeRec = fees.find(
                (f) => f.memberId === m.id && f.year === selectedYear && f.month === selectedMonth
              );
              const isPaid = feeRec?.status === 'PAID';

              return (
                <div id={`fee-member-card-${m.id}`} key={m.id} className="bg-slate-50 rounded-2xl p-4 border border-slate-100 flex items-center justify-between hover:border-slate-350 hover:bg-slate-100/50 transition-all">
                  <div>
                    <span className="font-bold text-slate-800 text-sm block">{m.fullName}</span>
                    <span className="text-[10px] text-slate-400 font-mono block">Chức vụ: {m.position}</span>
                    <span className="text-[11px] bg-slate-200 text-slate-600 px-2 py-0.2 rounded mt-1.5 inline-block font-semibold">
                      {branches.find(b => b.id === m.branchId)?.name}
                    </span>
                  </div>

                  <div className="text-right">
                    <button
                      onClick={() => onToggleFeeStatus(m.id, selectedYear, selectedMonth, !isPaid, groupPayAmount)}
                      className={`text-xs font-extrabold py-1.5 px-3 rounded-xl border transition-all ${
                        isPaid
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/60'
                          : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/60'
                      }`}
                    >
                      {isPaid ? 'ĐÃ NỘP ✓' : 'CHƯA NỘP ✗'}
                    </button>
                    {isPaid && feeRec?.payDate && (
                      <span className="block text-[9px] text-slate-400 font-mono mt-1">Ngày nộp: {feeRec.payDate}</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
