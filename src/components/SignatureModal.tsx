import React, { useRef, useState } from 'react';
import { SystemUser } from '../types';
import { getRoleLabel } from '../utils/permissions';
import {
  PenTool,
  Upload,
  Eraser,
  RotateCcw,
  Trash2,
  Save,
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  normalizeUploadedImage,
  removeBackgroundImage,
} from '../utils/imageBgRemoval';

interface SignatureModalProps {
  user: SystemUser;
  scopeDescription: string;
  onClose: () => void;
  onSave: (updates: Pick<SystemUser, 'signatureImage' | 'signatureTitle' | 'signatureName'>) => void;
}

function getDefaultTitle(user: SystemUser): string {
  if (user.signatureTitle) return user.signatureTitle;
  if (user.role === 'ADMIN') return 'TM. BCH ĐOÀN XÃ TRUNG KÊNH';
  if (user.role === 'VILLAGE_OFFICER') return 'TM. BCH CHI ĐOÀN THÔN • BÍ THƯ';
  return 'TM. BCH ĐOÀN TRƯỜNG • BÍ THƯ';
}

export default function SignatureModal({
  user,
  scopeDescription,
  onClose,
  onSave,
}: SignatureModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef(0);

  const [signatureTitle, setSignatureTitle] = useState(getDefaultTitle(user));
  const [signatureName, setSignatureName] = useState(user.signatureName || user.fullName);
  const [originalImage, setOriginalImage] = useState<string | undefined>(user.signatureImage);
  const [previewImage, setPreviewImage] = useState<string | undefined>(user.signatureImage);
  const [strength, setStrength] = useState<number>(55);
  const [bgRemoved, setBgRemoved] = useState(false);
  const [bgStatus, setBgStatus] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn đúng tệp hình ảnh (PNG, JPG, WEBP...).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Dung lượng ảnh tối đa 5MB. Vui lòng chọn ảnh nhẹ hơn.');
      return;
    }

    setError('');
    setSavedNotice(false);
    setBgStatus('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setIsProcessing(true);
        const normalized = await normalizeUploadedImage(String(reader.result), 900);
        setOriginalImage(normalized);
        setPreviewImage(normalized);
        setBgRemoved(false);
      } catch {
        setError('Không thể xử lý tệp ảnh đã chọn.');
      } finally {
        setIsProcessing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveBackground = async (customStrength = strength) => {
    if (!originalImage) return;
    const myRunId = ++runIdRef.current;
    setError('');
    setSavedNotice(false);
    setIsProcessing(true);
    try {
      const result = await removeBackgroundImage(
        originalImage,
        'signature',
        customStrength
      );
      if (myRunId !== runIdRef.current) return;
      setPreviewImage(result.dataUrl);
      setBgRemoved(true);
      if (result.removedPercent < 3) {
        setBgStatus(
          'Nền ảnh thay đổi ít (có thể ảnh đã trong suốt hoặc nền tối). Hãy thử kéo thanh độ mạnh cao hơn.'
        );
      } else {
        setBgStatus(
          `Đã xóa nền thành công (làm trong suốt ${result.removedPercent}% vùng ảnh).`
        );
      }
    } catch {
      if (myRunId !== runIdRef.current) return;
      setError('Không thể xóa nền ảnh. Vui lòng thử ảnh khác rõ nét hơn.');
    } finally {
      if (myRunId === runIdRef.current) {
        setIsProcessing(false);
      }
    }
  };

  const handleRestoreOriginal = () => {
    if (!originalImage) return;
    runIdRef.current += 1;
    setPreviewImage(originalImage);
    setBgRemoved(false);
    setBgStatus('');
    setSavedNotice(false);
    setIsProcessing(false);
  };

  const handleClearImage = () => {
    runIdRef.current += 1;
    setOriginalImage(undefined);
    setPreviewImage(undefined);
    setBgRemoved(false);
    setBgStatus('');
    setSavedNotice(false);
    setIsProcessing(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = signatureName.trim();
    if (!trimmedName) {
      setError('Vui lòng nhập họ và tên người ký.');
      return;
    }
    onSave({
      signatureTitle: signatureTitle.trim(),
      signatureName: trimmedName,
      signatureImage: previewImage,
    });
    setSavedNotice(true);
    window.setTimeout(() => {
      onClose();
    }, 650);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Thông tin ký và chữ ký điện tử"
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl my-8 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs flex-shrink-0">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Thông tin ký &amp; Chữ ký Bí thư
              </h3>
              <p className="text-xs text-slate-500">
                {getRoleLabel(user.role)} • {scopeDescription}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>Đã lưu thông tin ký thành công!</span>
            </div>
          )}

          {/* Signing Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                Chức danh ký
              </label>
              <input
                type="text"
                value={signatureTitle}
                onChange={(e) => {
                  setSignatureTitle(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="VD: TM. BCH CHI ĐOÀN • BÍ THƯ"
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                Họ và tên người ký <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={signatureName}
                onChange={(e) => {
                  setSignatureName(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="Họ và tên hiển thị dưới chữ ký"
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none"
              />
            </div>
          </div>

          {/* Signature Upload + Background Removal */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Ảnh chữ ký
                </h4>
                <p className="text-[11px] text-slate-500">
                  Chụp chữ ký trên giấy trắng rồi tải lên, sau đó bấm <strong>Xóa nền</strong> để làm trong suốt.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                {previewImage ? 'Đổi ảnh chữ ký' : 'Tải chữ ký lên'}
              </button>
            </div>

            {previewImage ? (
              <div className="space-y-3">
                {/* Preview Grid: Transparent Checkerboard + Paper Mock */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      Xem nền trong suốt {bgRemoved ? '(Đã xóa nền)' : '(Ảnh gốc)'}
                    </span>
                    <div className="bg-checkerboard rounded-xl border border-slate-300 h-36 flex items-center justify-center p-3 overflow-hidden">
                      <img
                        src={previewImage}
                        alt="Chữ ký đã tải lên"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      Xem trước trên văn bản A4
                    </span>
                    <div className="bg-white rounded-xl border border-slate-300 h-36 flex flex-col items-center justify-center p-3 text-center">
                      <span className="text-[10px] font-bold uppercase text-slate-800 font-serif">
                        {signatureTitle || 'BÍ THƯ'}
                      </span>
                      <img
                        src={previewImage}
                        alt="Xem trước chữ ký trên giấy"
                        className="h-14 max-w-[180px] object-contain my-1"
                      />
                      <span className="text-xs font-bold text-slate-900 font-serif">
                        {signatureName || user.fullName}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Background Removal Controls */}
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRemoveBackground()}
                      disabled={isProcessing}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-60"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      {isProcessing ? 'Đang xử lý...' : 'Xóa nền'}
                    </button>

                    {bgRemoved && (
                      <button
                        type="button"
                        onClick={handleRestoreOriginal}
                        disabled={isProcessing}
                        className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Khôi phục ảnh gốc
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleClearImage}
                      disabled={isProcessing}
                      className="inline-flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold text-xs px-3 py-2 rounded-xl transition-all cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Xóa ảnh
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 flex-shrink-0">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      Độ mạnh xóa nền:
                    </span>
                    <input
                      type="range"
                      min={10}
                      max={95}
                      step={1}
                      value={strength}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        setStrength(nextVal);
                        void handleRemoveBackground(nextVal);
                      }}
                      className="flex-grow accent-emerald-600 cursor-pointer"
                    />
                    <span className="text-[11px] font-mono font-bold text-slate-700 w-9 text-right">
                      {strength}%
                    </span>
                  </div>

                  {bgStatus && (
                    <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                      {bgStatus}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 rounded-2xl py-10 px-4 text-center transition-all cursor-pointer"
              >
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">
                  Bấm để chọn ảnh chữ ký từ máy tính hoặc điện thoại
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Hỗ trợ PNG, JPG, WEBP (tối đa 5MB). Sau khi tải lên có thể bấm nút <strong>Xóa nền</strong>.
                </p>
              </button>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              Lưu thông tin ký
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
