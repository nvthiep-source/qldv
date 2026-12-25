import React, { useEffect, useMemo, useState } from 'react';
import {
  DoanVien,
  DanhGiaXepLoai,
  ChiDoan,
  RatingType,
  ReviewSlipData,
  SystemUser,
  DoanPhi,
  ChuyenSinhHoat,
} from '../types';
import { Check, Eye, FileDown } from 'lucide-react';
import ReviewSlipModal from './ReviewSlipModal';
import {
  createInitialSlipData,
  downloadReviewSlipPdf,
  ratingToGrade,
} from '../utils/reviewSlipDocx';
import { isReviewSlipEligibleBranch } from '../utils/permissions';
import { getMemberDisplayCode } from '../utils/qrMemberParser';
import { filterMembersForYear } from '../utils/yearFilter';

interface EvaluationManagerProps {
  members: DoanVien[];
  branches: ChiDoan[];
  evaluations: DanhGiaXepLoai[];
  fees?: DoanPhi[];
  transfers?: ChuyenSinhHoat[];
  users: SystemUser[];
  currentUser: SystemUser;
  onUpsertEvaluation: (
    memberId: string,
    year: number,
    rating: RatingType,
    notes?: string,
    reviewSlip?: ReviewSlipData
  ) => void;
}

export default function EvaluationManager({
  members,
  branches,
  evaluations,
  fees = [],
  transfers = [],
  users,
  currentUser,
  onUpsertEvaluation,
}: EvaluationManagerProps) {
  const isAdmin = currentUser?.role === 'ADMIN';
  const lockedBranchId = useMemo(() => {
    if (isAdmin) return null;
    if (currentUser?.branchId && branches.some((b) => b.id === currentUser.branchId)) {
      return currentUser.branchId;
    }
    return branches[0]?.id || null;
  }, [isAdmin, currentUser?.branchId, branches]);

  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedBranch, setSelectedBranch] = useState<string>(() => lockedBranchId || 'ALL');
  const [downloadError, setDownloadError] = useState<string>('');

  useEffect(() => {
    if (!isAdmin && lockedBranchId && selectedBranch !== lockedBranchId) {
      setSelectedBranch(lockedBranchId);
    } else if (isAdmin && selectedBranch !== 'ALL' && !branches.some((b) => b.id === selectedBranch)) {
      setSelectedBranch('ALL');
    }
  }, [isAdmin, lockedBranchId, selectedBranch, branches]);

  const effectiveBranch = !isAdmin && lockedBranchId ? lockedBranchId : selectedBranch;

  // Input states for writing a note
  const [editingId, setEditingId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [slipMemberId, setSlipMemberId] = useState<string | null>(null);
  const [downloadingMemberId, setDownloadingMemberId] = useState<string | null>(null);

  // Active members matching branch & strict year filter (2027+ empty until data is added)
  const branchActiveMembers = members.filter((m) => {
    const matchesBranch = effectiveBranch === 'ALL' || m.branchId === effectiveBranch;
    return matchesBranch && m.status === 'ACTIVE';
  });
  const activeMembers = filterMembersForYear(
    branchActiveMembers,
    selectedYear,
    fees,
    evaluations,
    transfers
  );

  // Calculate stats on ratings for selected year
  const ratingCounts = activeMembers.reduce(
    (acc, m) => {
      const evalRec = evaluations.find((e) => e.memberId === m.id && e.year === selectedYear);
      const rating = evalRec?.rating;
      if (rating === 'EXCELLENT') acc.excellent += 1;
      else if (rating === 'GOOD') acc.good += 1;
      else if (rating === 'AVERAGE') acc.average += 1;
      else if (rating === 'WEAK') acc.weak += 1;
      else acc.unevaluated += 1;

      return acc;
    },
    { excellent: 0, good: 0, average: 0, weak: 0, unevaluated: 0 }
  );

  const totalMembersCount = activeMembers.length;
  const getPercentage = (count: number) => {
    return totalMembersCount > 0 ? Math.round((count / totalMembersCount) * 100) : 0;
  };

  const handleUpdateRating = (memberId: string, rating: RatingType) => {
    const existingRec = evaluations.find((e) => e.memberId === memberId && e.year === selectedYear);
    const updatedSlip = existingRec?.reviewSlip
      ? { ...existingRec.reviewSlip, overall: ratingToGrade(rating) }
      : undefined;
    onUpsertEvaluation(memberId, selectedYear, rating, existingRec?.notes || '', updatedSlip);
  };

  const handleSaveNote = (memberId: string) => {
    const existingRec = evaluations.find((e) => e.memberId === memberId && e.year === selectedYear);
    // If no evaluation exists yet, default to GOOD when saving notes
    const currentRating = existingRec?.rating || 'GOOD';
    const updatedSlip = existingRec?.reviewSlip
      ? {
          ...existingRec.reviewSlip,
          detailedComment: noteText,
          includeNotes: Boolean(noteText.trim()),
        }
      : undefined;
    onUpsertEvaluation(memberId, selectedYear, currentRating, noteText, updatedSlip);
    setEditingId(null);
    setNoteText('');
  };

  const startEditingNote = (memberId: string, currentNote = '') => {
    setEditingId(memberId);
    setNoteText(currentNote);
  };

  const handleQuickDownload = async (member: DoanVien) => {
    const branch = branches.find((b) => b.id === member.branchId);
    if (!isReviewSlipEligibleBranch(branch)) return;
    const evalRec = evaluations.find(
      (e) => e.memberId === member.id && e.year === selectedYear
    );
    const slipData = createInitialSlipData(
      member,
      branch,
      evalRec,
      selectedYear,
      users,
      branches
    );
    setDownloadingMemberId(member.id);
    setDownloadError('');
    try {
      await downloadReviewSlipPdf(member, slipData);
    } catch {
      setDownloadError('Không thể tải phiếu nhận xét PDF lúc này. Vui lòng thử lại.');
    } finally {
      setDownloadingMemberId(null);
    }
  };

  return (
    <div id="evaluation-manager-root" className="space-y-6 text-left">
      {/* Title Header */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 space-y-2">
        <h2 className="text-xl font-bold text-gray-900">Đánh Giá & Xếp Loại Đoàn Viên Hàng Năm</h2>
        <p className="text-sm text-gray-500">
          Chấm điểm thi đua, nhận định năng lực hoạt động và phân cấp xếp loại đoàn viên cuối niên khóa.
        </p>
        <p className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2 inline-block">
          Lưu ý: Phiếu nhận xét (Mẫu 3 – Quy định 77) chỉ áp dụng cho <strong>Chi đoàn khối THPT</strong> và <strong>Chi đoàn thôn</strong>.
        </p>
      </div>

      {downloadError && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{downloadError}</span>
          <button
            type="button"
            onClick={() => setDownloadError('')}
            className="text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Year & Branch selections */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-gray-100 flex flex-col md:flex-row gap-4">
        <div className="md:w-1/3">
          <label className="block text-xs font-semibold text-gray-500 mb-1">Năm học đánh giá</label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-sm text-slate-700 font-semibold"
          >
            <option value={2026}>Năm học 2026</option>
            <option value={2027}>Năm học 2027</option>
            <option value={2028}>Năm học 2028</option>
            <option value={2029}>Năm học 2029</option>
            <option value={2030}>Năm học 2030</option>
          </select>
        </div>

        <div className="md:w-1/3">
          <label className="block text-xs font-semibold text-gray-500 mb-1">Chi đoàn lọc</label>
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

      {/* Visual Quality distribution breakdown metrics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 text-center">
          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-600 mb-1.5 uppercase">Xuất sắc</span>
          <span className="block text-2xl font-extrabold text-slate-800">{ratingCounts.excellent}</span>
          <span className="block text-[11px] text-slate-400 font-medium">{getPercentage(ratingCounts.excellent)}% tổng số</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 text-center">
          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-600 mb-1.5 uppercase">Khá</span>
          <span className="block text-2xl font-extrabold text-slate-800">{ratingCounts.good}</span>
          <span className="block text-[11px] text-slate-400 font-medium">{getPercentage(ratingCounts.good)}% tổng số</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 text-center">
          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-600 mb-1.5 uppercase">Trung bình</span>
          <span className="block text-2xl font-extrabold text-slate-800">{ratingCounts.average}</span>
          <span className="block text-[11px] text-slate-400 font-medium">{getPercentage(ratingCounts.average)}% tổng số</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 text-center">
          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-600 mb-1.5 uppercase">Yếu kém</span>
          <span className="block text-2xl font-extrabold text-slate-800">{ratingCounts.weak}</span>
          <span className="block text-[11px] text-slate-400 font-medium">{getPercentage(ratingCounts.weak)}% tổng số</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 text-center col-span-2 md:col-span-1">
          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 mb-1.5 uppercase font-mono">Chưa xếp</span>
          <span className="block text-2xl font-extrabold text-slate-500">{ratingCounts.unevaluated}</span>
          <span className="block text-[11px] text-slate-400 font-medium">{getPercentage(ratingCounts.unevaluated)}% tổng số</span>
        </div>
      </div>

      {/* Main evaluation table list */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left font-sans text-sm">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200/50 text-slate-650 text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Tên đoàn viên</th>
                <th className="py-3 px-4">Chi đoàn</th>
                <th className="py-3 px-4">Đánh giá chung ({selectedYear})</th>
                <th className="py-3 px-4">Nhận xét nhận xét chi tiết / Đề xuất của Chi đoàn</th>
                <th className="py-3 px-4 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeMembers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400 italic">
                    Chưa có đoàn viên nào trong năm học {selectedYear}.
                  </td>
                </tr>
              ) : (
                activeMembers.map((m) => {
                  const evalRec = evaluations.find((e) => e.memberId === m.id && e.year === selectedYear);
                  const branch = branches.find((b) => b.id === m.branchId);
                  const canUseReviewSlip = isReviewSlipEligibleBranch(branch);
                  const isNoteEditing = editingId === m.id;

                  return (
                    <tr id={`eval-member-[${m.id}]`} key={m.id} className="hover:bg-slate-50/30 transition-all">
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-800 block">{m.fullName}</span>
                        <span className="text-[11px] text-slate-400 block font-mono">
                          Mã (CCCD): {getMemberDisplayCode(m)}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-700">
                          {branches.find((b) => b.id === m.branchId)?.name || 'Chưa nhóm'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <select
                          value={evalRec?.rating || ''}
                          onChange={(e) => handleUpdateRating(m.id, e.target.value as RatingType)}
                          className={`text-xs font-bold rounded-lg px-2 py-1.5 border focus:bg-white select-indigo ${
                            evalRec?.rating === 'EXCELLENT' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                            evalRec?.rating === 'GOOD' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                            evalRec?.rating === 'AVERAGE' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                            evalRec?.rating === 'WEAK' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                            'bg-slate-100 text-slate-500 border-slate-200'
                          }`}
                        >
                          <option value="">-- Chưa xếp --</option>
                          <option value="EXCELLENT">Xuất sắc</option>
                          <option value="GOOD">Khá</option>
                          <option value="AVERAGE">Trung bình</option>
                          <option value="WEAK">Yếu kém</option>
                        </select>
                      </td>

                      <td className="py-3 px-4 text-xs font-medium text-slate-600">
                        {isNoteEditing ? (
                          <div className="flex items-center gap-2 max-w-sm">
                            <input
                              type="text"
                              value={noteText}
                              onChange={(e) => setNoteText(e.target.value)}
                              className="bg-slate-50 border border-slate-2 w-full px-2 py-1 rounded text-xs"
                              placeholder="Nhập ghi chép ưu nhược điểm"
                            />
                            <button
                              onClick={() => handleSaveNote(m.id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded p-1"
                              title="Ghi nhận"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p onClick={() => startEditingNote(m.id, evalRec?.notes || '')} className="italic hover:bg-slate-50 p-1 rounded cursor-pointer min-h-[25px] flex items-center justify-between group">
                            <span>{evalRec?.notes || 'Bấm vào để nhập bổ sung nhận xét...'}</span>
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {!isNoteEditing && (
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEditingNote(m.id, evalRec?.notes || '')}
                              className="text-xs text-indigo-600 hover:text-indigo-800 font-bold"
                            >
                              Viết nhận xét
                            </button>
                            {canUseReviewSlip ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSlipMemberId(m.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors"
                                  title="Xem trước và chỉnh sửa Phiếu nhận xét (Mẫu 3)"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Xem trước</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickDownload(m)}
                                  disabled={downloadingMemberId === m.id}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors disabled:opacity-60 ${
                                    evalRec?.notes?.trim() || evalRec?.reviewSlip
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                  }`}
                                  title="Tải nhanh file PDF Phiếu nhận xét (Mẫu 3)"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                  <span>Tải PDF</span>
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] font-semibold text-slate-400 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
                                Phiếu NX: Chỉ THPT &amp; Thôn
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Slip Modal (Mẫu 3) */}
      {slipMemberId && (() => {
        const targetMember = members.find((m) => m.id === slipMemberId);
        if (!targetMember) return null;
        const targetBranch = branches.find((b) => b.id === targetMember.branchId);
        if (!isReviewSlipEligibleBranch(targetBranch)) return null;
        const targetEval = evaluations.find(
          (e) => e.memberId === targetMember.id && e.year === selectedYear
        );
        return (
          <ReviewSlipModal
            member={targetMember}
            branch={targetBranch}
            evaluation={targetEval}
            selectedYear={selectedYear}
            users={users}
            allBranches={branches}
            currentUser={currentUser}
            onClose={() => setSlipMemberId(null)}
            onSave={(memberId, year, rating, notes, reviewSlip) => {
              onUpsertEvaluation(memberId, year, rating, notes, reviewSlip);
            }}
          />
        );
      })()}
    </div>
  );
}
