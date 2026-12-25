import React, { useMemo, useRef, useState } from 'react';
import {
  ChiDoan,
  DanhGiaXepLoai,
  DoanVien,
  PlacedOverlayItem,
  RatingType,
  ReviewSlipData,
  SystemUser,
} from '../types';
import {
  GRADE_OPTIONS,
  PARTICIPATION_OPTIONS,
  PROPOSAL_OPTIONS,
  computeReviewSlipContentHash,
  createInitialSlipData,
  downloadReviewSlipPdf,
  evaluateSlipSignatureStatus,
  formatSlipDateTime,
  gradeToRating,
  saveSlipDefaults,
} from '../utils/reviewSlipDocx';
import {
  FileDown,
  Save,
  X,
  Check,
  CheckCheck,
  CheckSquare,
  Square,
  Loader2,
  Eye,
  PencilLine,
  Stamp,
  PenTool,
  Trash2,
  Minus,
  Plus,
  Move,
  ShieldCheck,
  ShieldAlert,
  Info,
  Clock,
  Crosshair,
} from 'lucide-react';

interface ReviewSlipModalProps {
  member: DoanVien;
  branch: ChiDoan | undefined;
  evaluation: DanhGiaXepLoai | undefined;
  selectedYear: number;
  users: SystemUser[];
  allBranches?: ChiDoan[];
  currentUser: SystemUser;
  initialView?: 'edit' | 'preview';
  onClose: () => void;
  onSave: (
    memberId: string,
    year: number,
    rating: RatingType,
    notes: string,
    reviewSlip: ReviewSlipData
  ) => void;
}

interface PaletteAsset {
  key: string;
  type: 'stamp' | 'signature';
  image: string;
  label: string;
  signerName: string;
  signerRole: string;
  slotSide: 'left' | 'right';
  defaultX: number;
  defaultY: number;
  defaultWidth: number;
}

