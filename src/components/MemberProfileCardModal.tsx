import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  ChiDoan,
  DanhGiaXepLoai,
  DoanPhi,
  DoanVien,
  SystemUser,
} from '../types';
import { formatPhoneNumber } from '../utils/phone';
import {
  getCccdValidationError,
  getMemberDisplayCode,
  sanitizeCccd,
} from '../utils/qrMemberParser';
import {
  Camera,
  Download,
  FileDown,
  Loader2,
  Trash2,
  User,
  X,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Save,
} from 'lucide-react';

interface MemberProfileCardModalProps {
  member: DoanVien;
  branch?: ChiDoan;
  users: SystemUser[];
  fees: DoanPhi[];
  evaluations: DanhGiaXepLoai[];
  selectedYear?: number;
  onClose: () => void;
  onUpdateMember?: (member: DoanVien) => void;
}

function formatDobVi(dob: string): string {
  if (!dob) return '—';
  const match = dob.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dob;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function sanitizeFilePart(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Resize and center-crop uploaded portrait photo to crisp 3:4 aspect ratio
 * so it fits cleanly inside the Thẻ đoàn viên slot and keeps localStorage light.
 */
function cropPortraitTo3x4(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 360;
      const targetH = 480;
      const targetRatio = targetW / targetH;
      const srcRatio = img.width / img.height;

      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;

      if (srcRatio > targetRatio) {
        sw = img.height * targetRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / targetRatio;
        sy = Math.max(0, (img.height - sh) * 0.25); // Bias slightly upward for faces
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = () => reject(new Error('Không thể đọc ảnh đoàn viên.'));
    img.src = dataUrl;
  });
}

function buildTrongDongSvgMarkup(): string {
  const rays: string[] = [];
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * 30 * Math.PI) / 180;
    const x1 = 220 + Math.cos(angle) * 20;
    const y1 = 220 + Math.sin(angle) * 20;
    const x2 = 220 + Math.cos(angle) * 76;
    const y2 = 220 + Math.sin(angle) * 76;
    const leftA = angle - 0.14;
    const rightA = angle + 0.14;
    const bx1 = 220 + Math.cos(leftA) * 28;
    const by1 = 220 + Math.sin(leftA) * 28;
    const bx2 = 220 + Math.cos(rightA) * 28;
    const by2 = 220 + Math.sin(rightA) * 28;
    rays.push(
      `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${bx1.toFixed(1)},${by1.toFixed(1)} ${bx2.toFixed(1)},${by2.toFixed(1)}" fill="#f0d978" />`
    );
    rays.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#e6c84f" stroke-width="1" opacity="0.55" />`
    );
  }

  const ticks: string[] = [];
  for (let i = 0; i < 48; i += 1) {
    const angle = (i * 7.5 * Math.PI) / 180;
    const rIn = 114;
    const rOut = 126;
    const x1 = 220 + Math.cos(angle) * rIn;
    const y1 = 220 + Math.sin(angle) * rIn;
    const x2 = 220 + Math.cos(angle) * rOut;
    const y2 = 220 + Math.sin(angle) * rOut;
    ticks.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#e6c84f" stroke-width="1.6" />`
    );
  }

  const outerTicks: string[] = [];
  for (let i = 0; i < 64; i += 1) {
    const angle = (i * 5.625 * Math.PI) / 180;
    const x1 = 220 + Math.cos(angle) * 160;
    const y1 = 220 + Math.sin(angle) * 160;
    const x2 = 220 + Math.cos(angle) * 172;
    const y2 = 220 + Math.sin(angle) * 172;
    outerTicks.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#ead067" stroke-width="1.5" />`
    );
  }

  const birds: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const deg = i * 36;
    birds.push(
      `<g transform="rotate(${deg} 220 220)">
        <path d="M206,76 C214,68 225,68 235,74 C228,75 224,78 222,82 C218,77 212,77 206,76 Z" fill="#ecd268" />
        <path d="M214,76 L202,81 L209,75 Z" fill="#e5c548" />
      </g>`
    );
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 440" width="100%" height="100%" style="opacity:0.42;">
    <circle cx="220" cy="220" r="208" fill="none" stroke="#ecd166" stroke-width="3" />
    <circle cx="220" cy="220" r="196" fill="none" stroke="#f3df8a" stroke-width="10" stroke-dasharray="6 4" />
    <circle cx="220" cy="220" r="176" fill="none" stroke="#e8ca52" stroke-width="2" />
    ${outerTicks.join('')}
    <circle cx="220" cy="220" r="156" fill="none" stroke="#ebd063" stroke-width="2" />
    ${birds.join('')}
    <circle cx="220" cy="220" r="132" fill="none" stroke="#ebd063" stroke-width="2" />
    ${ticks.join('')}
    <circle cx="220" cy="220" r="108" fill="none" stroke="#ecd166" stroke-width="2" />
    <circle cx="220" cy="220" r="90" fill="none" stroke="#f3e08e" stroke-width="7" stroke-dasharray="4 4" />
    <circle cx="220" cy="220" r="78" fill="#fcf5d2" stroke="#e8ca52" stroke-width="1.8" />
    ${rays.join('')}
    <circle cx="220" cy="220" r="26" fill="#fffdf0" stroke="#e6c84f" stroke-width="1.5" />
    <circle cx="220" cy="220" r="15" fill="#f4e08a" />
  </svg>`;
}

const TRONG_DONG_SVG = buildTrongDongSvgMarkup();

const RATING_TEXT: Record<string, string> = {
  EXCELLENT: 'Hoàn thành xuất sắc nhiệm vụ',
  GOOD: 'Hoàn thành tốt (Khá)',
  AVERAGE: 'Hoàn thành nhiệm vụ (Trung bình)',
  WEAK: 'Chưa hoàn thành (Yếu)',
};

export default function MemberProfileCardModal({
  member,
  branch,
  users,
  fees,
  evaluations,
  selectedYear = 2026,
  onClose,
  onUpdateMember,
}: MemberProfileCardModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isExporting, setIsExporting] = useState<'png' | 'pdf' | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [photoSuccess, setPhotoSuccess] = useState('');
  const [cccdDraft, setCccdDraft] = useState(member.cccd || '');
  const [cccdError, setCccdError] = useState('');

  useEffect(() => {
    setCccdDraft(member.cccd || '');
    setCccdError('');
  }, [member.id, member.cccd]);

  const currentYear = selectedYear;
  const memberCode = getMemberDisplayCode(member);
  const branchName = branch?.name || 'Chi đoàn xã Trung Kênh';

  const handleSaveCccd = () => {
    if (!onUpdateMember) return;
    const clean = sanitizeCccd(cccdDraft);
    const err = getCccdValidationError(clean);
    if (err) {
      setCccdError(err);
      return;
    }
    setCccdError('');
    onUpdateMember({
      ...member,
      cccd: clean || undefined,
    });
    setPhotoSuccess(
      clean
        ? `Đã cập nhật Số CCCD (${clean}) làm Mã số đoàn viên.`
        : 'Đã xóa Số CCCD, tạm dùng mã hệ thống.'
    );
    window.setTimeout(() => setPhotoSuccess(''), 3000);
  };

  // Official stamp ALWAYS comes from Admin account
  const adminStampImage = useMemo(() => {
    const admin =
      users.find((u) => u.role === 'ADMIN' && u.isActive !== false && u.stampImage) ||
      users.find((u) => u.role === 'ADMIN' && u.stampImage);
    return admin?.stampImage;
  }, [users]);

  const paidMonths = useMemo(
    () =>
      fees.filter(
        (f) => f.memberId === member.id && f.year === currentYear && f.status === 'PAID'
      ).length,
    [fees, member.id, currentYear]
  );

  const currentEval = useMemo(
    () => evaluations.find((e) => e.memberId === member.id && e.year === currentYear),
    [evaluations, member.id, currentYear]
  );

  useEffect(() => {
    let active = true;
    const payload = [
      `MA:${memberCode}`,
      `TEN:${member.fullName}`,
      `NS:${formatDobVi(member.dob)}`,
      `GT:${member.gender}`,
      `QQ:${member.hometown || ''}`,
      `CD:${branchName}`,
    ].join('|');

    QRCode.toDataURL(payload, {
      margin: 1,
      width: 240,
      color: {
        dark: '#111827',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [memberCode, member.fullName, member.dob, member.gender, member.hometown, branchName]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUpdateMember) return;
    setPhotoError('');
    setPhotoSuccess('');

    if (!file.type.startsWith('image/')) {
      setPhotoError('Vui lòng chọn đúng tệp hình ảnh (PNG, JPG, WEBP...).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Dung lượng ảnh tối đa 5MB. Vui lòng chọn ảnh nhẹ hơn.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const cropped = await cropPortraitTo3x4(String(reader.result));
        onUpdateMember({
          ...member,
          photoUrl: cropped,
        });
        setPhotoSuccess('Đã cập nhật ảnh đoàn viên lên Thẻ đoàn viên.');
        window.setTimeout(() => setPhotoSuccess(''), 3000);
      } catch {
        setPhotoError('Không thể xử lý ảnh đã chọn. Vui lòng thử ảnh khác.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    if (!onUpdateMember) return;
    onUpdateMember({
      ...member,
      photoUrl: undefined,
    });
    setPhotoSuccess('Đã xóa ảnh đoàn viên khỏi thẻ.');
    window.setTimeout(() => setPhotoSuccess(''), 2500);
  };

  /**
   * Render a clean pure-hex HTML clone of the Thẻ đoàn viên inside a hidden iframe
   * so html2canvas produces a razor-sharp export with zero Tailwind oklch issues.
   */
  const renderCardToCanvas = async (): Promise<HTMLCanvasElement> => {
    const logoUrl = `${window.location.origin}/assets/aistudio/Huy_Hi_u__o_n_6acb5527.png`;
    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: Arial, "Segoe UI", sans-serif;
    }
    .card {
      position: relative;
      width: 684px;
      height: 432px;
      box-sizing: border-box;
      border-radius: 20px;
      border: 4px solid #dfc053;
      background: #ffffff;
      overflow: hidden;
    }
    .bg-pattern {
      position: absolute;
      inset: 0;
      background: radial-gradient(circle at 50% 50%, #fffdf2 0%, #fffbe6 55%, #f8efca 100%);
    }
    .drum {
      position: absolute;
      width: 500px;
      height: 500px;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
    }
    .corner-accent {
      position: absolute;
      inset: 8px;
      border-radius: 14px;
      border: 1.5px solid #edd98a;
      pointer-events: none;
    }
    .logo {
      position: absolute;
      left: 28px;
      top: 20px;
      width: 112px;
      height: 112px;
      object-fit: contain;
      z-index: 4;
    }
    .header-text {
      position: absolute;
      left: 162px;
      right: 28px;
      top: 26px;
      text-align: center;
      color: #0284c7;
      font-size: 23px;
      font-weight: 800;
      letter-spacing: 0.6px;
      padding-bottom: 6px;
      border-bottom: 2px solid #38bdf8;
      z-index: 4;
    }
    .card-title {
      position: absolute;
      left: 162px;
      right: 28px;
      top: 78px;
      text-align: center;
      color: #dc2626;
      font-size: 40px;
      font-weight: 900;
      letter-spacing: 1px;
      z-index: 4;
    }
    .photo-box {
      position: absolute;
      left: 34px;
      top: 152px;
      width: 132px;
      height: 176px;
      border: 2px solid #e5d287;
      background: #ffffff;
      border-radius: 6px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 4;
      color: #94a3b8;
      font-size: 13px;
      font-weight: 700;
      text-align: center;
    }
    .photo-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .info-block {
      position: absolute;
      left: 196px;
      right: 34px;
      top: 148px;
      z-index: 4;
      color: #111827;
      font-size: 20px;
      line-height: 1.58;
    }
    .info-row {
      margin-bottom: 4px;
      word-break: break-word;
    }
    .info-label {
      font-weight: 600;
      color: #1f2937;
    }
    .info-value {
      font-weight: 800;
      color: #0f172a;
    }
    .qr-box {
      position: absolute;
      left: 202px;
      bottom: 24px;
      width: 106px;
      height: 106px;
      background: #ffffff;
      border: 2px solid #e5d287;
      border-radius: 8px;
      padding: 4px;
      box-sizing: border-box;
      z-index: 4;
    }
    .qr-box img {
      width: 100%;
      height: 100%;
      display: block;
    }
    .stamp-wrap {
      position: absolute;
      right: 26px;
      bottom: 18px;
      width: 134px;
      height: 134px;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 5;
    }
    .stamp-wrap img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      opacity: 0.94;
    }
    .stamp-placeholder {
      width: 112px;
      height: 112px;
      border-radius: 999px;
      border: 2px dashed #fca5a5;
      color: #dc2626;
      opacity: 0.65;
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      font-size: 11px;
      font-weight: 700;
      padding: 8px;
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="bg-pattern"></div>
    <div class="drum">${TRONG_DONG_SVG}</div>
    <div class="corner-accent"></div>

    <img class="logo" src="${logoUrl}" alt="Huy hiệu Đoàn" crossorigin="anonymous" />
    <div class="header-text">ĐOÀN TNCS HỒ CHÍ MINH</div>
    <div class="card-title">THẺ ĐOÀN VIÊN</div>

    <div class="photo-box">
      ${
        member.photoUrl
          ? `<img src="${member.photoUrl}" alt="${escapeHtml(member.fullName)}" />`
          : `<span>ẢNH<br/>3×4</span>`
      }
    </div>

    <div class="info-block">
      <div class="info-row"><span class="info-label">Họ và tên:</span> <span class="info-value">${escapeHtml(member.fullName)}</span></div>
      <div class="info-row"><span class="info-label">Sinh ngày:</span> <span class="info-value">${escapeHtml(formatDobVi(member.dob))}</span></div>
      <div class="info-row"><span class="info-label">Nguyên quán:</span> <span class="info-value">${escapeHtml(member.hometown || '—')}</span></div>
      <div class="info-row"><span class="info-label">Mã số đoàn viên:</span> <span class="info-value">${escapeHtml(memberCode)}</span></div>
    </div>

    ${qrDataUrl ? `<div class="qr-box"><img src="${qrDataUrl}" alt="QR" /></div>` : ''}

    <div class="stamp-wrap">
      ${
        adminStampImage
          ? `<img src="${adminStampImage}" alt="Dấu Đoàn xã" />`
          : `<div class="stamp-placeholder">DẤU ĐOÀN XÃ<br/>(Admin)</div>`
      }
    </div>
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '720px';
    iframe.style.height = '480px';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) throw new Error('Không thể khởi tạo vùng xuất thẻ.');
      doc.open();
      doc.write(html);
      doc.close();

      const imgs = Array.from(doc.images);
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.onload = () => resolve();
                img.onerror = () => resolve();
              })
        )
      );
      await new Promise((resolve) => setTimeout(resolve, 120));

      const cardEl = doc.querySelector('.card') as HTMLElement;
      return await html2canvas(cardEl, {
        scale: 3,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: 684,
        height: 432,
      });
    } finally {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }
  };

  const handleDownloadPng = async () => {
    setIsExporting('png');
    try {
      const canvas = await renderCardToCanvas();
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = sanitizeFilePart(member.fullName) || member.id;
      link.href = url;
      link.download = `The_doan_vien_${safeName}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExporting('pdf');
    try {
      const canvas = await renderCardToCanvas();
      const imgData = canvas.toDataURL('image/png');
      // Export centered nicely on printable A4 portrait page at standard ID card size (85.6 × 54 mm) * 1.4 or exact card landscape
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [85.6, 54],
        compress: true,
      });
      pdf.addImage(imgData, 'PNG', 0, 0, 85.6, 54, undefined, 'FAST');
      const safeName = sanitizeFilePart(member.fullName) || member.id;
      pdf.save(`The_doan_vien_${safeName}.pdf`);
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Hồ sơ và Thẻ đoàn viên"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-3xl my-6 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs flex-shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 truncate">
                Hồ sơ &amp; Thẻ đoàn viên
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {member.fullName} • {branchName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer flex-shrink-0"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto text-left">
          {photoError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{photoError}</span>
            </div>
          )}
          {photoSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{photoSuccess}</span>
            </div>
          )}

          {/* Member Card Preview (Responsive exact sample layout with Đoàn Logo) */}
          <div className="flex justify-center">
            <div
              className="relative w-full max-w-[600px] aspect-[85.6/54] rounded-2xl border-[3px] border-[#dfc053] shadow-lg overflow-hidden select-none"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, #fffdf2 0%, #fffbe6 55%, #f8efca 100%)',
              }}
            >
              {/* Pale Golden Trống Đồng Pattern */}
              <div
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[76%] aspect-square"
                dangerouslySetInnerHTML={{ __html: TRONG_DONG_SVG }}
              />
              {/* Inner fine gold border */}
              <div className="pointer-events-none absolute inset-1.5 sm:inset-2 rounded-xl border border-[#edd98a]" />

              {/* Top-left Official Huy hiệu Đoàn */}
              <img
                src="/assets/aistudio/Huy_Hi_u__o_n_6acb5527.png"
                alt="Huy hiệu Đoàn TNCS Hồ Chí Minh"
                className="absolute left-[4%] top-[4.5%] w-[16.5%] aspect-square object-contain z-10 drop-shadow-xs"
              />

              {/* Blue header */}
              <div className="absolute left-[23.5%] right-[4%] top-[6%] text-center border-b-2 border-sky-400 pb-1 z-10">
                <span className="block font-extrabold text-sky-600 tracking-wide text-[clamp(10px,2.3vw,20px)] leading-tight">
                  ĐOÀN TNCS HỒ CHÍ MINH
                </span>
              </div>

              {/* Bold Red Title */}
              <div className="absolute left-[23.5%] right-[4%] top-[18%] text-center z-10">
                <span className="block font-black text-red-600 tracking-wider text-[clamp(16px,3.8vw,34px)] leading-none">
                  THẺ ĐOÀN VIÊN
                </span>
              </div>

              {/* Left 3x4 Portrait Photo Box (Clickable to upload) */}
              <button
                type="button"
                onClick={() => onUpdateMember && fileInputRef.current?.click()}
                title={
                  onUpdateMember
                    ? 'Bấm để chèn hoặc thay đổi ảnh đoàn viên (3×4)'
                    : 'Ảnh đoàn viên'
                }
                className={`absolute left-[5%] top-[35%] w-[19.3%] aspect-[3/4] rounded-md border-2 border-[#e5d287] bg-white overflow-hidden z-10 shadow-xs flex flex-col items-center justify-center group ${
                  onUpdateMember ? 'cursor-pointer hover:border-sky-500' : 'cursor-default'
                }`}
              >
                {member.photoUrl ? (
                  <>
                    <img
                      src={member.photoUrl}
                      alt={member.fullName}
                      className="w-full h-full object-cover"
                    />
                    {onUpdateMember && (
                      <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[9px] font-bold gap-0.5">
                        <Camera className="w-4 h-4" />
                        <span>Đổi ảnh</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-slate-400 flex flex-col items-center justify-center gap-1 p-1 text-center">
                    <User className="w-6 h-6 sm:w-8 sm:h-8 text-slate-300" />
                    <span className="text-[8px] sm:text-[10px] font-bold leading-tight">
                      Chèn ảnh
                      <br />
                      3×4
                    </span>
                  </div>
                )}
              </button>

              {/* Center-right Member Info Fields */}
              <div className="absolute left-[28.5%] right-[5%] top-[34%] z-10 text-slate-900 space-y-0.5 sm:space-y-1 text-[clamp(9.5px,1.9vw,17px)] leading-snug">
                <p className="truncate">
                  <span className="font-semibold text-slate-800">Họ và tên:</span>{' '}
                  <strong className="font-extrabold text-slate-950">{member.fullName}</strong>
                </p>
                <p className="truncate">
                  <span className="font-semibold text-slate-800">Sinh ngày:</span>{' '}
                  <strong className="font-extrabold text-slate-950">
                    {formatDobVi(member.dob)}
                  </strong>
                </p>
                <p className="line-clamp-1">
                  <span className="font-semibold text-slate-800">Nguyên quán:</span>{' '}
                  <strong className="font-extrabold text-slate-950">
                    {member.hometown || '—'}
                  </strong>
                </p>
                <p className="truncate">
                  <span className="font-semibold text-slate-800">Mã số đoàn viên:</span>{' '}
                  <strong className="font-extrabold text-slate-950 font-mono">
                    {memberCode}
                  </strong>
                </p>
              </div>

              {/* Bottom-center QR Code */}
              <div className="absolute left-[29.5%] bottom-[5.5%] w-[15.5%] aspect-square bg-white border-2 border-[#e5d287] rounded-md p-1 z-10 shadow-xs flex items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Mã QR đoàn viên"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-[8px] text-slate-400 font-bold">QR</span>
                )}
              </div>

              {/* Bottom-right Official Admin Stamp */}
              <div className="absolute right-[3.8%] bottom-[4%] w-[19.5%] aspect-square z-10 flex items-center justify-center pointer-events-none">
                {adminStampImage ? (
                  <img
                    src={adminStampImage}
                    alt="Con dấu Đoàn xã"
                    className="max-w-full max-h-full object-contain mix-blend-multiply opacity-95"
                  />
                ) : (
                  <div className="w-[84%] aspect-square rounded-full border-2 border-dashed border-rose-300 flex items-center justify-center text-center p-1">
                    <span className="text-[7px] sm:text-[9px] font-bold text-rose-500/80 uppercase leading-tight">
                      Dấu Đoàn xã
                      <br />
                      (Admin)
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Photo Upload + Export Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            {onUpdateMember && (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {member.photoUrl ? 'Đổi ảnh đoàn viên' : 'Chèn ảnh đoàn viên'}
                </button>
                {member.photoUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa ảnh
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={isExporting !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              {isExporting === 'png' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Tải thẻ ảnh (.png)
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              {isExporting === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              Tải thẻ PDF
            </button>
          </div>

          {/* Full Profile Metadata Grid */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
              Thông tin chi tiết hồ sơ đoàn viên
            </h4>

            {/* Inline Số CCCD / Mã đoàn viên update */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-grow">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Số CCCD / Mã số đoàn viên
                </label>
                {onUpdateMember ? (
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="Nhập đủ 12 số CCCD (VD: 027208001234)"
                    value={cccdDraft}
                    onChange={(e) => {
                      const next = sanitizeCccd(e.target.value);
                      setCccdDraft(next);
                      if (cccdError && (next.length === 12 || next.length === 0)) setCccdError('');
                    }}
                    onBlur={() => {
                      setCccdError(getCccdValidationError(cccdDraft));
                    }}
                    className={`w-full bg-slate-50 border focus:bg-white rounded-lg px-3 py-1.5 text-xs font-mono outline-none ${
                      cccdError
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-sky-500'
                    }`}
                  />
                ) : (
                  <p className="text-sm font-bold font-mono text-slate-900">
                    {member.cccd || 'Chưa cập nhật'}
                  </p>
                )}
                {cccdError ? (
                  <p className="text-[10px] font-semibold text-rose-600 mt-1">{cccdError}</p>
                ) : (
                  onUpdateMember &&
                  cccdDraft.length > 0 && (
                    <p
                      className={`text-[10px] font-mono font-bold mt-1 ${
                        cccdDraft.length === 12 ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {cccdDraft.length}/12 số (bắt buộc đủ 12 chữ số)
                    </p>
                  )
                )}
              </div>
              {onUpdateMember && (
                <button
                  type="button"
                  onClick={handleSaveCccd}
                  disabled={sanitizeCccd(cccdDraft) === sanitizeCccd(member.cccd || '')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold transition-colors cursor-pointer flex-shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  Lưu CCCD
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
              <div>
                <span className="text-slate-500">Mã số đoàn viên:</span>{' '}
                <strong className="text-slate-900 font-mono">{memberCode}</strong>
              </div>
              <div>
                <span className="text-slate-500">Chi đoàn sinh hoạt:</span>{' '}
                <strong className="text-slate-900">{branchName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Chức vụ:</span>{' '}
                <strong className="text-slate-900">{member.position}</strong>
              </div>
              <div>
                <span className="text-slate-500">Giới tính:</span>{' '}
                <strong className="text-slate-900">{member.gender}</strong>
              </div>
              <div>
                <span className="text-slate-500">Ngày vào Đoàn:</span>{' '}
                <strong className="text-slate-900">{formatDobVi(member.joinDate)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Số điện thoại:</span>{' '}
                <strong className="text-slate-900 font-mono">
                  {member.phone ? formatPhoneNumber(member.phone) : '—'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Email:</span>{' '}
                <strong className="text-slate-900">{member.email || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Đảng viên:</span>{' '}
                <strong className="text-slate-900">
                  {member.isPartyMember ? 'Là Đảng viên' : 'Chưa kết nạp Đảng'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Đoàn phí {currentYear}:</span>{' '}
                <strong className="text-slate-900">
                  Đã đóng {paidMonths} / 12 tháng
                </strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500">Xếp loại năm {currentYear}:</span>{' '}
                <strong className="text-slate-900">
                  {currentEval?.rating ? RATING_TEXT[currentEval.rating] : 'Chưa xếp loại'}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
