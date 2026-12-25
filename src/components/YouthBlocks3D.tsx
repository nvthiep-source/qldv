import React, { useMemo, useState } from 'react';
import { ChiDoan, ChuyenSinhHoat, DanhGiaXepLoai, DoanPhi, DoanVien } from '../types';
import { formatPhoneNumber } from '../utils/phone';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  Coins,
  Layers,
  Phone,
  ShieldCheck,
  Star,
  UserPlus,
  Users,
} from 'lucide-react';

interface YouthBlocks3DProps {
  branches: ChiDoan[];
  members: DoanVien[];
  fees: DoanPhi[];
  transfers: ChuyenSinhHoat[];
  evaluations: DanhGiaXepLoai[];
  currentYear: number;
  onNavigateToTab: (tabId: string) => void;
}

interface ThemeStyle {
  key: string;
  depthClass: string;
  headerBg: string;
  badgeBg: string;
  badgeText: string;
  accentBar: string;
  textAccent: string;
  borderTint: string;
  svgFront: string;
  svgFrontDark: string;
  svgTop: string;
  svgSide: string;
  dotBg: string;
}

const THEMES: ThemeStyle[] = [
  {
    key: 'indigo',
    depthClass: 'depth-indigo',
    headerBg: 'bg-gradient-to-r from-indigo-600 to-blue-600',
    badgeBg: 'bg-indigo-100',
    badgeText: 'text-indigo-700',
    accentBar: 'bg-indigo-600',
    textAccent: 'text-indigo-700',
    borderTint: 'border-indigo-200',
    svgFront: '#4f46e5',
    svgFrontDark: '#3730a3',
    svgTop: '#818cf8',
    svgSide: '#312e81',
    dotBg: 'bg-indigo-500',
  },
  {
    key: 'emerald',
    depthClass: 'depth-emerald',
    headerBg: 'bg-gradient-to-r from-emerald-600 to-teal-600',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-700',
    accentBar: 'bg-emerald-600',
    textAccent: 'text-emerald-700',
    borderTint: 'border-emerald-200',
    svgFront: '#059669',
    svgFrontDark: '#047857',
    svgTop: '#34d399',
    svgSide: '#065f46',
    dotBg: 'bg-emerald-500',
  },
  {
    key: 'amber',
    depthClass: 'depth-amber',
    headerBg: 'bg-gradient-to-r from-amber-500 to-orange-500',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-700',
    accentBar: 'bg-amber-500',
    textAccent: 'text-amber-700',
    borderTint: 'border-amber-200',
    svgFront: '#d97706',
    svgFrontDark: '#b45309',
    svgTop: '#fbbf24',
    svgSide: '#92400e',
    dotBg: 'bg-amber-500',
  },
  {
    key: 'cyan',
    depthClass: 'depth-cyan',
    headerBg: 'bg-gradient-to-r from-cyan-600 to-sky-600',
    badgeBg: 'bg-cyan-100',
    badgeText: 'text-cyan-700',
    accentBar: 'bg-cyan-600',
    textAccent: 'text-cyan-700',
    borderTint: 'border-cyan-200',
    svgFront: '#0891b2',
    svgFrontDark: '#0e7490',
    svgTop: '#22d3ee',
    svgSide: '#155e75',
    dotBg: 'bg-cyan-500',
  },
  {
    key: 'rose',
    depthClass: 'depth-rose',
    headerBg: 'bg-gradient-to-r from-rose-600 to-pink-600',
    badgeBg: 'bg-rose-100',
    badgeText: 'text-rose-700',
    accentBar: 'bg-rose-600',
    textAccent: 'text-rose-700',
    borderTint: 'border-rose-200',
    svgFront: '#e11d48',
    svgFrontDark: '#be123c',
    svgTop: '#fb7185',
    svgSide: '#9f1239',
    dotBg: 'bg-rose-500',
  },
];

