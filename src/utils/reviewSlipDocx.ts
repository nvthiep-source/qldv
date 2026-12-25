import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
} from 'docx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  ChiDoan,
  DanhGiaXepLoai,
  DoanVien,
  RatingType,
  ReviewSlipData,
  SlipGrade,
  SlipParticipation,
  SlipProposal,
  SystemUser,
} from '../types';
import { getBranchScope } from './permissions';
import { normalizeVietnamese } from './qrMemberParser';

const DEFAULTS_STORAGE_KEY = 'y_review_slip_defaults';

type SlipSharedDefaults = Pick<
  ReviewSlipData,
  | 'communeUnion'
  | 'residenceBranch'
  | 'location'
  | 'schoolName'
  | 'regulationIssuer'
  | 'communeConfirmTitle'
  | 'communeSecretary'
>;

export const GRADE_OPTIONS: { value: SlipGrade; label: string }[] = [
  { value: 'TOT', label: 'Tốt' },
  { value: 'KHA', label: 'Khá' },
  { value: 'TRUNG_BINH', label: 'Trung bình' },
  { value: 'YEU', label: 'Yếu' },
];

export const PARTICIPATION_OPTIONS: { value: SlipParticipation; label: string }[] = [
  { value: 'DAY_DU_TICH_CUC', label: 'Đầy đủ, tích cực' },
  { value: 'DAY_DU_CHUA_TICH_CUC', label: 'Đầy đủ nhưng chưa tích cực' },
  { value: 'CHUA_DAY_DU', label: 'Chưa đầy đủ' },
  { value: 'KHONG_THAM_GIA', label: 'Không tham gia' },
];

export const PROPOSAL_OPTIONS: { value: SlipProposal; label: string }[] = [
  { value: 'BIEU_DUONG', label: 'Đề nghị biểu dương' },
  { value: 'KHONG_DE_NGHI', label: 'Không đề nghị' },
  { value: 'NHAC_NHO', label: 'Đề nghị nhắc nhở' },
];

export function ratingToGrade(rating?: RatingType): SlipGrade {
  switch (rating) {
    case 'EXCELLENT':
      return 'TOT';
    case 'GOOD':
      return 'KHA';
    case 'AVERAGE':
      return 'TRUNG_BINH';
    case 'WEAK':
      return 'YEU';
    default:
      return 'TOT';
  }
}

export function gradeToRating(grade: SlipGrade): RatingType {
  switch (grade) {
    case 'TOT':
      return 'EXCELLENT';
    case 'KHA':
      return 'GOOD';
    case 'TRUNG_BINH':
      return 'AVERAGE';
    case 'YEU':
      return 'WEAK';
  }
}

function defaultParticipationFromRating(rating?: RatingType): SlipParticipation {
  switch (rating) {
    case 'EXCELLENT':
      return 'DAY_DU_TICH_CUC';
    case 'GOOD':
      return 'DAY_DU_CHUA_TICH_CUC';
    case 'AVERAGE':
      return 'CHUA_DAY_DU';
    case 'WEAK':
      return 'KHONG_THAM_GIA';
    default:
      return 'DAY_DU_TICH_CUC';
  }
}

function defaultProposalFromRating(rating?: RatingType): SlipProposal {
  switch (rating) {
    case 'EXCELLENT':
      return 'BIEU_DUONG';
    case 'GOOD':
      return 'KHONG_DE_NGHI';
    case 'AVERAGE':
    case 'WEAK':
      return 'NHAC_NHO';
    default:
      return 'KHONG_DE_NGHI';
  }
}

