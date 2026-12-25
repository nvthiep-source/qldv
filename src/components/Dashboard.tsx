import React, { useState } from 'react';
import { DoanVien, ChiDoan, DoanPhi, ChuyenSinhHoat, DanhGiaXepLoai, SystemUser } from '../types';
import { Landmark, ArrowRight, HelpCircle, Search, UserCheck, Users, Star, Calendar, Building2, Coins, Award } from 'lucide-react';
import { getBranchScope } from '../utils/permissions';
import { getMemberDisplayCode } from '../utils/qrMemberParser';
import { BASE_WORKING_YEAR, filterMembersForYear } from '../utils/yearFilter';
import YouthBlocks3D from './YouthBlocks3D';
import huyHieuDoanImg from '../assets/images/huy_hieu_doan.png';

interface DashboardProps {
  members: DoanVien[];
  branches: ChiDoan[];
  fees: DoanPhi[];
  transfers: ChuyenSinhHoat[];
  evaluations: DanhGiaXepLoai[];
  currentUser?: SystemUser;
  onNavigateToTab: (tabId: string) => void;
}

export default function Dashboard({
  members,
  branches,
  fees,
  transfers,
  evaluations,
  currentUser,
  onNavigateToTab,
}: DashboardProps) {
  const [quickSearch, setQuickSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const isAdmin = !currentUser || currentUser.role === 'ADMIN';
  const ownBranch = !isAdmin
    ? (currentUser?.branchId
        ? branches.find((b) => b.id === currentUser.branchId)
        : branches[0]) || branches[0]
    : undefined;
  const ownBranchName = ownBranch?.name || 'Chi đoàn phụ trách';

  const currentYear = selectedYear;
  const standardFeeAmount = 2000;

  // Strictly scope yearly activity records to the selected year
  const yearFees = fees.filter((f) => f.year === currentYear);
  const yearEvaluations = evaluations.filter((e) => e.year === currentYear);
  const yearTransfers = transfers.filter((t) =>
    (t.transferDate || '').startsWith(String(currentYear))
  );

  // 2026 is the active base year; 2027+ remains empty until data is recorded for that year
  const isBaseYear = currentYear === BASE_WORKING_YEAR;
  const yearMembers = filterMembersForYear(members, currentYear, fees, evaluations, transfers);

  const yearBranchIds = new Set(yearMembers.map((m) => m.branchId));
  const yearBranches = isBaseYear
    ? branches
    : branches.filter((b) => yearBranchIds.has(b.id));

  const hasYearData = yearMembers.length > 0 || yearBranches.length > 0 || yearFees.length > 0 || yearEvaluations.length > 0 || yearTransfers.length > 0;

  const totalMonthFeesCollected = yearFees
    .filter((f) => f.status === 'PAID')
    .reduce((sum, f) => sum + f.amount, 0);

  const totalBranches = yearBranches.length;
  const schoolBranchCount = yearBranches.filter((b) => getBranchScope(b) === 'SCHOOL').length;
  const villageBranchCount = yearBranches.filter((b) => getBranchScope(b) === 'VILLAGE').length;

  const activeInYearCount = yearMembers.filter((m) => m.status === 'ACTIVE').length;
  const newInYearCount = yearMembers.filter(
    (m) =>
      (m.joinDate || '').startsWith(String(currentYear)) ||
      (isBaseYear && m.isNewMember)
  ).length;
  const maleCount = yearMembers.filter((m) => m.gender === 'Nam').length;
  const femaleCount = yearMembers.filter((m) => m.gender === 'Nữ').length;
  const genderTotal = maleCount + femaleCount;
  const malePercent = genderTotal > 0 ? Math.round((maleCount / genderTotal) * 100) : 0;
  const femalePercent = genderTotal > 0 ? Math.round((femaleCount / genderTotal) * 100) : 0;
  const partyMemberCount = yearMembers.filter((m) => Boolean(m.isPartyMember)).length;
  const partyPercent = yearMembers.length > 0 ? Math.round((partyMemberCount / yearMembers.length) * 100) : 0;

  // Scoped branch summary metrics (used on non-Admin Dashboard instead of cross-branch YouthBlocks3D)
  const branchActiveMembers = yearMembers.filter((m) => m.status === 'ACTIVE');
  const paidMemberIdSet = new Set(
    yearFees.filter((f) => f.status === 'PAID').map((f) => f.memberId)
  );
  const paidMemberCount = branchActiveMembers.filter((m) => paidMemberIdSet.has(m.id)).length;
  const paidRatePercent =
    branchActiveMembers.length > 0
      ? Math.round((paidMemberCount / branchActiveMembers.length) * 100)
      : 0;
  const branchEvalSummary = branchActiveMembers.reduce(
    (acc, m) => {
      const ev = yearEvaluations.find((e) => e.memberId === m.id);
      if (ev?.rating === 'EXCELLENT') acc.excellent += 1;
      else if (ev?.rating === 'GOOD') acc.good += 1;
      else if (ev?.rating === 'AVERAGE') acc.average += 1;
      else if (ev?.rating === 'WEAK') acc.weak += 1;
      else acc.unevaluated += 1;
      return acc;
    },
    { excellent: 0, good: 0, average: 0, weak: 0, unevaluated: 0 }
  );

  const searchDigits = quickSearch.replace(/\D/g, '');
  const searchResults =
    quickSearch.trim() === ''
      ? []
      : members
          .filter(
            (m) =>
              m.fullName.toLowerCase().includes(quickSearch.toLowerCase()) ||
              m.id.toLowerCase().includes(quickSearch.toLowerCase()) ||
              (searchDigits.length > 0 && (m.cccd || '').includes(searchDigits))
          )
          .slice(0, 5);

  const getBranchName = (bId: string) => {
    return branches.find((b) => b.id === bId)?.name || 'Chi đoàn khác';
  };

  return (
    <div id="dashboard-root" className="space-y-6 animate-fade-in text-left">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-indigo-900 rounded-3xl p-6 md:p-8 text-white relative overflow-hidden shadow-sm border border-slate-800">
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none transform translate-y-6 translate-x-6">
          <Landmark className="w-64 h-64" />
        </div>
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5">
          <img
            src={huyHieuDoanImg}
            alt="Huy hiệu Đoàn TNCS Hồ Chí Minh"
            referrerPolicy="no-referrer"
            className="w-18 h-18 md:w-22 md:h-22 rounded-full object-contain bg-white p-1.5 ring-4 ring-white/25 shadow-xl flex-shrink-0"
          />
          <div className="max-w-xl space-y-2">
            <span className="bg-cyan-500/25 border border-cyan-400 text-cyan-200 text-[9px] sm:text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider inline-block whitespace-nowrap">
              {isAdmin
                ? 'HỆ THỐNG QUẢN LÝ ĐOÀN VIÊN XÃ TRUNG KÊNH'
                : `TỔNG QUAN ${ownBranchName.toUpperCase()}`}
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {isAdmin ? 'Kính chào Đồng chí Cán bộ Đoàn!' : `Kính chào Bí thư ${ownBranchName}!`}
            </h1>
            <p className="text-slate-300 text-xs md:text-sm leading-relaxed">
              {isAdmin
                ? 'Hệ thống hỗ trợ lưu hồ sơ, theo dõi tình hình sinh hoạt, kiểm tra đoàn phí tự động giúp giảm bớt gánh nặng giấy tờ thủ công.'
                : `Trang tổng quan chỉ thống kê số liệu đoàn viên, đoàn phí, chuyển sinh hoạt và xếp loại của riêng ${ownBranchName}.`}
            </p>
          </div>
        </div>
      </div>

      {/* Tra cứu nhanh (moved to the top) */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-widest">
              Tra cứu nhanh
            </h3>
            <p className="text-[11px] text-slate-500">
              {isAdmin
                ? 'Tìm kiếm nhanh đoàn viên theo họ tên hoặc số CCCD (mã đoàn viên) ngay tại trang Tổng quan'
                : `Tìm kiếm nhanh đoàn viên thuộc ${ownBranchName} theo họ tên hoặc số CCCD`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateToTab('active-members')}
              className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Danh sách đoàn viên
            </button>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigateToTab('members')}
                className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer"
              >
                Hồ sơ Đoàn viên
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateToTab('evaluations')}
                className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer"
              >
                Đánh giá xếp loại
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateToTab('transfers')}
              className="bg-white border border-slate-200 text-slate-700 rounded-xl px-3.5 py-2 text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Chuyển sinh hoạt
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
          <input
            type="text"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder="Nhập tên, số CCCD hoặc mã số đoàn viên để tra cứu..."
            className="w-full bg-slate-100 border border-transparent focus:border-indigo-500 focus:bg-white rounded-2xl py-3 pl-11 pr-4 text-xs sm:text-sm outline-none transition-all"
          />
        </div>

        {searchResults.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-2 space-y-1.5 max-h-[220px] overflow-y-auto">
            {searchResults.map((m) => (
              <div
                key={m.id}
                onClick={() =>
                  onNavigateToTab(isAdmin && m.status !== 'ACTIVE' ? 'members' : 'active-members')
                }
                className="flex items-center justify-between p-2.5 hover:bg-slate-200/60 rounded-xl cursor-pointer transition-colors"
              >
                <div>
                  <p className="text-xs font-bold text-slate-800">{m.fullName}</p>
                  <p className="text-[10px] text-slate-500">
                    {getMemberDisplayCode(m)} • {getBranchName(m.branchId)} • {m.position}
                  </p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </div>
            ))}
          </div>
        )}

        {quickSearch.trim() !== '' && searchResults.length === 0 && (
          <p className="text-xs text-slate-400 italic">
            Không tìm thấy đoàn viên nào khớp với &ldquo;{quickSearch}&rdquo;.
          </p>
        )}
      </section>

      {/* Key Overview Statistics with Year Selector */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-slate-700">
            {isAdmin
              ? `Số liệu tổng quan xã Trung Kênh — Năm ${currentYear}`
              : `Số liệu thống kê ${ownBranchName} — Năm ${currentYear}`}
          </h3>
          <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-xs self-start sm:self-center">
            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
            <label htmlFor="dashboard-year-select" className="text-xs font-bold text-slate-600">
              Năm:
            </label>
            <select
              id="dashboard-year-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-xs font-extrabold text-indigo-700 focus:outline-none cursor-pointer"
            >
              <option value={2026}>2026</option>
              <option value={2027}>2027</option>
              <option value={2028}>2028</option>
              <option value={2029}>2029</option>
              <option value={2030}>2030</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-indigo-200 p-5 shadow-xs flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-extrabold text-indigo-700 block">
                {isAdmin ? 'Tổng số chi đoàn của xã:' : 'Tổng số đoàn viên chi đoàn:'}
              </span>
              <span className="text-3xl font-extrabold text-slate-900 leading-none block">
                {isAdmin ? totalBranches : yearMembers.length}
              </span>
              <span className="text-[11px] text-slate-500 block">
                {isAdmin ? (
                  hasYearData ? (
                    <>
                      Trường: <strong className="text-slate-700">{schoolBranchCount}</strong> • Thôn: <strong className="text-slate-700">{villageBranchCount}</strong>
                    </>
                  ) : (
                    `Chưa có dữ liệu năm ${currentYear}`
                  )
                ) : hasYearData ? (
                  <>
                    Đang SH: <strong className="text-slate-700">{activeInYearCount}</strong> • Mới kết nạp: <strong className="text-emerald-700">+{newInYearCount}</strong>
                  </>
                ) : (
                  `Chưa có dữ liệu năm ${currentYear}`
                )}
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center flex-shrink-0">
              {isAdmin ? <Building2 className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-sky-200 p-5 shadow-xs flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-extrabold text-sky-700 block">
                Số lượng đoàn viên nam:
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 leading-none">
                  {maleCount}
                </span>
                <span className="text-xs font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-lg">
                  {malePercent}%
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block">
                Năm {currentYear} (trên {genderTotal} ĐV)
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-pink-200 p-5 shadow-xs flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-extrabold text-pink-700 block">
                Số lượng đoàn viên nữ:
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 leading-none">
                  {femaleCount}
                </span>
                <span className="text-xs font-bold text-pink-700 bg-pink-50 border border-pink-200 px-2 py-0.5 rounded-lg">
                  {femalePercent}%
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block">
                Năm {currentYear} (trên {genderTotal} ĐV)
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-pink-50 border border-pink-200 text-pink-600 flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-rose-200 p-5 shadow-xs flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-extrabold text-rose-700 block">
                Số lượng đảng viên:
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900 leading-none">
                  {partyMemberCount}
                </span>
                <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-lg">
                  {partyPercent}%
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block">
                Đoàn viên là Đảng viên ({currentYear})
              </span>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center flex-shrink-0">
              <Star className="w-5 h-5" />
            </div>
          </div>
        </div>
      </section>

      {/* Admin sees cross-branch Khối Đoàn 3D summary; Branch officer sees strictly their own branch statistics */}
      {isAdmin ? (
        <YouthBlocks3D
          branches={yearBranches}
          members={yearMembers}
          fees={yearFees}
          transfers={yearTransfers}
          evaluations={yearEvaluations}
          currentYear={currentYear}
          onNavigateToTab={onNavigateToTab}
        />
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl p-6 border border-emerald-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-emerald-700">
                  Tiến độ đoàn phí {ownBranchName}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Tổng hợp năm {currentYear} (chỉ tính đoàn viên đang sinh hoạt tại chi đoàn)
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center flex-shrink-0">
                <Coins className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-bold text-slate-700">Đã đóng trong năm:</span>
                <span className="text-xl font-extrabold text-emerald-700">
                  {paidMemberCount} / {branchActiveMembers.length} ĐV
                </span>
              </div>
              <div className="w-full h-2.5 bg-white rounded-full overflow-hidden border border-emerald-200">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${paidRatePercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                <span>Tỷ lệ hoàn thành: {paidRatePercent}%</span>
                <span>Tổng thu: {totalMonthFeesCollected.toLocaleString('vi-VN')} đ</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateToTab('fees')}
              className="text-xs font-bold text-emerald-700 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              Xem chi tiết đoàn phí chi đoàn <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white rounded-3xl p-6 border border-indigo-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-indigo-700">
                  Xếp loại đoàn viên {ownBranchName}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Kết quả đánh giá năm {currentYear} của riêng chi đoàn mình
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center flex-shrink-0">
                <Award className="w-5 h-5" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-2.5 text-center">
                <span className="block text-[9px] font-extrabold uppercase text-emerald-700">Xuất sắc</span>
                <span className="text-lg font-extrabold text-slate-900">{branchEvalSummary.excellent}</span>
              </div>
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5 text-center">
                <span className="block text-[9px] font-extrabold uppercase text-blue-700">Khá</span>
                <span className="text-lg font-extrabold text-slate-900">{branchEvalSummary.good}</span>
              </div>
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-2.5 text-center">
                <span className="block text-[9px] font-extrabold uppercase text-amber-700">TB</span>
                <span className="text-lg font-extrabold text-slate-900">{branchEvalSummary.average}</span>
              </div>
              <div className="bg-rose-50 border border-rose-100 rounded-xl p-2.5 text-center">
                <span className="block text-[9px] font-extrabold uppercase text-rose-700">Yếu</span>
                <span className="text-lg font-extrabold text-slate-900">{branchEvalSummary.weak}</span>
              </div>
              <div className="bg-slate-100 border border-slate-200 rounded-xl p-2.5 text-center col-span-2 sm:col-span-1">
                <span className="block text-[9px] font-extrabold uppercase text-slate-500">Chưa xếp</span>
                <span className="text-lg font-extrabold text-slate-600">{branchEvalSummary.unevaluated}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateToTab('evaluations')}
              className="text-xs font-bold text-indigo-700 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              Mở bảng đánh giá &amp; Phiếu nhận xét <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* Secondary Bento Row: Transfers & Finance */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        {/* Recent Transfers (6 cols) */}
        <div className="col-span-1 md:col-span-6 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
              Chuyển cơ sở ({currentYear})
            </h3>
            <div className="space-y-2.5">
              {yearTransfers.slice(0, 3).map((t) => {
                const name = members.find((m) => m.id === t.memberId)?.fullName || 'Đoàn viên';
                const statusColor =
                  t.status === 'APPROVED'
                    ? 'bg-emerald-500'
                    : t.status === 'PENDING'
                    ? 'bg-amber-500'
                    : 'bg-rose-500';
                return (
                  <div
                    key={t.id}
                    className="flex items-start space-x-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-100"
                  >
                    <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${statusColor}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{name}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {t.transferType === 'INCOMING'
                          ? `Đến từ: ${t.fromUnit}`
                          : `Đi: ${t.toUnit}`}
                      </p>
                    </div>
                  </div>
                );
              })}
              {yearTransfers.length === 0 && (
                <p className="text-xs text-slate-400 italic py-4 text-center">
                  Chưa có hồ sơ chuyển trong năm {currentYear}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={() => onNavigateToTab('transfers')}
            className="mt-4 text-xs font-bold text-indigo-600 hover:underline text-left inline-flex items-center gap-1.5"
          >
            Hồ sơ chuyển sinh hoạt <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Financial Report (6 cols) */}
        <div className="col-span-1 md:col-span-6 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between min-h-[220px]">
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">
              Báo cáo tài chính Đoàn
            </h3>
            <span className="text-[11px] text-slate-400 block mb-4">
              Nguồn thu đóng góp quỹ đoàn phí của cơ sở trong năm học {currentYear}
            </span>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-3">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Quy chuẩn:</span>
                <span className="font-semibold text-slate-800">
                  {standardFeeAmount.toLocaleString('vi-VN')}đ / thg
                </span>
              </div>
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Vận hành:</span>
                <span className={`font-semibold ${hasYearData ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {hasYearData ? 'Ổn định' : 'Chưa có dữ liệu'}
                </span>
              </div>
              <div className="border-t border-slate-200/60 pt-2.5 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-700">Lũy kế:</span>
                <span className="text-sm font-extrabold text-indigo-600">
                  {totalMonthFeesCollected.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-4">
            <button
              onClick={() => onNavigateToTab('fees')}
              className="text-[11px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold py-2.5 px-4 rounded-xl flex items-center justify-between transition-all"
            >
              <span>Vào Sổ đoàn phí</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onNavigateToTab('help')}
              className="text-[11px] hover:bg-slate-100 text-slate-600 font-semibold py-2.5 px-4 rounded-xl flex items-center justify-between transition-all border border-slate-200"
            >
              <span>Hướng dẫn</span>
              <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
