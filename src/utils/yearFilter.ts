import { ChuyenSinhHoat, DanhGiaXepLoai, DoanPhi, DoanVien } from '../types';

export const BASE_WORKING_YEAR = 2026;

/**
 * Strict year-scoping helper shared across Dashboard, ActiveMembersList,
 * FeeManager, and EvaluationManager:
 * - Year 2026 (base working year): includes all members.
 * - Year 2027+: ONLY includes members who have data recorded for that year
 *   (fee, evaluation, transfer, joinDate, or createdAt in that year).
 *   If no members were entered for 2027+, returns [].
 */
export function filterMembersForYear(
  members: DoanVien[],
  year: number,
  fees: DoanPhi[] = [],
  evaluations: DanhGiaXepLoai[] = [],
  transfers: ChuyenSinhHoat[] = []
): DoanVien[] {
  if (year === BASE_WORKING_YEAR) {
    return members;
  }

  const yearStr = String(year);
  const memberIdsWithActivity = new Set<string>();

  for (const f of fees) {
    if (f.year === year) memberIdsWithActivity.add(f.memberId);
  }
  for (const e of evaluations) {
    if (e.year === year) memberIdsWithActivity.add(e.memberId);
  }
  for (const t of transfers) {
    if ((t.transferDate || '').startsWith(yearStr)) {
      memberIdsWithActivity.add(t.memberId);
    }
  }

  return members.filter((m) => {
    const joinedInYear = (m.joinDate || '').startsWith(yearStr);
    const createdInYear = (m.createdAt || '').startsWith(yearStr);
    return memberIdsWithActivity.has(m.id) || joinedInYear || createdInYear;
  });
}