export function loadSlipDefaults(): Partial<SlipSharedDefaults> {
  try {
    const raw = localStorage.getItem(DEFAULTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveSlipDefaults(data: ReviewSlipData): void {
  const shared: SlipSharedDefaults = {
    communeUnion: data.communeUnion,
    residenceBranch: data.residenceBranch,
    location: data.location,
    schoolName: data.schoolName,
    regulationIssuer: data.regulationIssuer,
    communeConfirmTitle: data.communeConfirmTitle,
    communeSecretary: data.communeSecretary,
  };
  try {
    localStorage.setItem(DEFAULTS_STORAGE_KEY, JSON.stringify(shared));
  } catch {
    // ignore storage errors
  }
}

function resolveVillageSecretaryName(
  branch: ChiDoan | undefined,
  residenceBranch: string | undefined,
  users?: SystemUser[],
  allBranches?: ChiDoan[]
): string {
  const getDisplayName = (u: SystemUser) =>
    (u.signatureName || u.fullName || '').trim();

  if (users && users.length > 0) {
    const activeVillageOfficers = users.filter(
      (u) => u.role === 'VILLAGE_OFFICER' && u.isActive !== false && getDisplayName(u)
    );
    const anyVillageOfficers =
      activeVillageOfficers.length > 0
        ? activeVillageOfficers
        : users.filter((u) => u.role === 'VILLAGE_OFFICER' && getDisplayName(u));

    // 1. Prefer village officer assigned directly to the member's village branch
    if (branch && getBranchScope(branch) === 'VILLAGE') {
      const exactAssigned = anyVillageOfficers.find((u) => u.branchId === branch.id);
      if (exactAssigned) return getDisplayName(exactAssigned);
    }

    // 2. Match village officer assigned to the residenceBranch name
    const normalizedResidence = normalizeVietnamese(residenceBranch || '');
    if (normalizedResidence && allBranches && allBranches.length > 0) {
      const matchedResidenceBranch = allBranches.find((b) => {
        if (getBranchScope(b) !== 'VILLAGE') return false;
        const normName = normalizeVietnamese(b.name);
        const normShort = normName.replace(/^chi doan\s+/, '');
        return (
          normName.includes(normalizedResidence) ||
          normalizedResidence.includes(normShort) ||
          normalizedResidence.includes(normName)
        );
      });
      if (matchedResidenceBranch) {
        const officer = anyVillageOfficers.find(
          (u) => u.branchId === matchedResidenceBranch.id
        );
        if (officer) return getDisplayName(officer);
      }
    }

    // 3. Fallback to first available village officer account
    if (anyVillageOfficers.length > 0) {
      return getDisplayName(anyVillageOfficers[0]);
    }
  }

  return branch?.leader?.trim() || '';
}

export function createInitialSlipData(
  member: DoanVien,
  branch: ChiDoan | undefined,
  evaluation: DanhGiaXepLoai | undefined,
  selectedYear: number,
  users?: SystemUser[],
  allBranches?: ChiDoan[]
): ReviewSlipData {
  const savedDefaults = loadSlipDefaults();
  if (evaluation?.reviewSlip) {
    const existingBranchSec = evaluation.reviewSlip.branchSecretary?.trim() || '';
    const resolvedBranchSec =
      existingBranchSec ||
      resolveVillageSecretaryName(
        branch,
        evaluation.reviewSlip.residenceBranch || savedDefaults.residenceBranch,
        users,
        allBranches
      );
    return {
      ...evaluation.reviewSlip,
      communeSecretary:
        evaluation.reviewSlip.communeSecretary ??
        savedDefaults.communeSecretary ??
        'Phạm Thị Hà',
      branchSecretary: resolvedBranchSec,
      detailedComment:
        evaluation.reviewSlip.detailedComment || evaluation.notes || '',
    };
  }

  const rating = evaluation?.rating;
  const grade = ratingToGrade(rating);
  const now = new Date();
  const rawBranchName = branch?.name || '';
  const shortBranchName = rawBranchName.replace(/^Chi đoàn\s+/i, '').trim();
  const defaultBranchSecretary = resolveVillageSecretaryName(
    branch,
    savedDefaults.residenceBranch,
    users,
    allBranches
  );

  return {
    communeUnion: savedDefaults.communeUnion || 'BCH ĐOÀN XÃ TRUNG KÊNH',
    residenceBranch: savedDefaults.residenceBranch || '',
    location: savedDefaults.location || 'Trung Kênh',
    day: '',
    month: String(now.getMonth() + 1),
    year: String(selectedYear),
    memberBranchName: shortBranchName,
    schoolName: savedDefaults.schoolName || '',
    schoolYear: `${selectedYear - 1} - ${selectedYear}`,
    regulationIssuer:
      savedDefaults.regulationIssuer || 'Tỉnh đoàn - Sở Giáo dục và Đào tạo',
    ethics: grade,
    participation: defaultParticipationFromRating(rating),
    proposal: defaultProposalFromRating(rating),
    overall: grade,
    includeNotes: Boolean(evaluation?.notes?.trim()),
    detailedComment: evaluation?.notes || '',
    communeConfirmTitle:
      savedDefaults.communeConfirmTitle ||
      'Xác nhận của Đoàn xã, phường, thị trấn',
    communeSecretary: savedDefaults.communeSecretary || 'Phạm Thị Hà',
    branchSecretary: defaultBranchSecretary,
  };
}

export function computeReviewSlipContentHash(
  member: Pick<DoanVien, 'id' | 'fullName'>,
  data: ReviewSlipData
): string {
  const canonical = [
    member.id,
    member.fullName.trim(),
    data.communeUnion.trim(),
    data.residenceBranch.trim(),
    data.location.trim(),
    data.day.trim(),
    data.month.trim(),
    data.year.trim(),
    data.memberBranchName.trim(),
    data.schoolName.trim(),
    data.schoolYear.trim(),
    data.regulationIssuer.trim(),
    data.ethics,
    data.participation,
    data.proposal,
    data.overall,
    data.includeNotes ? '1' : '0',
    data.detailedComment.trim(),
    data.communeConfirmTitle.trim(),
    data.communeSecretary.trim(),
    data.branchSecretary.trim(),
  ].join('|');

  // Lightweight deterministic FNV-1a 32-bit hex digest
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export type SignatureValidityCode =
  | 'VALID'
  | 'PARTIAL'
  | 'TAMPERED'
  | 'UNCONFIRMED'
  | 'EMPTY';

export interface SignatureValidityInfo {
  code: SignatureValidityCode;
  isValid: boolean;
  label: string;
  description: string;
  currentHash: string;
  totalOverlays: number;
  confirmedCount: number;
  unconfirmedCount: number;
}

export function evaluateSlipSignatureStatus(
  member: Pick<DoanVien, 'id' | 'fullName'>,
  data: ReviewSlipData
): SignatureValidityInfo {
  const overlays = data.overlays || [];
  const totalOverlays = overlays.length;
  const confirmedCount = overlays.filter((o) => Boolean(o.confirmed)).length;
  const unconfirmedCount = totalOverlays - confirmedCount;
  const currentHash = computeReviewSlipContentHash(member, data);

  if (totalOverlays === 0) {
    return {
      code: 'EMPTY',
      isValid: false,
      label: 'Chưa có chữ ký / con dấu',
      description: 'Phiếu nhận xét chưa được chèn chữ ký hoặc con dấu nào.',
      currentHash,
      totalOverlays,
      confirmedCount,
      unconfirmedCount,
    };
  }

  if (confirmedCount === 0) {
    return {
      code: 'UNCONFIRMED',
      isValid: false,
      label: 'Chưa xác nhận chữ ký',
      description: 'Đã chèn chữ ký/dấu nhưng chưa bấm dấu tích (✓) để xác nhận.',
      currentHash,
      totalOverlays,
      confirmedCount,
      unconfirmedCount,
    };
  }

  if (!data.signatureContentHash || data.signatureContentHash !== currentHash) {
    return {
      code: 'TAMPERED',
      isValid: false,
      label: 'Không hợp lệ (Nội dung đã thay đổi)',
      description:
        'Nội dung phiếu nhận xét đã bị chỉnh sửa sau khi ký. Vui lòng kiểm tra và bấm xác nhận lại.',
      currentHash,
      totalOverlays,
      confirmedCount,
      unconfirmedCount,
    };
  }

  if (unconfirmedCount > 0) {
    return {
      code: 'PARTIAL',
      isValid: false,
      label: 'Hợp lệ một phần',
      description: `Đã xác nhận ${confirmedCount}/${totalOverlays} chữ ký/con dấu. Vẫn còn ${unconfirmedCount} mục chưa bấm tích (✓).`,
      currentHash,
      totalOverlays,
      confirmedCount,
      unconfirmedCount,
    };
  }

  return {
    code: 'VALID',
    isValid: true,
    label: 'Chữ ký hợp lệ',
    description:
      'Tất cả chữ ký và con dấu đã được xác nhận đầy đủ, nội dung phiếu nguyên vẹn kể từ lúc ký.',
    currentHash,
    totalOverlays,
    confirmedCount,
    unconfirmedCount,
  };
}

export function formatSlipDateTime(iso?: string): string {
  if (!iso) return 'Chưa có';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Không xác định';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const FONT_NAME = 'Times New Roman';
const FONT = {
  ascii: FONT_NAME,
  hAnsi: FONT_NAME,
  cs: FONT_NAME,
  eastAsia: FONT_NAME,
};
const TEXT_SIZE = 26; // 13pt (Word half-points: 13 * 2 = 26)
const CHECKBOX_SIZE = 26; // 13pt

function checkboxRuns(label: string, checked: boolean): TextRun[] {
  return [
    new TextRun({
      text: `${label} `,
      font: FONT,
      size: TEXT_SIZE,
    }),
    new TextRun({
      text: checked ? '☑' : '☐',
      font: FONT,
      size: CHECKBOX_SIZE,
    }),
  ];
}

function dotsOrValue(value: string, dots: string): string {
  const trimmed = value.trim();
  return trimmed ? trimmed : dots;
}

function formatDateLine(data: ReviewSlipData): string {
  const loc = data.location.trim() || '...................';
  const d = data.day.trim() || '....';
  const m = data.month.trim() || '....';
  const y = data.year.trim() || '20....';
  return `${loc}, ngày ${d} tháng ${m} năm ${y}`;
}

export function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .trim()
    .replace(/\s+/g, '_');
}

export async function generateReviewSlipDocx(
  member: DoanVien,
  data: ReviewSlipData
): Promise<Blob> {
  const residenceDisplay = dotsOrValue(data.residenceBranch, '.............................');
  const branchShort = data.memberBranchName.replace(/^Chi đoàn\s+/i, '').trim();
  const memberBranchDisplay = dotsOrValue(branchShort, '.......................');
  const schoolDisplay = dotsOrValue(data.schoolName, '...........................');
  const issuerDisplay = data.regulationIssuer.trim() || 'Tỉnh đoàn - Sở Giáo dục và Đào tạo';
  const schoolYearDisplay = data.schoolYear.trim() || '.......... - ..........';
  const communeHeader = data.communeUnion.trim() || 'BCH ĐOÀN (XÃ, PHƯỜNG, THỊ TRẤN...)';

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      ...NO_BORDER,
      insideHorizontal: NO_BORDER.top,
      insideVertical: NO_BORDER.top,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: 'Mẫu 3',
                    bold: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: communeHeader.toUpperCase(),
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 80 },
                children: [
                  new TextRun({
                    text: '...............................',
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 20 },
                children: [
                  new TextRun({
                    text: `CHI ĐOÀN ${dotsOrValue(data.memberBranchName || data.residenceBranch, '..................').toUpperCase()}`,
                    bold: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 120 },
                children: [
                  new TextRun({
                    text: '***',
                    bold: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 240, after: 120 },
                children: [
                  new TextRun({
                    text: 'ĐOÀN TNCS HỒ CHÍ MINH',
                    bold: true,
                    underline: { type: UnderlineType.SINGLE },
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 120 },
                children: [
                  new TextRun({
                    text: formatDateLine(data),
                    italics: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 4-column checkbox row helper
  const fourColCheckboxTable = (
    items: { value: SlipGrade; label: string }[],
    selected: SlipGrade
  ) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        ...NO_BORDER,
        insideHorizontal: NO_BORDER.top,
        insideVertical: NO_BORDER.top,
      },
      rows: [
        new TableRow({
          children: items.map(
            (item) =>
              new TableCell({
                width: { size: 25, type: WidthType.PERCENTAGE },
                borders: NO_BORDER,
                children: [
                  new Paragraph({
                    indent: { left: 280 },
                    spacing: { before: 40, after: 80 },
                    children: checkboxRuns(item.label, selected === item.value),
                  }),
                ],
              })
          ),
        }),
      ],
    });

  const participationTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      ...NO_BORDER,
      insideHorizontal: NO_BORDER.top,
      insideVertical: NO_BORDER.top,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                indent: { left: 280 },
                spacing: { before: 40, after: 60 },
                children: checkboxRuns(
                  'Đầy đủ, tích cực',
                  data.participation === 'DAY_DU_TICH_CUC'
                ),
              }),
            ],
          }),
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                indent: { left: 200 },
                spacing: { before: 40, after: 60 },
                children: checkboxRuns(
                  'Đầy đủ nhưng chưa tích cực',
                  data.participation === 'DAY_DU_CHUA_TICH_CUC'
                ),
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                indent: { left: 280 },
                spacing: { before: 20, after: 80 },
                children: checkboxRuns(
                  'Chưa đầy đủ',
                  data.participation === 'CHUA_DAY_DU'
                ),
              }),
            ],
          }),
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                indent: { left: 200 },
                spacing: { before: 20, after: 80 },
                children: checkboxRuns(
                  'Không tham gia',
                  data.participation === 'KHONG_THAM_GIA'
                ),
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const proposalTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      ...NO_BORDER,
      insideHorizontal: NO_BORDER.top,
      insideVertical: NO_BORDER.top,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 36, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                indent: { left: 280 },
                spacing: { before: 40, after: 80 },
                children: checkboxRuns(
                  'Đề nghị biểu dương',
                  data.proposal === 'BIEU_DUONG'
                ),
              }),
            ],
          }),
          new TableCell({
            width: { size: 31, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                spacing: { before: 40, after: 80 },
                alignment: AlignmentType.CENTER,
                children: checkboxRuns(
                  'Không đề nghị',
                  data.proposal === 'KHONG_DE_NGHI'
                ),
              }),
            ],
          }),
          new TableCell({
            width: { size: 33, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                spacing: { before: 40, after: 80 },
                children: checkboxRuns(
                  'Đề nghị nhắc nhở',
                  data.proposal === 'NHAC_NHO'
                ),
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      ...NO_BORDER,
      insideHorizontal: NO_BORDER.top,
      insideVertical: NO_BORDER.top,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 320, after: 80 },
                children: [
                  new TextRun({
                    text:
                      data.communeConfirmTitle.trim() ||
                      'Xác nhận của Đoàn xã, phường, thị trấn',
                    bold: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 900 },
                children: [
                  new TextRun({
                    text: '(Ký tên, đóng dấu)',
                    italics: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              ...(data.communeSecretary.trim()
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: data.communeSecretary.trim(),
                          bold: true,
                          font: FONT,
                          size: TEXT_SIZE,
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 320, after: 40 },
                children: [
                  new TextRun({
                    text: 'TM. BCH CHI ĐOÀN',
                    bold: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 1220 },
                children: [
                  new TextRun({
                    text: 'BÍ THƯ',
                    bold: true,
                    font: FONT,
                    size: TEXT_SIZE,
                  }),
                ],
              }),
              ...(data.branchSecretary.trim()
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: data.branchSecretary.trim(),
                          bold: true,
                          font: FONT,
                          size: TEXT_SIZE,
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
        ],
      }),
    ],
  });

  const children: (Paragraph | Table)[] = [
    headerTable,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 60 },
      children: [
        new TextRun({
          text: 'PHIẾU NHẬN XÉT',
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: 'Kết quả thực hiện Quy định 77 về tham gia sinh hoạt tại địa bàn dân cư',
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: '---------',
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { firstLine: 560 },
      spacing: { after: 140, line: 340 },
      children: [
        new TextRun({
          text: `Chi đoàn ${residenceDisplay} đánh giá, nhận xét kết quả thực hiện Quy định 77 giữa ${issuerDisplay} về tình hình sinh hoạt Đoàn nơi cư trú của đoàn viên: `,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: member.fullName,
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: ` Chi đoàn ${memberBranchDisplay} Đoàn trường ${schoolDisplay} trong thời gian `,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: `năm học ${schoolYearDisplay}`,
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: ' như sau:',
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    // Item 1
    new Paragraph({
      indent: { firstLine: 560 },
      spacing: { before: 80, after: 40, line: 320 },
      children: [
        new TextRun({
          text: '1. ',
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: 'Có ý thức rèn luyện đạo đức, lối sống và tuân thủ pháp luật',
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    fourColCheckboxTable(GRADE_OPTIONS, data.ethics),
    // Item 2
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { firstLine: 560 },
      spacing: { before: 80, after: 40, line: 320 },
      children: [
        new TextRun({
          text: '2. ',
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: 'Tham gia đầy đủ, nghiêm túc các buổi sinh hoạt Đoàn và tích cực tham gia các hoạt động khác tại địa phương nơi cư trú.',
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    participationTable,
    // Item 3
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { firstLine: 560 },
      spacing: { before: 80, after: 40, line: 320 },
      children: [
        new TextRun({
          text: '3. ',
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: 'Đề xuất Đoàn trường biểu dương hoặc nhắc nhở, xem xét xử lý theo quy định đối với đoàn viên chưa thực hiện tốt.',
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    proposalTable,
    // Item 4
    new Paragraph({
      indent: { firstLine: 560 },
      spacing: { before: 80, after: 40, line: 320 },
      children: [
        new TextRun({
          text: '4. ',
          bold: true,
          font: FONT,
          size: TEXT_SIZE,
        }),
        new TextRun({
          text: 'Nhận xét chung:',
          font: FONT,
          size: TEXT_SIZE,
        }),
      ],
    }),
    fourColCheckboxTable(GRADE_OPTIONS, data.overall),
  ];

  if (data.includeNotes && data.detailedComment.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { left: 280 },
        spacing: { before: 60, after: 80, line: 320 },
        children: [
          new TextRun({
            text: 'Nhận xét cụ thể: ',
            italics: true,
            bold: true,
            font: FONT,
            size: TEXT_SIZE,
          }),
          new TextRun({
            text: data.detailedComment.trim(),
            italics: true,
            font: FONT,
            size: TEXT_SIZE,
          }),
        ],
      })
    );
  }

  children.push(signatureTable);

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT_NAME,
            size: TEXT_SIZE,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 width in twips (210mm)
              height: 16838, // A4 height in twips (297mm)
            },
            margin: {
              top: 1134, // 20mm
              right: 1134, // 20mm
              bottom: 1134, // 20mm
              left: 1418, // 25mm
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function downloadReviewSlipDocx(
  member: DoanVien,
  data: ReviewSlipData
): Promise<void> {
  const blob = await generateReviewSlipDocx(member, data);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = sanitizeFileName(member.fullName) || member.id;
  const safeYear = sanitizeFileName(data.schoolYear) || 'nam_hoc';
  link.href = url;
  link.download = `Phieu_nhan_xet_${safeName}_${safeYear}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildReviewSlipHtml(
  member: DoanVien,
  data: ReviewSlipData,
  forPdf = false
): string {
  const residenceDisplay = escapeHtml(
    dotsOrValue(data.residenceBranch, '.............................')
  );
  const branchShort = data.memberBranchName.replace(/^Chi đoàn\s+/i, '').trim();
  const memberBranchDisplay = escapeHtml(
    dotsOrValue(branchShort, '.......................')
  );
  const headerBranch = escapeHtml(
    dotsOrValue(data.memberBranchName || data.residenceBranch, '........................').toUpperCase()
  );
  const schoolDisplay = escapeHtml(
    dotsOrValue(data.schoolName, '...........................')
  );
  const issuerDisplay = escapeHtml(
    data.regulationIssuer.trim() || 'Tỉnh đoàn - Sở Giáo dục và Đào tạo'
  );
  const schoolYearDisplay = escapeHtml(
    data.schoolYear.trim() || '.......... - ..........'
  );
  const communeHeader = escapeHtml(
    (data.communeUnion.trim() || 'BCH ĐOÀN (XÃ, PHƯỜNG, THỊ TRẤN...)').toUpperCase()
  );
  const dateLine = escapeHtml(formatDateLine(data));
  const confirmTitle = escapeHtml(
    data.communeConfirmTitle.trim() || 'Xác nhận của Đoàn xã, phường, thị trấn'
  );
  const communeSecretaryName = escapeHtml(data.communeSecretary.trim());
  const secretaryName = escapeHtml(data.branchSecretary.trim());
  const commentText = escapeHtml(data.detailedComment.trim());
  const memberName = escapeHtml(member.fullName);

  const box = (checked: boolean) => (checked ? '&#9745;' : '&#9744;');
  const pageCss = forPdf
    ? `position: relative; width: 794px; padding: 40px; box-sizing: border-box; background: #ffffff;`
    : `position: relative; width: 100%;`;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Phiếu nhận xét - ${memberName}</title>
  <style>
    @page { size: A4; margin: 20mm 20mm 20mm 25mm; }
    html, body {
      font-family: "Times New Roman", Times, serif;
      font-size: 13pt;
      line-height: 1.45;
      color: #000000;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }
    .slip-page {
      ${pageCss}
      background: #ffffff;
    }
    .header-table, .sig-table, .opt-table {
      width: 100%;
      border-collapse: collapse;
    }
    .header-table td, .sig-table td, .opt-table td {
      vertical-align: top;
      border: none;
      padding: 0;
    }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .italic { font-style: italic; }
    .underline { text-decoration: underline; }
    .dots { font-size: 13pt; letter-spacing: 0.2px; }
    .title { margin: 18pt 0 4pt; font-size: 13pt; font-weight: bold; text-align: center; }
    .subtitle { margin: 0 0 2pt; font-size: 13pt; font-weight: bold; text-align: center; }
    .divider { margin: 0 0 14pt; font-size: 13pt; text-align: center; font-weight: bold; }
    .body-p { text-align: justify; text-indent: 28pt; font-size: 13pt; margin: 0 0 10pt; }
    .item-p { text-align: justify; text-indent: 28pt; font-size: 13pt; margin: 8pt 0 4pt; }
    .opt-table td { padding: 2pt 0 4pt 14pt; font-size: 13pt; }
    .box { font-size: 13pt; margin-left: 3pt; vertical-align: -1px; }
    .comment-p { margin: 6pt 0 6pt 14pt; font-size: 13pt; text-align: justify; font-style: italic; }
    .sig-table { margin-top: 32px; font-size: 13pt; table-layout: fixed; }
    .sig-space { height: 96px; }
    .slip-canvas { width: 100%; }
    .slip-overlay {
      position: absolute;
      transform: translate(-50%, -50%);
      pointer-events: none;
      height: auto;
    }
    .slip-overlay-stamp { opacity: 0.94; ${forPdf ? '' : 'mix-blend-mode: multiply;'} }
  </style>
</head>
<body>
  <div class="slip-page">
  <div class="slip-canvas">
  <table class="header-table">
    <tr>
      <td style="width: 52%;" class="center">
        <div class="bold" style="font-size: 13pt;">Mẫu 3</div>
        <div style="font-size: 13pt; margin-top: 2pt;">${communeHeader}</div>
        <div class="dots" style="margin: 2pt 0 6pt;">...............................</div>
        <div class="bold" style="font-size: 13pt;">CHI ĐOÀN ${headerBranch}</div>
        <div class="bold" style="font-size: 13pt;">***</div>
      </td>
      <td style="width: 48%;" class="center">
        <div class="bold underline" style="font-size: 13pt; margin-top: 14pt;">ĐOÀN TNCS HỒ CHÍ MINH</div>
        <div class="italic" style="font-size: 13pt; margin-top: 12pt;">${dateLine}</div>
      </td>
    </tr>
  </table>

  <div class="title">PHIẾU NHẬN XÉT</div>
  <div class="subtitle">Kết quả thực hiện Quy định 77 về tham gia sinh hoạt tại địa bàn dân cư</div>
  <div class="divider">---------</div>

  <p class="body-p">
    Chi đoàn ${residenceDisplay} đánh giá, nhận xét kết quả thực hiện Quy định 77 giữa ${issuerDisplay} về tình hình sinh hoạt Đoàn nơi cư trú của đoàn viên:
    <strong>${memberName}</strong> Chi đoàn ${memberBranchDisplay} Đoàn trường ${schoolDisplay} trong thời gian <strong>năm học ${schoolYearDisplay}</strong> như sau:
  </p>

  <p class="item-p"><strong>1.</strong> Có ý thức rèn luyện đạo đức, lối sống và tuân thủ pháp luật</p>
  <table class="opt-table">
    <tr>
      <td style="width:25%">Tốt <span class="box">${box(data.ethics === 'TOT')}</span></td>
      <td style="width:25%">Khá <span class="box">${box(data.ethics === 'KHA')}</span></td>
      <td style="width:25%">Trung bình <span class="box">${box(data.ethics === 'TRUNG_BINH')}</span></td>
      <td style="width:25%">Yếu <span class="box">${box(data.ethics === 'YEU')}</span></td>
    </tr>
  </table>

  <p class="item-p"><strong>2.</strong> Tham gia đầy đủ, nghiêm túc các buổi sinh hoạt Đoàn và tích cực tham gia các hoạt động khác tại địa phương nơi cư trú.</p>
  <table class="opt-table">
    <tr>
      <td style="width:48%">Đầy đủ, tích cực <span class="box">${box(data.participation === 'DAY_DU_TICH_CUC')}</span></td>
      <td style="width:52%">Đầy đủ nhưng chưa tích cực <span class="box">${box(data.participation === 'DAY_DU_CHUA_TICH_CUC')}</span></td>
    </tr>
    <tr>
      <td>Chưa đầy đủ <span class="box">${box(data.participation === 'CHUA_DAY_DU')}</span></td>
      <td>Không tham gia <span class="box">${box(data.participation === 'KHONG_THAM_GIA')}</span></td>
    </tr>
  </table>

  <p class="item-p"><strong>3.</strong> Đề xuất Đoàn trường biểu dương hoặc nhắc nhở, xem xét xử lý theo quy định đối với đoàn viên chưa thực hiện tốt.</p>
  <table class="opt-table">
    <tr>
      <td style="width:36%">Đề nghị biểu dương <span class="box">${box(data.proposal === 'BIEU_DUONG')}</span></td>
      <td style="width:31%; text-align:center;">Không đề nghị <span class="box">${box(data.proposal === 'KHONG_DE_NGHI')}</span></td>
      <td style="width:33%">Đề nghị nhắc nhở <span class="box">${box(data.proposal === 'NHAC_NHO')}</span></td>
    </tr>
  </table>

  <p class="item-p"><strong>4.</strong> Nhận xét chung:</p>
  <table class="opt-table">
    <tr>
      <td style="width:25%">Tốt <span class="box">${box(data.overall === 'TOT')}</span></td>
      <td style="width:25%">Khá <span class="box">${box(data.overall === 'KHA')}</span></td>
      <td style="width:25%">Trung bình <span class="box">${box(data.overall === 'TRUNG_BINH')}</span></td>
      <td style="width:25%">Yếu <span class="box">${box(data.overall === 'YEU')}</span></td>
    </tr>
  </table>

  ${
    data.includeNotes && commentText
      ? `<p class="comment-p"><strong>Nhận xét cụ thể:</strong> ${commentText}</p>`
      : ''
  }

  <table class="sig-table">
    <tr>
      <td style="width:50%; padding-right: 8px;" class="center">
        <div class="bold">${confirmTitle}</div>
        <div class="italic" style="font-size: 13pt; margin-top: 4px;">(Ký tên, đóng dấu)</div>
        <div style="height: 80px;"></div>
        ${communeSecretaryName ? `<div class="bold">${communeSecretaryName}</div>` : ''}
      </td>
      <td style="width:50%; padding-left: 8px;" class="center">
        <div class="bold">TM. BCH CHI ĐOÀN</div>
        <div class="bold">BÍ THƯ</div>
        <div class="sig-space" style="height: 96px;"></div>
        ${secretaryName ? `<div class="bold">${secretaryName}</div>` : ''}
      </td>
    </tr>
  </table>
  </div>
  ${(data.overlays || [])
    .filter((o) => o && o.image)
    .map(
      (o) =>
        `<img src="${o.image}" alt="" class="slip-overlay ${
          o.type === 'stamp' ? 'slip-overlay-stamp' : ''
        }" style="left:${Number(o.xPercent) || 0}%;top:${Number(o.yPercent) || 0}%;width:${Number(o.widthPercent) || (o.type === 'stamp' ? 18 : 19)}%;" />`
    )
    .join('\n  ')}
  </div>
</body>
</html>`;
}

export async function downloadReviewSlipPdf(
  member: DoanVien,
  data: ReviewSlipData
): Promise<void> {
  const html = buildReviewSlipHtml(member, data, true);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '794px';
  iframe.style.height = '1123px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) return;

    doc.open();
    doc.write(html);
    doc.close();

    // Wait for embedded images (stamps/signatures) to finish decoding
    const imgs = Array.from(doc.images);
    await Promise.all(
      imgs.map(
        (img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.onload = () => resolve();
                img.onerror = () => resolve();
              })
      )
    );

    // Give browser layout a moment to settle
    await new Promise((resolve) => setTimeout(resolve, 120));

    const target = (doc.querySelector('.slip-page') || doc.body) as HTMLElement;
    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 794,
      width: 794,
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth(); // 210mm
    const pageHeight = pdf.internal.pageSize.getHeight(); // 297mm
    const imgRatio = canvas.height / canvas.width;

    let renderWidth = pageWidth;
    let renderHeight = pageWidth * imgRatio;
    if (renderHeight > pageHeight) {
      const shrink = pageHeight / renderHeight;
      renderHeight = pageHeight;
      renderWidth = pageWidth * shrink;
    }
    const offsetX = (pageWidth - renderWidth) / 2;

    pdf.addImage(imgData, 'PNG', offsetX, 0, renderWidth, renderHeight, undefined, 'FAST');

    const safeName = sanitizeFileName(member.fullName) || member.id;
    const safeYear = sanitizeFileName(data.schoolYear) || 'nam_hoc';
    pdf.save(`Phieu_nhan_xet_${safeName}_${safeYear}.pdf`);
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

export function printReviewSlip(member: DoanVien, data: ReviewSlipData): void {
  const html = buildReviewSlipHtml(member, data, false);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  }, 250);
}