export default function ReviewSlipModal({
  member,
  branch,
  evaluation,
  selectedYear,
  users,
  allBranches,
  currentUser,
  initialView = 'preview',
  onClose,
  onSave,
}: ReviewSlipModalProps) {
  const [formData, setFormData] = useState<ReviewSlipData>(() =>
    createInitialSlipData(member, branch, evaluation, selectedYear, users, allBranches)
  );
  const [activeView, setActiveView] = useState<'edit' | 'preview' | 'properties'>(
    initialView
  );
  const [isDownloading, setIsDownloading] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [isDropTarget, setIsDropTarget] = useState(false);

  const paperRef = useRef<HTMLDivElement>(null);
  const leftSigSlotRef = useRef<HTMLDivElement>(null);
  const rightSigSlotRef = useRef<HTMLDivElement>(null);
  const draggingOverlayRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const resizingOverlayRef = useRef<{
    id: string;
    centerX: number;
    centerY: number;
    startDist: number;
    startWidthPercent: number;
  } | null>(null);

  const updateField = <K extends keyof ReviewSlipData>(
    key: K,
    value: ReviewSlipData[K]
  ) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (savedNotice) setSavedNotice(false);
  };

  // Official stamp ALWAYS comes from Admin account
  const adminStampAsset = useMemo<PaletteAsset | null>(() => {
    const adminWithStamp =
      users.find((u) => u.role === 'ADMIN' && u.isActive !== false && u.stampImage) ||
      users.find((u) => u.role === 'ADMIN' && u.stampImage);
    if (!adminWithStamp?.stampImage) return null;
    return {
      key: `stamp-${adminWithStamp.id}`,
      type: 'stamp',
      image: adminWithStamp.stampImage,
      label: adminWithStamp.stampLabel || 'Con dấu Đoàn xã (Admin)',
      signerName: adminWithStamp.stampLabel || 'BCH Đoàn xã Trung Kênh',
      signerRole: 'Con dấu Đoàn xã (Tài khoản Admin)',
      slotSide: 'left',
      defaultX: 20,
      defaultY: 84,
      defaultWidth: 18,
    };
  }, [users]);

  // Available signatures: Admin (Đoàn xã) -> left column; Village/School officers (Chi đoàn) -> right column
  const signatureAssets = useMemo<PaletteAsset[]>(() => {
    const orderedUsers = [
      currentUser,
      ...users.filter((u) => u.id !== currentUser.id && u.role === 'ADMIN'),
      ...users.filter((u) => u.id !== currentUser.id && u.role !== 'ADMIN'),
    ];
    const seenIds = new Set<string>();
    const assets: PaletteAsset[] = [];

    for (const u of orderedUsers) {
      if (seenIds.has(u.id) || !u.signatureImage) continue;
      seenIds.add(u.id);
      const isLeftSigner = u.role === 'ADMIN';
      assets.push({
        key: `sig-${u.id}`,
        type: 'signature',
        image: u.signatureImage,
        label: u.signatureName || u.fullName,
        signerName: u.signatureName || u.fullName,
        signerRole:
          u.signatureTitle ||
          (u.role === 'ADMIN'
            ? 'Bí thư Đoàn xã (Admin)'
            : u.role === 'VILLAGE_OFFICER'
              ? 'Bí thư Chi đoàn thôn'
              : 'Bí thư Đoàn trường'),
        slotSide: isLeftSigner ? 'left' : 'right',
        defaultX: isLeftSigner ? 29 : 73,
        defaultY: 85,
        defaultWidth: 19,
      });
    }
    return assets;
  }, [users, currentUser]);

  const placedOverlays = formData.overlays || [];
  const signatureStatus = useMemo(
    () => evaluateSlipSignatureStatus(member, formData),
    [member, formData]
  );

  const flashNotice = (msg: string) => {
    setActionNotice(msg);
    setSavedNotice(false);
  };

  const clamp = (val: number, min: number, max: number) =>
    Math.min(max, Math.max(min, val));

  /**
   * Measure the exact blank signing box inside the A4 preview so clicked stamps
   * and signatures always snap accurately right between title and signer name.
   */
  const computeExactSlotPosition = (
    asset: Pick<PaletteAsset, 'type' | 'slotSide' | 'defaultX' | 'defaultY' | 'defaultWidth'>
  ) => {
    const paperRect = paperRef.current?.getBoundingClientRect();
    const slotEl =
      asset.slotSide === 'left' ? leftSigSlotRef.current : rightSigSlotRef.current;
    const slotRect = slotEl?.getBoundingClientRect();

    if (paperRect && slotRect && paperRect.width > 0 && paperRect.height > 0) {
      const slotCenterX =
        ((slotRect.left + slotRect.width / 2 - paperRect.left) / paperRect.width) * 100;
      const slotCenterY =
        ((slotRect.top + slotRect.height / 2 - paperRect.top) / paperRect.height) * 100;

      if (asset.type === 'stamp') {
        // Place official red seal slightly left of center overlapping ~1/3 of the left signature
        return {
          xPercent: clamp(slotCenterX - 9, 10, 88),
          yPercent: clamp(slotCenterY - 1, 6, 94),
          widthPercent: asset.defaultWidth,
        };
      }

      return {
        xPercent: clamp(slotCenterX, 10, 90),
        yPercent: clamp(slotCenterY, 6, 94),
        widthPercent: asset.defaultWidth,
      };
    }

    return {
      xPercent: asset.defaultX,
      yPercent: asset.defaultY,
      widthPercent: asset.defaultWidth,
    };
  };

  const placeAsset = (asset: PaletteAsset, xPercent?: number, yPercent?: number) => {
    const isAutoSnap = xPercent === undefined || yPercent === undefined;
    const target = isAutoSnap
      ? computeExactSlotPosition(asset)
      : {
          xPercent: clamp(xPercent, 8, 92),
          yPercent: clamp(yPercent, 6, 95),
          widthPercent: asset.defaultWidth,
        };

    // If user clicks an already-placed stamp/signature, snap it cleanly to its exact slot instead of duplicating
    if (isAutoSnap) {
      const existing = (formData.overlays || []).find(
        (o) => o.sourceKey === asset.key
      );
      if (existing) {
        updateOverlay(existing.id, {
          xPercent: target.xPercent,
          yPercent: target.yPercent,
          widthPercent: target.widthPercent,
        });
        setSelectedOverlayId(existing.id);
        flashNotice(
          `Đã căn lại ${asset.type === 'stamp' ? 'con dấu' : 'chữ ký'} vào đúng vị trí ký.`
        );
        return;
      }
    }

    const newItem: PlacedOverlayItem = {
      id: `${asset.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: asset.type,
      image: asset.image,
      label: asset.label,
      sourceKey: asset.key,
      signerName: asset.signerName,
      signerRole: asset.signerRole,
      xPercent: target.xPercent,
      yPercent: target.yPercent,
      widthPercent: target.widthPercent,
      confirmed: false,
    };
    updateField('overlays', [...(formData.overlays || []), newItem]);
    setSelectedOverlayId(newItem.id);
    flashNotice(
      `Đã đặt ${asset.type === 'stamp' ? 'con dấu' : 'chữ ký'} đúng vị trí ký. Kéo góc để đổi cỡ và bấm ✓ để xác nhận.`
    );
  };

  const snapOverlayToSlot = (overlay: PlacedOverlayItem) => {
    const allAssets = [
      ...(adminStampAsset ? [adminStampAsset] : []),
      ...signatureAssets,
    ];
    const matched = allAssets.find((a) => a.key === overlay.sourceKey);
    const target = matched
      ? computeExactSlotPosition(matched)
      : computeExactSlotPosition({
          type: overlay.type,
          slotSide: overlay.type === 'stamp' ? 'left' : 'right',
          defaultX: overlay.type === 'stamp' ? 20 : 73,
          defaultY: 85,
          defaultWidth: overlay.widthPercent,
        });
    updateOverlay(overlay.id, {
      xPercent: target.xPercent,
      yPercent: target.yPercent,
    });
    flashNotice('Đã căn chỉnh về đúng vị trí ký.');
  };

  const updateOverlay = (
    id: string,
    patch: Partial<
      Pick<
        PlacedOverlayItem,
        'xPercent' | 'yPercent' | 'widthPercent' | 'confirmed' | 'confirmedAt' | 'confirmedBy'
      >
    >
  ) => {
    setFormData((prev) => ({
      ...prev,
      overlays: (prev.overlays || []).map((o) =>
        o.id === id ? { ...o, ...patch } : o
      ),
    }));
    if (savedNotice) setSavedNotice(false);
  };

  const confirmOverlay = (id: string) => {
    const nowIso = new Date().toISOString();
    const confirmerName = (currentUser.signatureName || currentUser.fullName).trim();
    const contentHash = computeReviewSlipContentHash(member, formData);
    setFormData((prev) => ({
      ...prev,
      signedAt: nowIso,
      signedBy: confirmerName,
      signatureContentHash: contentHash,
      overlays: (prev.overlays || []).map((o) =>
        o.id === id
          ? {
              ...o,
              confirmed: true,
              confirmedAt: nowIso,
              confirmedBy: confirmerName,
            }
          : o
      ),
    }));
    setSelectedOverlayId(null);
    flashNotice(`Đã xác nhận ✓ lúc ${formatSlipDateTime(nowIso)}.`);
  };

  const confirmAllOverlays = () => {
    if ((formData.overlays || []).length === 0) return;
    const nowIso = new Date().toISOString();
    const confirmerName = (currentUser.signatureName || currentUser.fullName).trim();
    const contentHash = computeReviewSlipContentHash(member, formData);
    setFormData((prev) => ({
      ...prev,
      signedAt: nowIso,
      signedBy: confirmerName,
      signatureContentHash: contentHash,
      overlays: (prev.overlays || []).map((o) => ({
        ...o,
        confirmed: true,
        confirmedAt: nowIso,
        confirmedBy: confirmerName,
      })),
    }));
    setSelectedOverlayId(null);
    flashNotice(`Đã xác nhận ✓ tất cả chữ ký & con dấu lúc ${formatSlipDateTime(nowIso)}.`);
  };

  const removeOverlay = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      overlays: (prev.overlays || []).filter((o) => o.id !== id),
    }));
    setSelectedOverlayId((prev) => (prev === id ? null : prev));
    if (savedNotice) setSavedNotice(false);
  };

  const clearAllOverlays = () => {
    setFormData((prev) => ({
      ...prev,
      overlays: [],
      signedAt: undefined,
      signedBy: undefined,
      signatureContentHash: undefined,
    }));
    setSelectedOverlayId(null);
    setActionNotice('');
    if (savedNotice) setSavedNotice(false);
  };

  const handlePaperDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDropTarget) setIsDropTarget(true);
  };

  const handlePaperDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDropTarget(false);
    const assetKey = e.dataTransfer.getData('text/plain');
    if (!assetKey || !paperRef.current) return;

    const allAssets = [
      ...(adminStampAsset ? [adminStampAsset] : []),
      ...signatureAssets,
    ];
    const matched = allAssets.find((a) => a.key === assetKey);
    if (!matched) return;

    const rect = paperRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const xPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((e.clientY - rect.top) / rect.height) * 100;
    placeAsset(matched, xPercent, yPercent);
  };

  const handleOverlayPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    overlay: PlacedOverlayItem
  ) => {
    e.stopPropagation();
    setSelectedOverlayId(overlay.id);
    if (!paperRef.current) return;

    const rect = paperRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const pointerXPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const pointerYPercent = ((e.clientY - rect.top) / rect.height) * 100;

    draggingOverlayRef.current = {
      id: overlay.id,
      offsetX: pointerXPercent - overlay.xPercent,
      offsetY: pointerYPercent - overlay.yPercent,
    };

    const handleMove = (moveEvent: PointerEvent) => {
      if (!draggingOverlayRef.current || !paperRef.current) return;
      const moveRect = paperRef.current.getBoundingClientRect();
      if (moveRect.width === 0 || moveRect.height === 0) return;
      const nextX =
        ((moveEvent.clientX - moveRect.left) / moveRect.width) * 100 -
        draggingOverlayRef.current.offsetX;
      const nextY =
        ((moveEvent.clientY - moveRect.top) / moveRect.height) * 100 -
        draggingOverlayRef.current.offsetY;
      updateOverlay(draggingOverlayRef.current.id, {
        xPercent: clamp(nextX, 6, 94),
        yPercent: clamp(nextY, 4, 96),
      });
    };

    const handleUp = () => {
      draggingOverlayRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    overlay: PlacedOverlayItem
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedOverlayId(overlay.id);
    if (!paperRef.current) return;

    const rect = paperRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const centerX = rect.left + (overlay.xPercent / 100) * rect.width;
    const centerY = rect.top + (overlay.yPercent / 100) * rect.height;
    const startDist = Math.max(
      12,
      Math.hypot(e.clientX - centerX, e.clientY - centerY)
    );

    resizingOverlayRef.current = {
      id: overlay.id,
      centerX,
      centerY,
      startDist,
      startWidthPercent: overlay.widthPercent,
    };

    const handleMove = (moveEvent: PointerEvent) => {
      const state = resizingOverlayRef.current;
      if (!state) return;
      const currentDist = Math.max(
        8,
        Math.hypot(moveEvent.clientX - state.centerX, moveEvent.clientY - state.centerY)
      );
      const nextWidth = clamp(
        state.startWidthPercent * (currentDist / state.startDist),
        8,
        52
      );
      updateOverlay(state.id, { widthPercent: nextWidth });
    };

    const handleUp = () => {
      resizingOverlayRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const persistCurrentData = () => {
    const nowIso = new Date().toISOString();
    const enrichedData: ReviewSlipData = {
      ...formData,
      lastModifiedAt: nowIso,
      lastModifiedBy: currentUser.fullName,
    };
    setFormData(enrichedData);
    saveSlipDefaults(enrichedData);
    const syncedRating = evaluation?.rating || gradeToRating(enrichedData.overall);
    const finalRating = gradeToRating(enrichedData.overall) || syncedRating;
    onSave(
      member.id,
      selectedYear,
      finalRating,
      enrichedData.detailedComment,
      enrichedData
    );
    setActionNotice('');
    setSavedNotice(true);
    return enrichedData;
  };

  const handleDownloadPdf = async () => {
    setIsDownloading(true);
    setActionNotice('');
    try {
      const latestData = persistCurrentData();
      await downloadReviewSlipPdf(member, latestData);
      setActionNotice('Đã tải phiếu nhận xét PDF thành công.');
    } catch {
      setActionNotice('Không thể tải file PDF lúc này. Vui lòng thử lại hoặc kiểm tra trình duyệt.');
    } finally {
      setIsDownloading(false);
    }
  };

  const branchShort = formData.memberBranchName
    .replace(/^Chi đoàn\s+/i, '')
    .trim();
  const displayOrDots = (val: string, dots: string) =>
    val.trim() ? val.trim() : dots;
  const headerBranch = displayOrDots(
    formData.memberBranchName || formData.residenceBranch,
    '........................'
  ).toUpperCase();
  const dateDisplay = `${formData.location.trim() || '...................'}, ngày ${formData.day.trim() || '....'} tháng ${formData.month.trim() || '....'} năm ${formData.year.trim() || '20....'}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Phiếu nhận xét đoàn viên Mẫu 3"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[97vw] 2xl:max-w-[1540px] max-h-[94vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              Phiếu Nhận Xét Đoàn Viên (Mẫu 3 - Quy định 77)
            </h3>
            <p className="text-xs text-slate-500">
              Đoàn viên: <span className="font-bold text-slate-700">{member.fullName}</span>
              {branch ? ` • ${branch.name}` : ''} • Năm học {formData.schoolYear}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors cursor-pointer flex-shrink-0"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile View Switcher */}
        <div className="lg:hidden flex border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setActiveView('preview')}
            className={`flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              activeView === 'preview'
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40'
                : 'border-transparent text-slate-500'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Xem trước
          </button>
          <button
            type="button"
            onClick={() => setActiveView('edit')}
            className={`flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              activeView === 'edit'
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40'
                : 'border-transparent text-slate-500'
            }`}
          >
            <PencilLine className="w-3.5 h-3.5" />
            Chỉnh sửa
          </button>
          <button
            type="button"
            onClick={() => setActiveView('properties')}
            className={`flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              activeView === 'properties'
                ? 'border-indigo-600 text-indigo-700 bg-indigo-50/40'
                : 'border-transparent text-slate-500'
            }`}
          >
            {signatureStatus.isValid ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Info className="w-3.5 h-3.5" />
            )}
            Xác thực
          </button>
        </div>

        {/* Body: Left Editor / Center Live A4 Preview / Right Properties Panel */}
        <div className="flex-grow overflow-hidden flex flex-col lg:flex-row">
          {/* Left Form Panel */}
          <div
            className={`w-full lg:w-[320px] xl:w-[360px] flex-shrink-0 overflow-y-auto p-4 space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white ${
              activeView === 'edit' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                Thông tin tiêu đề & đơn vị
              </h4>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  BCH Đoàn xã / phường / thị trấn
                </label>
                <input
                  type="text"
                  value={formData.communeUnion}
                  onChange={(e) => updateField('communeUnion', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  placeholder="BCH ĐOÀN XÃ TRUNG KÊNH"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Chi đoàn nơi cư trú
                  </label>
                  <input
                    type="text"
                    value={formData.residenceBranch}
                    onChange={(e) => updateField('residenceBranch', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="VD: thôn An Thịnh"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Chi đoàn sinh hoạt
                  </label>
                  <input
                    type="text"
                    value={formData.memberBranchName}
                    onChange={(e) => updateField('memberBranchName', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="VD: 12A1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Đoàn trường
                  </label>
                  <input
                    type="text"
                    value={formData.schoolName}
                    onChange={(e) => updateField('schoolName', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="VD: THPT Lương Tài"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Năm học
                  </label>
                  <input
                    type="text"
                    value={formData.schoolYear}
                    onChange={(e) => updateField('schoolYear', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="2025 - 2026"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Cơ quan ban hành Quy định 77
                </label>
                <input
                  type="text"
                  value={formData.regulationIssuer}
                  onChange={(e) => updateField('regulationIssuer', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  placeholder="Tỉnh đoàn - Sở Giáo dục và Đào tạo"
                />
              </div>

              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Địa danh
                  </label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => updateField('location', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="Trung Kênh"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Ngày
                  </label>
                  <input
                    type="text"
                    value={formData.day}
                    onChange={(e) => updateField('day', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-center text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="..."
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tháng
                  </label>
                  <input
                    type="text"
                    value={formData.month}
                    onChange={(e) => updateField('month', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-center text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="4"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Năm
                  </label>
                  <input
                    type="text"
                    value={formData.year}
                    onChange={(e) => updateField('year', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-center text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="2026"
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Evaluation Checkboxes */}
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
                Nội dung đánh giá (tích chọn)
              </h4>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">
                  1. Rèn luyện đạo đức, lối sống, tuân thủ pháp luật
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {GRADE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('ethics', opt.value)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium text-left transition-all ${
                        formData.ethics === opt.value
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 font-bold'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {formData.ethics === opt.value ? (
                        <CheckSquare className="w-3.5 h-3.5 flex-shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">
                  2. Tham gia sinh hoạt Đoàn & hoạt động địa phương
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {PARTICIPATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('participation', opt.value)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium text-left transition-all ${
                        formData.participation === opt.value
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 font-bold'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {formData.participation === opt.value ? (
                        <CheckSquare className="w-3.5 h-3.5 flex-shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">
                  3. Đề xuất Đoàn trường
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {PROPOSAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('proposal', opt.value)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-medium text-left transition-all ${
                        formData.proposal === opt.value
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 font-bold'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {formData.proposal === opt.value ? (
                        <CheckSquare className="w-3.5 h-3.5 flex-shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">
                  4. Nhận xét chung
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {GRADE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateField('overall', opt.value)}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium text-left transition-all ${
                        formData.overall === opt.value
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 font-bold'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {formData.overall === opt.value ? (
                        <CheckSquare className="w-3.5 h-3.5 flex-shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formData.includeNotes}
                    onChange={(e) => updateField('includeNotes', e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-semibold text-slate-700">
                    Hiển thị nội dung nhận xét cụ thể trên phiếu
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={formData.detailedComment}
                  onChange={(e) => updateField('detailedComment', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  placeholder="Nhập nhận xét chi tiết cho đoàn viên..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Họ và tên Bí thư xã đoàn
                  </label>
                  <input
                    type="text"
                    value={formData.communeSecretary}
                    onChange={(e) => updateField('communeSecretary', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="Phạm Thị Hà"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Bí thư Chi đoàn ký tên (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={formData.branchSecretary}
                    onChange={(e) => updateField('branchSecretary', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                    placeholder="Để trống nếu ký tay"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Center Live A4 Preview Panel */}
          <div
            className={`flex-1 min-w-0 overflow-y-auto bg-slate-200/70 p-3 sm:p-4 flex-col items-center gap-3 ${
              activeView === 'preview' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {/* Draggable Stamp & Signature Tray */}
            <div className="w-full max-w-[794px] bg-white rounded-2xl border border-slate-200 shadow-xs p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  <Move className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Kéo thả dấu &amp; chữ ký vào phiếu</span>
                </div>
                <div className="flex items-center gap-3">
                  {signatureStatus.unconfirmedCount > 0 && (
                    <button
                      type="button"
                      onClick={confirmAllOverlays}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Xác nhận tất cả ({signatureStatus.unconfirmedCount})
                    </button>
                  )}
                  {placedOverlays.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllOverlays}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Xóa hết ({placedOverlays.length})
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Official Admin Stamp */}
                {adminStampAsset ? (
                  (() => {
                    const matched = placedOverlays.filter(
                      (o) => o.sourceKey === adminStampAsset.key
                    );
                    const isConfirmed = matched.some((o) => o.confirmed);
                    return (
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', adminStampAsset.key);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => placeAsset(adminStampAsset)}
                        title="Kéo thả vào tờ A4 hoặc bấm để đóng dấu"
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold transition-all cursor-grab active:cursor-grabbing"
                      >
                        <img
                          src={adminStampAsset.image}
                          alt="Con dấu Đoàn xã"
                          className="w-7 h-7 object-contain pointer-events-none"
                        />
                        <span className="inline-flex items-center gap-1">
                          <Stamp className="w-3 h-3" />
                          {adminStampAsset.label}
                        </span>
                        {isConfirmed && (
                          <span
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white"
                            title="Đã xác nhận chèn con dấu"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })()
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-slate-500 text-[11px]">
                    <Stamp className="w-3.5 h-3.5 text-slate-400" />
                    Admin chưa tải con dấu (vào Tài khoản Admin → Thông tin dấu)
                  </span>
                )}

                {/* Uploaded Signatures */}
                {signatureAssets.length > 0 ? (
                  signatureAssets.map((sig) => {
                    const matched = placedOverlays.filter((o) => o.sourceKey === sig.key);
                    const isConfirmed = matched.some((o) => o.confirmed);
                    return (
                      <button
                        key={sig.key}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', sig.key);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => placeAsset(sig)}
                        title="Kéo thả vào tờ A4 hoặc bấm để chèn chữ ký"
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-bold transition-all cursor-grab active:cursor-grabbing"
                      >
                        <img
                          src={sig.image}
                          alt={sig.label}
                          className="h-6 max-w-[52px] object-contain pointer-events-none"
                        />
                        <span className="inline-flex items-center gap-1">
                          <PenTool className="w-3 h-3" />
                          {sig.label}
                        </span>
                        {isConfirmed && (
                          <span
                            className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white"
                            title="Đã xác nhận chèn chữ ký"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-slate-500 text-[11px]">
                    <PenTool className="w-3.5 h-3.5 text-slate-400" />
                    Chưa có chữ ký (vào Tài khoản → Thông tin ký)
                  </span>
                )}
              </div>

              <p className="text-[10px] text-slate-500">
                Mẹo: Nhấn vào dấu/chữ ký đã chèn để hiện <strong>4 góc kéo ra phóng to, kéo vào thu nhỏ</strong>. Bấm dấu tích xanh <strong>✓</strong> để xác nhận đã chèn chữ ký và lưu ngày giờ ký.
              </p>
            </div>

            <div
              ref={paperRef}
              onDragOver={handlePaperDragOver}
              onDragLeave={() => setIsDropTarget(false)}
              onDrop={handlePaperDrop}
              onPointerDown={() => setSelectedOverlayId(null)}
              className={`review-slip-paper relative select-none bg-white shadow-md border w-full max-w-[794px] p-6 sm:p-10 self-center transition-all ${
                isDropTarget
                  ? 'border-indigo-500 ring-4 ring-indigo-200/70'
                  : 'border-slate-300'
              }`}
            >
              {/* Header */}
              <div className="grid grid-cols-12 gap-2 text-center">
                <div className="col-span-6">
                  <div className="font-bold">Mẫu 3</div>
                  <div className="uppercase leading-snug mt-0.5">
                    {displayOrDots(
                      formData.communeUnion,
                      'BCH ĐOÀN (XÃ, PHƯỜNG, THỊ TRẤN...)'
                    )}
                  </div>
                  <div className="my-0.5 overflow-hidden whitespace-nowrap">
                    ..........................
                  </div>
                  <div className="font-bold uppercase">
                    CHI ĐOÀN {headerBranch}
                  </div>
                  <div className="font-bold">***</div>
                </div>
                <div className="col-span-6 pt-3">
                  <div className="font-bold underline underline-offset-4">
                    ĐOÀN TNCS HỒ CHÍ MINH
                  </div>
                  <div className="italic mt-3">{dateDisplay}</div>
                </div>
              </div>

              {/* Title */}
              <div className="text-center mt-6 mb-4">
                <div className="font-bold">PHIẾU NHẬN XÉT</div>
                <div className="font-bold mt-0.5">
                  Kết quả thực hiện Quy định 77 về tham gia sinh hoạt tại địa bàn dân cư
                </div>
                <div className="font-bold tracking-wider">---------</div>
              </div>

              {/* Intro Paragraph */}
              <p className="text-justify indent-8 mb-3">
                Chi đoàn{' '}
                {displayOrDots(
                  formData.residenceBranch,
                  '.............................'
                )}{' '}
                đánh giá, nhận xét kết quả thực hiện Quy định 77 giữa{' '}
                {displayOrDots(
                  formData.regulationIssuer,
                  'Tỉnh đoàn - Sở Giáo dục và Đào tạo'
                )}{' '}
                về tình hình sinh hoạt Đoàn nơi cư trú của đoàn viên:{' '}
                <strong className="font-bold">{member.fullName}</strong> Chi đoàn{' '}
                {displayOrDots(branchShort, '.......................')} Đoàn trường{' '}
                {displayOrDots(formData.schoolName, '...........................')}{' '}
                trong thời gian{' '}
                <strong className="font-bold">
                  năm học {displayOrDots(formData.schoolYear, '.......... - ..........')}
                </strong>{' '}
                như sau:
              </p>

              {/* Item 1 */}
              <p className="indent-8 mt-2 mb-1">
                <strong>1.</strong> Có ý thức rèn luyện đạo đức, lối sống và tuân thủ pháp luật
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 pl-6 mb-2">
                {GRADE_OPTIONS.map((opt) => (
                  <div key={opt.value} className="whitespace-nowrap">
                    {opt.label}{' '}
                    <span className="leading-none align-middle">
                      {formData.ethics === opt.value ? '☑' : '☐'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Item 2 */}
              <p className="text-justify indent-8 mt-2 mb-1">
                <strong>2.</strong> Tham gia đầy đủ, nghiêm túc các buổi sinh hoạt Đoàn và tích cực tham gia các hoạt động khác tại địa phương nơi cư trú.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pl-6 mb-2">
                {PARTICIPATION_OPTIONS.map((opt) => (
                  <div key={opt.value}>
                    {opt.label}{' '}
                    <span className="leading-none align-middle">
                      {formData.participation === opt.value ? '☑' : '☐'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Item 3 */}
              <p className="text-justify indent-8 mt-2 mb-1">
                <strong>3.</strong> Đề xuất Đoàn trường biểu dương hoặc nhắc nhở, xem xét xử lý theo quy định đối với đoàn viên chưa thực hiện tốt.
              </p>
              <div className="flex flex-wrap justify-between gap-2 pl-6 pr-2 mb-2">
                {PROPOSAL_OPTIONS.map((opt) => (
                  <div key={opt.value} className="whitespace-nowrap">
                    {opt.label}{' '}
                    <span className="leading-none align-middle">
                      {formData.proposal === opt.value ? '☑' : '☐'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Item 4 */}
              <p className="indent-8 mt-2 mb-1">
                <strong>4.</strong> Nhận xét chung:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 pl-6 mb-2">
                {GRADE_OPTIONS.map((opt) => (
                  <div key={opt.value} className="whitespace-nowrap">
                    {opt.label}{' '}
                    <span className="leading-none align-middle">
                      {formData.overall === opt.value ? '☑' : '☐'}
                    </span>
                  </div>
                ))}
              </div>

              {formData.includeNotes && formData.detailedComment.trim() && (
                <p className="pl-6 mt-2 mb-2 italic text-justify">
                  <strong className="not-italic">Nhận xét cụ thể:</strong>{' '}
                  {formData.detailedComment.trim()}
                </p>
              )}

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-4 mt-8 text-center">
                <div>
                  <div className="font-bold">
                    {displayOrDots(
                      formData.communeConfirmTitle,
                      'Xác nhận của Đoàn xã, phường, thị trấn'
                    )}
                  </div>
                  <div className="italic mt-1">(Ký tên, đóng dấu)</div>
                  <div ref={leftSigSlotRef} className="h-20" />
                  {formData.communeSecretary.trim() && (
                    <div className="font-bold">{formData.communeSecretary.trim()}</div>
                  )}
                </div>
                <div>
                  <div className="font-bold">TM. BCH CHI ĐOÀN</div>
                  <div className="font-bold">BÍ THƯ</div>
                  <div ref={rightSigSlotRef} className="h-24" />
                  {formData.branchSecretary.trim() && (
                    <div className="font-bold">{formData.branchSecretary.trim()}</div>
                  )}
                </div>
              </div>

              {/* Placed Draggable & Resizable Stamp & Signature Overlays */}
              {placedOverlays.map((overlay) => {
                const isSelected = selectedOverlayId === overlay.id;
                const isConfirmed = Boolean(overlay.confirmed);
                return (
                  <div
                    key={overlay.id}
                    onPointerDown={(e) => handleOverlayPointerDown(e, overlay)}
                    style={{
                      left: `${overlay.xPercent}%`,
                      top: `${overlay.yPercent}%`,
                      width: `${overlay.widthPercent}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute touch-none cursor-move z-20 rounded-sm transition-shadow ${
                      isSelected
                        ? 'ring-2 ring-indigo-600 bg-indigo-50/10'
                        : isConfirmed
                          ? 'hover:ring-1 hover:ring-emerald-400 hover:ring-dashed'
                          : 'ring-1 ring-amber-400 ring-dashed bg-amber-50/10'
                    }`}
                  >
                    {/* Confirmed checkmark badge (preview UI only - not exported to print/Word) */}
                    {isConfirmed && !isSelected && (
                      <span
                        title={`Đã xác nhận chèn lúc ${formatSlipDateTime(overlay.confirmedAt)}`}
                        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-emerald-600 text-white shadow-sm border border-white flex items-center justify-center z-30 pointer-events-none"
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}

                    {/* 4 corner drag handles for zooming in/out */}
                    {isSelected && (
                      <>
                        <button
                          type="button"
                          onPointerDown={(e) => handleResizePointerDown(e, overlay)}
                          title="Kéo ra phóng to, kéo vào thu nhỏ"
                          aria-label="Kéo góc trên trái để đổi cỡ"
                          className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-indigo-600 shadow-sm cursor-nwse-resize z-30 hover:scale-125 transition-transform"
                        />
                        <button
                          type="button"
                          onPointerDown={(e) => handleResizePointerDown(e, overlay)}
                          title="Kéo ra phóng to, kéo vào thu nhỏ"
                          aria-label="Kéo góc trên phải để đổi cỡ"
                          className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-white border-2 border-indigo-600 shadow-sm cursor-nesw-resize z-30 hover:scale-125 transition-transform"
                        />
                        <button
                          type="button"
                          onPointerDown={(e) => handleResizePointerDown(e, overlay)}
                          title="Kéo ra phóng to, kéo vào thu nhỏ"
                          aria-label="Kéo góc dưới trái để đổi cỡ"
                          className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-white border-2 border-indigo-600 shadow-sm cursor-nesw-resize z-30 hover:scale-125 transition-transform"
                        />
                        <button
                          type="button"
                          onPointerDown={(e) => handleResizePointerDown(e, overlay)}
                          title="Kéo ra phóng to, kéo vào thu nhỏ"
                          aria-label="Kéo góc dưới phải để đổi cỡ"
                          className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-white border-2 border-indigo-600 shadow-sm cursor-nwse-resize z-30 hover:scale-125 transition-transform"
                        />

                        {/* Floating action toolbar above selected stamp/signature */}
                        <div
                          onPointerDown={(e) => e.stopPropagation()}
                          className="absolute -top-10 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-900 text-white rounded-lg px-1.5 py-1 shadow-lg whitespace-nowrap z-40"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateOverlay(overlay.id, {
                                widthPercent: clamp(overlay.widthPercent - 3, 8, 52),
                              })
                            }
                            title="Thu nhỏ"
                            className="p-0.5 hover:bg-slate-700 rounded cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-[10px] font-mono px-0.5 min-w-[28px] text-center">
                            {Math.round(overlay.widthPercent)}%
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateOverlay(overlay.id, {
                                widthPercent: clamp(overlay.widthPercent + 3, 8, 52),
                              })
                            }
                            title="Phóng to"
                            className="p-0.5 hover:bg-slate-700 rounded cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => snapOverlayToSlot(overlay)}
                            title="Căn về đúng vị trí ký"
                            className="p-0.5 text-sky-300 hover:text-white hover:bg-sky-600 rounded ml-0.5 cursor-pointer"
                          >
                            <Crosshair className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmOverlay(overlay.id)}
                            title={
                              isConfirmed
                                ? 'Cập nhật lại xác nhận ✓'
                                : 'Xác nhận đã chèn chữ ký / con dấu'
                            }
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded ml-0.5 text-[10px] font-bold cursor-pointer"
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                            <span>{isConfirmed ? 'Đã chèn' : 'Xác nhận'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeOverlay(overlay.id)}
                            title="Xóa khỏi phiếu"
                            className="p-0.5 text-rose-300 hover:text-white hover:bg-rose-600 rounded ml-0.5 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}

                    <img
                      src={overlay.image}
                      alt={overlay.label || (overlay.type === 'stamp' ? 'Con dấu' : 'Chữ ký')}
                      draggable={false}
                      className={`w-full h-auto block pointer-events-none select-none ${
                        overlay.type === 'stamp' ? 'mix-blend-multiply opacity-95' : ''
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Signature Info Panel (Always visible beside A4 Preview) */}
          <aside
            aria-label="Xác thực chữ ký"
            className={`w-full lg:w-[290px] xl:w-[320px] flex-shrink-0 overflow-y-auto border-t lg:border-t-0 lg:border-l border-slate-200 bg-white ${
              activeView === 'properties' ? 'block' : 'hidden lg:block'
            }`}
          >
            {/* Panel Header */}
            <div className="sticky top-0 z-10 px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-extrabold text-slate-900 truncate">
                  Xác thực chữ ký
                </h4>
                <p className="text-[10px] text-slate-500 truncate">
                  Kiểm tra ngày giờ ký &amp; tính hợp lệ
                </p>
              </div>
            </div>

            <div className="p-3.5 space-y-3.5 text-left">
              {/* Signature Validity Banner */}
              <div
                className={`p-3 rounded-xl border space-y-2 ${
                  signatureStatus.isValid
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : signatureStatus.code === 'TAMPERED'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : signatureStatus.code === 'PARTIAL' ||
                          signatureStatus.code === 'UNCONFIRMED'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-start gap-2">
                  {signatureStatus.isValid ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert
                      className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                        signatureStatus.code === 'TAMPERED'
                          ? 'text-rose-600'
                          : signatureStatus.code === 'EMPTY'
                            ? 'text-slate-400'
                            : 'text-amber-600'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold leading-snug">
                      {signatureStatus.label}
                    </p>
                    <p className="text-[11px] opacity-85 mt-0.5 leading-relaxed">
                      {signatureStatus.description}
                    </p>
                  </div>
                </div>
                {placedOverlays.length > 0 && !signatureStatus.isValid && (
                  <button
                    type="button"
                    onClick={confirmAllOverlays}
                    className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Xác nhận lại tất cả
                  </button>
                )}
              </div>

              {/* Signing Metadata Stack */}
              <div className="space-y-2.5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Ngày giờ ký
                  </span>
                  <p className="text-xs font-bold text-slate-900 mt-1">
                    {formData.signedAt ? formatSlipDateTime(formData.signedAt) : 'Chưa ký'}
                  </p>
                  {formData.signedBy && (
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Xác nhận bởi:{' '}
                      <span className="font-semibold text-slate-700">
                        {formData.signedBy}
                      </span>
                    </p>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Tình trạng chữ ký
                  </span>
                  <p
                    className={`text-xs font-extrabold mt-1 ${
                      signatureStatus.isValid ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {signatureStatus.isValid ? 'Hợp lệ' : 'Chưa hợp lệ'}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5 font-mono break-all">
                    Mã kiểm tra: {signatureStatus.currentHash}
                    {formData.signatureContentHash &&
                    formData.signatureContentHash !== signatureStatus.currentHash
                      ? ` (lúc ký: ${formData.signatureContentHash})`
                      : ''}
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Người ký trên phiếu
                  </span>
                  <p className="text-[11px] text-slate-800 mt-1">
                    Đoàn xã: <strong>{formData.communeSecretary || 'Chưa điền'}</strong>
                  </p>
                  <p className="text-[11px] text-slate-800 mt-0.5">
                    Chi đoàn: <strong>{formData.branchSecretary || 'Chưa điền'}</strong>
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Lưu phiếu gần nhất
                  </span>
                  <p className="text-xs font-bold text-slate-900 mt-1">
                    {formData.lastModifiedAt
                      ? formatSlipDateTime(formData.lastModifiedAt)
                      : 'Chưa lưu lần nào'}
                  </p>
                  {formData.lastModifiedBy && (
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Bởi:{' '}
                      <span className="font-semibold text-slate-700">
                        {formData.lastModifiedBy}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              {/* Placed Stamps & Signatures List */}
              <div className="space-y-2 pt-1 border-t border-slate-100">
                <h5 className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                  Chữ ký &amp; con dấu đã chèn ({placedOverlays.length})
                </h5>
                {placedOverlays.length === 0 ? (
                  <p className="text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3 text-center">
                    Chưa có chữ ký hoặc con dấu nào trên phiếu.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {placedOverlays.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => setSelectedOverlayId(item.id)}
                        className={`p-2 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                          selectedOverlayId === item.id
                            ? 'border-indigo-400 bg-indigo-50/40'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center p-0.5 flex-shrink-0">
                            <img
                              src={item.image}
                              alt={item.label || 'Overlay'}
                              className={`max-h-full max-w-full object-contain ${
                                item.type === 'stamp' ? 'mix-blend-multiply' : ''
                              }`}
                            />
                          </div>
                          <div className="flex-grow min-w-0">
                            <p className="text-[11px] font-bold text-slate-900 truncate">
                              {item.signerName ||
                                item.label ||
                                (item.type === 'stamp' ? 'Con dấu' : 'Chữ ký')}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {item.type === 'stamp' ? 'Con dấu' : 'Chữ ký'} • Cỡ{' '}
                              {Math.round(item.widthPercent)}%
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeOverlay(item.id);
                            }}
                            title="Xóa khỏi phiếu"
                            className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer flex-shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                          {item.confirmed ? (
                            <span className="text-[10px] text-emerald-700 font-semibold leading-tight">
                              ✓ {formatSlipDateTime(item.confirmedAt)}
                            </span>
                          ) : (
                            <span className="text-[10px] text-amber-600 font-semibold">
                              Chưa xác nhận
                            </span>
                          )}
                          {!item.confirmed && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                confirmOverlay(item.id);
                              }}
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer flex-shrink-0"
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                              Xác nhận
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            {savedNotice ? (
              <span className="font-semibold text-emerald-600">
                Đã lưu thông tin phiếu nhận xét.
              </span>
            ) : actionNotice ? (
              <span className="font-semibold text-indigo-700">{actionNotice}</span>
            ) : (
              <span className="text-slate-500">
                {signatureStatus.isValid
                  ? `Chữ ký hợp lệ • Ký lúc ${formatSlipDateTime(formData.signedAt)}`
                  : 'Thông tin đơn vị & trường sẽ được nhớ tự động cho đoàn viên tiếp theo.'}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={persistCurrentData}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Lưu thông tin
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              {isDownloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              Tải file PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