function classifyBranchGroup(branchName: string): { id: string; label: string; order: number } {
  const lower = branchName.toLowerCase();
  // Tách rõ từng trường Mầm non và Tiểu học trước khi kiểm tra chung giáo viên / THCS / thôn
  if (/mầm\s*non|\bmn\b/.test(lower)) {
    if (/an\s*thịnh/.test(lower)) {
      return { id: 'cd-mn-anthinh', label: 'Chi đoàn Trường Mầm non An Thịnh', order: 4 };
    }
    if (/an\s*tập/.test(lower)) {
      return { id: 'cd-mn-antap', label: 'Chi đoàn Trường Mầm non An Tập', order: 5 };
    }
    if (/trung\s*kênh/.test(lower)) {
      return { id: 'cd-mn-trungkenh', label: 'Chi đoàn Trường Mầm non Trung Kênh', order: 3 };
    }
    return { id: 'khoi-mamnon', label: 'Khối Trường Mầm non', order: 6 };
  }
  if (/tiểu\s*học|\bth\b/.test(lower) && /trung\s*kênh/.test(lower)) {
    return { id: 'cd-th-trungkenh', label: 'Chi đoàn Trường Tiểu học Trung Kênh', order: 7 };
  }
  // Kiểm tra địa bàn dân cư và cán bộ giáo viên trước để tránh nhầm tên thôn (vd: thôn Trung Kênh, thôn 6)
  if (/thôn|xóm|khu|tổ|ấp|phố|làng|dân cư/.test(lower)) {
    return { id: 'khoi-dancu', label: 'Khối Địa bàn dân cư', order: 9 };
  }
  if (/cán bộ|giáo viên|cbgv|\bgv\b/.test(lower)) {
    return { id: 'khoi-cbgv', label: 'Khối Cán bộ Giáo viên', order: 8 };
  }
  if (/thpt|lương tài\s*2|(?:^|[^0-9])(10|11|12)(?:\s*[a-zà-ỹ0-9]|$|[^0-9])/.test(lower)) {
    return { id: 'chi-doan-thpt-lt2', label: 'Chi đoàn trường THPT Lương Tài 2', order: 1 };
  }
  if (/thcs|trung kênh|(?:^|[^0-9])([6789])(?:\s*[a-zà-ỹ0-9]|$|[^0-9])/.test(lower)) {
    return { id: 'chi-doan-thcs-tk', label: 'Chi đoàn THCS Trung Kênh', order: 2 };
  }
  return { id: 'khoi-khac', label: 'Khối Đoàn khác', order: 10 };
}

function getShortChartLabel(title: string): string {
  if (title === 'Chi đoàn trường THPT Lương Tài 2') return 'THPT Lương Tài 2';
  if (title === 'Chi đoàn THCS Trung Kênh') return 'THCS Trung Kênh';
  if (title === 'Chi đoàn Trường Mầm non Trung Kênh') return 'MN Trung Kênh';
  if (title === 'Chi đoàn Trường Mầm non An Thịnh') return 'MN An Thịnh';
  if (title === 'Chi đoàn Trường Mầm non An Tập') return 'MN An Tập';
  if (title === 'Chi đoàn Trường Tiểu học Trung Kênh') return 'TH Trung Kênh';
  if (title === 'Khối Cán bộ Giáo viên') return 'Cán bộ Giáo viên';
  if (title === 'Khối Địa bàn dân cư') return 'Địa bàn dân cư';
  return title.length > 22 ? `${title.slice(0, 21)}…` : title;
}

interface RatingSummary {
  excellent: number;
  good: number;
  average: number;
  weak: number;
  unevaluated: number;
}

interface BranchMetric {
  branch: ChiDoan;
  total: number;
  active: number;
  newCount: number;
  partyMembers: number;
  male: number;
  female: number;
  transferredOrRetired: number;
  paidMembers: number;
  feeRate: number;
  feeAmountCollected: number;
  ratingCounts: RatingSummary;
  pendingTransfers: number;
}

interface GroupData {
  id: string;
  label: string;
  order: number;
  theme: ThemeStyle;
  branches: BranchMetric[];
  totalMembers: number;
  activeMembers: number;
  newMembers: number;
  partyMembers: number;
  male: number;
  female: number;
  transferredOrRetired: number;
  paidMembers: number;
  feeRate: number;
  totalFeesCollected: number;
  ratingCounts: RatingSummary;
  pendingTransfers: number;
}

export default function YouthBlocks3D({
  branches,
  members,
  fees,
  transfers,
  evaluations,
  currentYear,
  onNavigateToTab,
}: YouthBlocks3DProps) {
  const [viewMode, setViewMode] = useState<'GROUP' | 'BRANCH'>('GROUP');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('ALL');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const groups: GroupData[] = useMemo(() => {
    const map = new Map<
      string,
      { id: string; label: string; order: number; branches: BranchMetric[] }
    >();

    branches.forEach((branch) => {
      const groupInfo = classifyBranchGroup(branch.name);
      const branchMembers = members.filter((m) => m.branchId === branch.id);
      const branchMemberIds = new Set(branchMembers.map((m) => m.id));
      const activeMembers = branchMembers.filter((m) => m.status === 'ACTIVE');
      const newMembers = activeMembers.filter((m) => m.isNewMember);
      const partyMembers = branchMembers.filter((m) => Boolean(m.isPartyMember)).length;
      const male = branchMembers.filter((m) => m.gender === 'Nam').length;
      const female = branchMembers.filter((m) => m.gender === 'Nữ').length;
      const transferredOrRetired = branchMembers.filter((m) => m.status !== 'ACTIVE').length;

      const yearPaidFees = fees.filter(
        (f) => f.year === currentYear && f.status === 'PAID' && branchMemberIds.has(f.memberId)
      );
      const paidMemberSet = new Set(yearPaidFees.map((f) => f.memberId));
      const paidMembers = activeMembers.filter((m) => paidMemberSet.has(m.id)).length;
      const feeRate =
        activeMembers.length > 0
          ? Math.round((paidMembers / activeMembers.length) * 100)
          : 0;
      const feeAmountCollected = yearPaidFees.reduce((sum, f) => sum + f.amount, 0);

      const ratingCounts = activeMembers.reduce<RatingSummary>(
        (acc, m) => {
          const ev = evaluations.find((e) => e.memberId === m.id && e.year === currentYear);
          if (ev?.rating === 'EXCELLENT') acc.excellent += 1;
          else if (ev?.rating === 'GOOD') acc.good += 1;
          else if (ev?.rating === 'AVERAGE') acc.average += 1;
          else if (ev?.rating === 'WEAK') acc.weak += 1;
          else acc.unevaluated += 1;
          return acc;
        },
        { excellent: 0, good: 0, average: 0, weak: 0, unevaluated: 0 }
      );

      const pendingTransfers = transfers.filter(
        (t) => t.status === 'PENDING' && branchMemberIds.has(t.memberId)
      ).length;

      const metric: BranchMetric = {
        branch,
        total: branchMembers.length,
        active: activeMembers.length,
        newCount: newMembers.length,
        partyMembers,
        male,
        female,
        transferredOrRetired,
        paidMembers,
        feeRate,
        feeAmountCollected,
        ratingCounts,
        pendingTransfers,
      };

      const existing = map.get(groupInfo.id);
      if (existing) {
        existing.branches.push(metric);
      } else {
        map.set(groupInfo.id, {
          ...groupInfo,
          branches: [metric],
        });
      }
    });

    return Array.from(map.values())
      .sort((a, b) => a.order - b.order)
      .map((g, idx) => {
        const totalMembers = g.branches.reduce((s, b) => s + b.total, 0);
        const activeMembers = g.branches.reduce((s, b) => s + b.active, 0);
        const paidMembers = g.branches.reduce((s, b) => s + b.paidMembers, 0);
        const ratingCounts = g.branches.reduce<RatingSummary>(
          (acc, b) => ({
            excellent: acc.excellent + b.ratingCounts.excellent,
            good: acc.good + b.ratingCounts.good,
            average: acc.average + b.ratingCounts.average,
            weak: acc.weak + b.ratingCounts.weak,
            unevaluated: acc.unevaluated + b.ratingCounts.unevaluated,
          }),
          { excellent: 0, good: 0, average: 0, weak: 0, unevaluated: 0 }
        );

        return {
          ...g,
          theme: THEMES[idx % THEMES.length],
          totalMembers,
          activeMembers,
          newMembers: g.branches.reduce((s, b) => s + b.newCount, 0),
          partyMembers: g.branches.reduce((s, b) => s + b.partyMembers, 0),
          male: g.branches.reduce((s, b) => s + b.male, 0),
          female: g.branches.reduce((s, b) => s + b.female, 0),
          transferredOrRetired: g.branches.reduce((s, b) => s + b.transferredOrRetired, 0),
          paidMembers,
          feeRate:
            activeMembers > 0 ? Math.round((paidMembers / activeMembers) * 100) : 0,
          totalFeesCollected: g.branches.reduce((s, b) => s + b.feeAmountCollected, 0),
          ratingCounts,
          pendingTransfers: g.branches.reduce((s, b) => s + b.pendingTransfers, 0),
        };
      });
  }, [branches, members, fees, transfers, evaluations, currentYear]);

  const effectiveSelectedGroupId =
    selectedGroupId === 'ALL' || groups.some((g) => g.id === selectedGroupId)
      ? selectedGroupId
      : 'ALL';

  const visibleGroups =
    effectiveSelectedGroupId === 'ALL'
      ? groups
      : groups.filter((g) => g.id === effectiveSelectedGroupId);

  // Chart items: unified by Khối when viewMode === 'GROUP', or per Chi đoàn when viewMode === 'BRANCH'
  const chartItems = useMemo(() => {
    if (viewMode === 'GROUP') {
      return visibleGroups.map((g) => ({
        id: g.id,
        title: g.label,
        subtitle: `${g.branches.length} Chi đoàn`,
        total: g.totalMembers,
        theme: g.theme,
        groupId: g.id,
      }));
    }
    return visibleGroups.flatMap((g) =>
      g.branches.map((bm) => ({
        id: bm.branch.id,
        title: bm.branch.name.replace(/^Chi đoàn\s+/i, ''),
        subtitle: g.label,
        total: bm.total,
        theme: g.theme,
        groupId: g.id,
      }))
    );
  }, [visibleGroups, viewMode]);

  const maxChartValue = Math.max(...chartItems.map((i) => i.total), 1);

  const svgWidth = Math.max(640, chartItems.length * 165 + 120);
  const svgHeight = 290;
  const baseLineY = 225;
  const maxColHeight = 148;
  const colWidth = viewMode === 'GROUP' ? 76 : 62;
  const dx = 24;
  const dy = 16;
  const usableWidth = svgWidth - 120;
  const step = chartItems.length > 0 ? usableWidth / chartItems.length : usableWidth;

  const handleOpenGroupDetails = (groupId: string) => {
    setSelectedGroupId(groupId);
    setViewMode('BRANCH');
  };

  return (
    <div className="space-y-6">
      {/* Header, Mode Toggle & 3D Isometric Column Chart */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/70 flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md flex-shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 uppercase tracking-tight">
                  {viewMode === 'GROUP'
                    ? 'Thống Kê Gộp Theo Từng Khối Đoàn'
                    : 'Chi Tiết Từng Chi Đoàn Trực Thuộc'}
                </h3>
                <p className="text-xs text-slate-500">
                  {viewMode === 'GROUP'
                    ? `Phân rõ Mầm non (Trung Kênh, An Thịnh, An Tập), Tiểu học Trung Kênh, THCS Trung Kênh (6–9) và THPT Lương Tài 2 (10–12) năm ${currentYear}`
                    : `Hiển thị từng Chi đoàn trong 1 ô nổi riêng biệt năm ${currentYear}`}
                </p>
              </div>
            </div>

            {/* View mode switcher */}
            <div className="inline-flex bg-slate-200/80 p-1 rounded-xl self-start lg:self-center">
              <button
                type="button"
                onClick={() => setViewMode('GROUP')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'GROUP'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gộp theo Khối
              </button>
              <button
                type="button"
                onClick={() => setViewMode('BRANCH')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'BRANCH'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Từng Chi đoàn
              </button>
            </div>
          </div>

          {/* Filter pills by Khối */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedGroupId('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                effectiveSelectedGroupId === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Tất cả ({groups.length} khối • {branches.length} chi đoàn)
            </button>
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGroupId(g.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border inline-flex items-center gap-1.5 ${
                  effectiveSelectedGroupId === g.id
                    ? `${g.theme.headerBg} text-white border-transparent shadow-sm`
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    effectiveSelectedGroupId === g.id ? 'bg-white' : g.theme.dotBg
                  }`}
                />
                <span>
                  {g.label} ({g.totalMembers} ĐV)
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* 3D Isometric Column Chart */}
        <div className="p-4 sm:p-6 stage-3d-grid bg-gradient-to-b from-slate-50/40 via-white to-slate-100/80">
          {chartItems.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="text-sm font-bold text-slate-500">
                Chưa có dữ liệu thống kê cho năm {currentYear}
              </p>
              <p className="text-xs text-slate-400">
                Khi có phát sinh đoàn phí, đánh giá xếp loại, chuyển sinh hoạt hoặc đoàn viên mới trong năm {currentYear}, số liệu sẽ tự động hiển thị tại đây.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full min-w-[540px] h-auto max-h-[290px] block"
                role="img"
                aria-label="Biểu đồ cột 3D thống kê đoàn viên theo khối Đoàn"
              >
                <defs>
                  {THEMES.map((t) => (
                    <linearGradient
                      key={t.key}
                      id={`grad-front-${t.key}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={t.svgFront} />
                      <stop offset="100%" stopColor={t.svgFrontDark} />
                    </linearGradient>
                  ))}
                  <linearGradient id="floor-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#f8fafc" stopOpacity="0.2" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = baseLineY - maxColHeight * ratio;
                  return (
                    <g key={ratio}>
                      <line
                        x1={48}
                        y1={y}
                        x2={svgWidth - 36}
                        y2={y}
                        stroke="#cbd5e1"
                        strokeDasharray="4 4"
                        strokeWidth={1}
                      />
                      <line
                        x1={48}
                        y1={y}
                        x2={48 + dx}
                        y2={y - dy}
                        stroke="#cbd5e1"
                        strokeDasharray="4 4"
                        strokeWidth={1}
                      />
                      <text
                        x={40}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748b"
                        fontSize={11}
                        fontWeight={600}
                      >
                        {Math.round(maxChartValue * ratio)}
                      </text>
                    </g>
                  );
                })}

                <polygon
                  points={`48,${baseLineY} ${svgWidth - 58},${baseLineY} ${svgWidth - 58 + dx},${baseLineY - dy} ${48 + dx},${baseLineY - dy}`}
                  fill="url(#floor-grad)"
                  stroke="#cbd5e1"
                  strokeWidth={1}
                />

                {chartItems.map((item, idx) => {
                  const h = Math.max(
                    Math.round((item.total / maxChartValue) * maxColHeight),
                    item.total > 0 ? 18 : 6
                  );
                  const centerX = 60 + step * idx + step / 2;
                  const x = centerX - colWidth / 2 - dx / 2;
                  const yTop = baseLineY - h;
                  const isHovered = hoveredId === item.id;
                  const lift = isHovered ? 6 : 0;

                  return (
                    <g
                      key={item.id}
                      className="cursor-pointer transition-all duration-200"
                      onMouseEnter={() => setHoveredId(item.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => {
                        if (viewMode === 'GROUP') {
                          handleOpenGroupDetails(item.groupId);
                        } else {
                          onNavigateToTab('members');
                        }
                      }}
                    >
                      <polygon
                        points={`${x + 8},${baseLineY + 2} ${x + colWidth + 14},${baseLineY + 2} ${x + colWidth + dx + 12},${baseLineY - dy + 6} ${x + dx + 8},${baseLineY - dy + 6}`}
                        fill="#0f172a"
                        opacity={isHovered ? 0.16 : 0.08}
                      />
                      <polygon
                        points={`${x},${yTop - lift} ${x + colWidth},${yTop - lift} ${x + colWidth},${baseLineY - lift} ${x},${baseLineY - lift}`}
                        fill={`url(#grad-front-${item.theme.key})`}
                      />
                      <rect
                        x={x + 5}
                        y={yTop - lift + 5}
                        width={7}
                        height={Math.max(h - 10, 2)}
                        fill="#ffffff"
                        opacity={0.18}
                        rx={2}
                      />
                      <polygon
                        points={`${x},${yTop - lift} ${x + dx},${yTop - dy - lift} ${x + colWidth + dx},${yTop - dy - lift} ${x + colWidth},${yTop - lift}`}
                        fill={item.theme.svgTop}
                      />
                      <polygon
                        points={`${x + colWidth},${yTop - lift} ${x + colWidth + dx},${yTop - dy - lift} ${x + colWidth + dx},${baseLineY - dy - lift} ${x + colWidth},${baseLineY - lift}`}
                        fill={item.theme.svgSide}
                      />
                      <text
                        x={x + colWidth / 2 + dx / 2}
                        y={yTop - dy - lift - 8}
                        textAnchor="middle"
                        fill={isHovered ? item.theme.svgSide : '#0f172a'}
                        fontSize={isHovered ? 15 : 13}
                        fontWeight={800}
                      >
                        {item.total} ĐV
                      </text>
                      <text
                        x={x + colWidth / 2 + 4}
                        y={baseLineY + 20}
                        textAnchor="middle"
                        fill="#1e293b"
                        fontSize={12}
                        fontWeight={700}
                      >
                        {getShortChartLabel(item.title)}
                      </text>
                      <text
                        x={x + colWidth / 2 + 4}
                        y={baseLineY + 37}
                        textAnchor="middle"
                        fill={item.theme.svgFrontDark}
                        fontSize={10}
                        fontWeight={700}
                      >
                        {item.subtitle}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          <div className="mt-3 pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              {groups.map((g) => (
                <div key={g.id} className="inline-flex items-center gap-1.5 font-semibold">
                  <span className={`w-3 h-3 rounded-sm ${g.theme.accentBar} shadow-xs`} />
                  <span>{g.label}:</span>
                  <span className="font-extrabold text-slate-900">
                    {g.totalMembers} ĐV ({g.branches.length} chi đoàn)
                  </span>
                </div>
              ))}
            </div>
            <span className="text-[10px] text-slate-400">
              {viewMode === 'GROUP'
                ? 'Bấm vào cột 3D của khối để xem chi tiết từng Chi đoàn bên trong'
                : 'Bấm vào cột 3D để mở danh sách hồ sơ đoàn viên'}
            </span>
          </div>
        </div>
      </section>

      {/* 3D Raised Summary Cards: UNIFIED BY KHỐI (default) */}
      {viewMode === 'GROUP' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 perspective-scene">
          {visibleGroups.map((group) => {
            const isHighlighted = hoveredId === group.id;
            const feeBarWidth = Math.max(Math.min(group.feeRate, 100), 0);

            return (
              <article
                key={group.id}
                onMouseEnter={() => setHoveredId(group.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`branch-card-3d ${group.theme.depthClass} rounded-2xl border-2 ${
                  isHighlighted ? 'border-slate-900' : group.theme.borderTint
                } bg-white p-5 flex flex-col justify-between gap-4`}
              >
                {/* Header: Khối Name + Total Orb */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${group.theme.badgeBg} ${group.theme.badgeText}`}
                      >
                        {group.branches.length} Chi đoàn
                      </span>
                      {group.pendingTransfers > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800">
                          <ArrowLeftRight className="w-3 h-3" />
                          {group.pendingTransfers} chờ chuyển
                        </span>
                      )}
                    </div>
                    <h4 className="text-lg font-extrabold text-slate-900">
                      {group.label}
                    </h4>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {group.branches.map((bm) => (
                        <span
                          key={bm.branch.id}
                          className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200"
                        >
                          {bm.branch.name.replace(/^Chi đoàn\s+/i, '')}: {bm.total}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    className={`w-14 h-14 rounded-2xl ${group.theme.headerBg} text-white flex flex-col items-center justify-center shadow-lg border-b-4 border-black/20 flex-shrink-0`}
                  >
                    <span className="text-xl font-extrabold leading-none">
                      {group.totalMembers}
                    </span>
                    <span className="text-[9px] uppercase font-bold tracking-wider opacity-90 mt-0.5">
                      Đoàn viên
                    </span>
                  </div>
                </div>

                {/* Aggregated Member Metrics */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-center">
                    <Users className="w-3.5 h-3.5 text-indigo-500 mx-auto mb-0.5" />
                    <span className="block text-sm font-extrabold text-slate-900">
                      {group.activeMembers}
                    </span>
                    <span className="block text-[9px] text-slate-500 font-semibold">
                      Sinh hoạt
                    </span>
                  </div>
                  <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl p-2 text-center">
                    <span className="block text-[10px] font-bold text-sky-600 mb-0.5">
                      Nam
                    </span>
                    <span className="block text-sm font-extrabold text-sky-800">
                      {group.male}
                    </span>
                    <span className="block text-[9px] text-sky-600 font-semibold">
                      Đoàn viên
                    </span>
                  </div>
                  <div className="bg-pink-50/70 border border-pink-200/80 rounded-xl p-2 text-center">
                    <span className="block text-[10px] font-bold text-pink-600 mb-0.5">
                      Nữ
                    </span>
                    <span className="block text-sm font-extrabold text-pink-800">
                      {group.female}
                    </span>
                    <span className="block text-[9px] text-pink-600 font-semibold">
                      Đoàn viên
                    </span>
                  </div>
                  <div className="bg-rose-50/70 border border-rose-200/80 rounded-xl p-2 text-center">
                    <Star className="w-3.5 h-3.5 text-rose-500 mx-auto mb-0.5" />
                    <span className="block text-sm font-extrabold text-rose-700">
                      {group.partyMembers}
                    </span>
                    <span className="block text-[9px] text-rose-600 font-semibold">
                      Đảng viên
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-center">
                    <UserPlus className="w-3.5 h-3.5 text-emerald-500 mx-auto mb-0.5" />
                    <span className="block text-sm font-extrabold text-slate-900">
                      +{group.newMembers}
                    </span>
                    <span className="block text-[9px] text-slate-500 font-semibold">
                      Mới nạp
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-center">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-amber-500 mx-auto mb-0.5" />
                    <span className="block text-sm font-extrabold text-slate-900">
                      {group.transferredOrRetired}
                    </span>
                    <span className="block text-[9px] text-slate-500 font-semibold">
                      Chuyển/TT
                    </span>
                  </div>
                </div>

                {/* Aggregated Fee Progress */}
                <div className="bg-slate-50/90 border border-slate-200/70 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                      <Coins className={`w-3.5 h-3.5 ${group.theme.textAccent}`} />
                      Đoàn phí {currentYear}: {group.paidMembers}/{group.activeMembers} ({group.feeRate}%)
                    </span>
                    <span className={`font-extrabold ${group.theme.textAccent}`}>
                      {group.totalFeesCollected.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                  <svg viewBox="0 0 100 6" className="w-full h-2 rounded-full overflow-hidden block">
                    <rect x="0" y="0" width="100" height="6" rx="3" fill="#e2e8f0" />
                    <rect
                      x="0"
                      y="0"
                      width={feeBarWidth}
                      height="6"
                      rx="3"
                      fill={group.theme.svgFront}
                    />
                  </svg>
                </div>

                {/* Aggregated Evaluation Summary */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    <span>Tổng hợp xếp loại năm {currentYear}:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Xuất sắc: {group.ratingCounts.excellent}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                      Khá: {group.ratingCounts.good}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                      TB: {group.ratingCounts.average}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                      Yếu: {group.ratingCounts.weak}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                      Chưa xếp: {group.ratingCounts.unevaluated}
                    </span>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleOpenGroupDetails(group.id)}
                    className={`inline-flex items-center gap-1 font-bold ${group.theme.textAccent} hover:underline`}
                  >
                    Tách chi tiết {group.branches.length} chi đoàn
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateToTab('members')}
                    className="text-[11px] font-bold text-slate-600 hover:text-slate-900"
                  >
                    Hồ sơ ĐV
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Individual 3D Raised Summary Box per Chi đoàn when toggled */
        <div className="space-y-6 perspective-scene">
          {visibleGroups.map((group) => (
            <section
              key={group.id}
              className={`block-pedestal-3d ${group.theme.depthClass} rounded-3xl border ${group.theme.borderTint} bg-white overflow-hidden`}
            >
              <div
                className={`${group.theme.headerBg} px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center font-extrabold text-sm border border-white/30">
                    {group.branches.length}
                  </div>
                  <div>
                    <h4 className="text-base font-extrabold tracking-tight uppercase">
                      {group.label}
                    </h4>
                    <p className="text-[11px] text-white/85 font-medium">
                      Gồm {group.branches.length} Chi đoàn • Đã thu quỹ: {group.totalFeesCollected.toLocaleString('vi-VN')} đ
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <div className="bg-white/15 border border-white/20 rounded-xl px-3 py-1.5 text-center">
                    <span className="block text-[9px] uppercase font-bold text-white/80">Tổng số</span>
                    <span className="font-extrabold text-sm">{group.totalMembers} ĐV</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewMode('GROUP')}
                    className="bg-white/20 hover:bg-white/30 border border-white/30 rounded-xl px-3 py-2 text-[11px] font-bold transition-colors"
                  >
                    Quay lại gộp khối
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6 stage-3d-grid bg-slate-50/70">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {group.branches.map((bm) => {
                    const isHighlighted = hoveredId === bm.branch.id;
                    const feeBarWidth = Math.max(Math.min(bm.feeRate, 100), 0);

                    return (
                      <article
                        key={bm.branch.id}
                        onMouseEnter={() => setHoveredId(bm.branch.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        className={`branch-card-3d ${group.theme.depthClass} rounded-2xl border-2 ${
                          isHighlighted ? 'border-slate-900' : group.theme.borderTint
                        } bg-white p-5 flex flex-col justify-between gap-4`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${group.theme.badgeBg} ${group.theme.badgeText}`}
                            >
                              {group.label}
                            </span>
                            <h5 className="text-lg font-extrabold text-slate-900 truncate">
                              {bm.branch.name}
                            </h5>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <ShieldCheck className={`w-3.5 h-3.5 ${group.theme.textAccent}`} />
                                Bí thư: <strong className="text-slate-800">{bm.branch.leader}</strong>
                              </span>
                              <span className="inline-flex items-center gap-1 text-slate-500 font-mono">
                                <Phone className="w-3 h-3" />
                                {bm.branch.contactPhone ? formatPhoneNumber(bm.branch.contactPhone) : 'Chưa cập nhật'}
                              </span>
                            </div>
                          </div>

                          <div
                            className={`w-14 h-14 rounded-2xl ${group.theme.headerBg} text-white flex flex-col items-center justify-center shadow-lg border-b-4 border-black/20 flex-shrink-0`}
                          >
                            <span className="text-xl font-extrabold leading-none">{bm.total}</span>
                            <span className="text-[9px] uppercase font-bold tracking-wider opacity-90 mt-0.5">
                              Đoàn viên
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-center">
                            <Users className="w-3.5 h-3.5 text-indigo-500 mx-auto mb-0.5" />
                            <span className="block text-sm font-extrabold text-slate-900">{bm.active}</span>
                            <span className="block text-[9px] text-slate-500 font-semibold">Sinh hoạt</span>
                          </div>
                          <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl p-2 text-center">
                            <span className="block text-[10px] font-bold text-sky-600 mb-0.5">Nam</span>
                            <span className="block text-sm font-extrabold text-sky-800">{bm.male}</span>
                            <span className="block text-[9px] text-sky-600 font-semibold">Đoàn viên</span>
                          </div>
                          <div className="bg-pink-50/70 border border-pink-200/80 rounded-xl p-2 text-center">
                            <span className="block text-[10px] font-bold text-pink-600 mb-0.5">Nữ</span>
                            <span className="block text-sm font-extrabold text-pink-800">{bm.female}</span>
                            <span className="block text-[9px] text-pink-600 font-semibold">Đoàn viên</span>
                          </div>
                          <div className="bg-rose-50/70 border border-rose-200/80 rounded-xl p-2 text-center">
                            <Star className="w-3.5 h-3.5 text-rose-500 mx-auto mb-0.5" />
                            <span className="block text-sm font-extrabold text-rose-700">{bm.partyMembers}</span>
                            <span className="block text-[9px] text-rose-600 font-semibold">Đảng viên</span>
                          </div>
                          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-center">
                            <UserPlus className="w-3.5 h-3.5 text-emerald-500 mx-auto mb-0.5" />
                            <span className="block text-sm font-extrabold text-slate-900">+{bm.newCount}</span>
                            <span className="block text-[9px] text-slate-500 font-semibold">Mới nạp</span>
                          </div>
                          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 text-center">
                            <ArrowLeftRight className="w-3.5 h-3.5 text-amber-500 mx-auto mb-0.5" />
                            <span className="block text-sm font-extrabold text-slate-900">{bm.transferredOrRetired}</span>
                            <span className="block text-[9px] text-slate-500 font-semibold">Chuyển/TT</span>
                          </div>
                        </div>

                        <div className="bg-slate-50/90 border border-slate-200/70 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                              <Coins className={`w-3.5 h-3.5 ${group.theme.textAccent}`} />
                              Đoàn phí {currentYear}: {bm.paidMembers}/{bm.active} ({bm.feeRate}%)
                            </span>
                            <span className={`font-extrabold ${group.theme.textAccent}`}>
                              {bm.feeAmountCollected.toLocaleString('vi-VN')} đ
                            </span>
                          </div>
                          <svg viewBox="0 0 100 6" className="w-full h-2 rounded-full overflow-hidden block">
                            <rect x="0" y="0" width="100" height="6" rx="3" fill="#e2e8f0" />
                            <rect x="0" y="0" width={feeBarWidth} height="6" rx="3" fill={group.theme.svgFront} />
                          </svg>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Xuất sắc: {bm.ratingCounts.excellent}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                            Khá: {bm.ratingCounts.good}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                            TB: {bm.ratingCounts.average}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                            Yếu: {bm.ratingCounts.weak}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                            Chưa xếp: {bm.ratingCounts.unevaluated}
                          </span>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => onNavigateToTab('evaluations')}
                            className="text-[11px] font-bold text-slate-600 hover:text-indigo-700"
                          >
                            Đánh giá / Nhận xét
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateToTab('members')}
                            className={`inline-flex items-center gap-1 font-bold ${group.theme.textAccent} hover:underline`}
                          >
                            Xem danh sách chi đoàn
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
