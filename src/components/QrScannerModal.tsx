import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { ParsedQrMember, parseMemberQrText } from '../utils/qrMemberParser';
import {
  QrCode,
  Camera,
  CameraOff,
  Upload,
  X,
  AlertTriangle,
  Keyboard,
  CheckCircle2,
} from 'lucide-react';

interface QrScannerModalProps {
  onClose: () => void;
  onDecoded: (parsed: ParsedQrMember) => void;
}

type ScanMode = 'camera' | 'image' | 'manual';

function decodeImageDataWithJsQr(imageData: ImageData): string | null {
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result?.data || null;
}

async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được ảnh.'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    // Try multiple resolutions for reliable CCCD QR detection on phone photos
    const maxSizes = [1200, 800, 1800];
    for (const maxSize of maxSizes) {
      const longest = Math.max(img.width, img.height);
      const scale = longest > maxSize ? maxSize / longest : 1;
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = decodeImageDataWithJsQr(imgData);
      if (decoded) return decoded;
    }

    // Center-crop attempt (helpful when CCCD QR occupies the corner/center of a photo)
    const cropSizes = [0.65, 0.45];
    for (const ratio of cropSizes) {
      const cw = Math.round(img.width * ratio);
      const ch = Math.round(img.height * ratio);
      const sx = Math.round((img.width - cw) / 2);
      const sy = Math.round((img.height - ch) / 2);
      canvas.width = Math.min(cw, 900);
      canvas.height = Math.min(ch, 900);
      ctx.drawImage(img, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = decodeImageDataWithJsQr(imgData);
      if (decoded) return decoded;
    }

    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function QrScannerModal({ onClose, onDecoded }: QrScannerModalProps) {
  const [mode, setMode] = useState<ScanMode>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [error, setError] = useState('');
  const [manualText, setManualText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const handleDecodedRaw = (rawText: string) => {
    const parsed = parseMemberQrText(rawText);
    if (!parsed) {
      setError(
        'Đã đọc được mã QR nhưng không nhận diện được họ tên, ngày sinh hoặc giới tính. Vui lòng quét mã QR trên thẻ CCCD hoặc đúng định dạng.'
      );
      return false;
    }
    stopCamera();
    onDecoded(parsed);
    return true;
  };

  const startCamera = async () => {
    setError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError(
        'Trình duyệt hoặc khung hiển thị này không hỗ trợ mở camera trực tiếp. Bạn có thể chuyển sang mục "Tải ảnh mã QR" hoặc "Máy quét / Dán mã".'
      );
      return;
    }

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          const width = video.videoWidth;
          const height = video.videoHeight;
          if (width > 0 && height > 0) {
            const scale = width > 900 ? 900 / width : 1;
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = decodeImageDataWithJsQr(imgData);
              if (decoded) {
                const ok = handleDecodedRaw(decoded);
                if (ok) return;
              }
            }
          }
        }

        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setError(
        'Không thể mở camera (có thể chưa cấp quyền hoặc đang bị chặn). Hãy dùng mục "Tải ảnh mã QR" hoặc "Máy quét / Dán mã".'
      );
      stopCamera();
    }
  };

  useEffect(() => {
    if (mode === 'camera') {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [mode]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn tệp hình ảnh chứa mã QR.');
      return;
    }

    setError('');
    setIsProcessing(true);
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        setError(
          'Không tìm thấy mã QR rõ nét trong ảnh. Vui lòng chụp gần, đủ sáng và thẳng góc với mã QR trên CCCD.'
        );
        return;
      }
      handleDecodedRaw(decoded);
    } catch {
      setError('Không thể đọc tệp ảnh đã chọn.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!manualText.trim()) {
      setError('Vui lòng quét bằng máy quét QR hoặc dán nội dung mã QR vào ô bên trên.');
      return;
    }
    handleDecodedRaw(manualText);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Quét mã QR nhập nhanh thông tin đoàn viên"
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg my-6 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                Quét mã QR CCCD nhập nhanh
              </h3>
              <p className="text-[11px] text-slate-500">
                Tự điền Số CCCD, Họ tên, Ngày sinh, Giới tính, Quê quán &amp; Chi đoàn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('camera');
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'camera'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Camera
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('image');
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'image'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Tải ảnh QR
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('manual');
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'manual'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              Dán / Máy quét
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'camera' && (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />

                {cameraActive ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 border-2 border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(15,23,42,0.42)]" />
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 px-6 text-center gap-2">
                    <CameraOff className="w-8 h-8 text-slate-400" />
                    <p className="text-xs font-semibold">Camera chưa sẵn sàng</p>
                    <button
                      type="button"
                      onClick={() => void startCamera()}
                      className="mt-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Thử mở lại camera
                    </button>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500 text-center">
                Đưa mã QR ở góc trên bên phải thẻ CCCD vào khung xanh để hệ thống tự đọc.
              </p>
            </div>
          )}

          {mode === 'image' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="w-full border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40 rounded-2xl py-10 px-4 text-center transition-all cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-800">
                  {isProcessing
                    ? 'Đang giải mã QR từ ảnh...'
                    : 'Bấm để chụp hoặc chọn ảnh mã QR CCCD'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Hỗ trợ ảnh PNG, JPG, WEBP chụp rõ nét mã QR trên thẻ CCCD gắn chip.
                </p>
              </button>
            </div>
          )}

          {mode === 'manual' && (
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                  Nội dung mã QR (quét bằng máy quét cầm tay hoặc dán trực tiếp)
                </label>
                <textarea
                  rows={4}
                  autoFocus
                  value={manualText}
                  onChange={(e) => {
                    setManualText(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="VD: 027205001234||Nguyễn Văn A|15082005|Nam|Thôn Thanh Lâm, Xã Trung Kênh, Lương Tài, Bắc Ninh|10052021"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:bg-white rounded-xl p-3 text-xs font-mono text-slate-800 outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 rounded-xl cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                Đọc thông tin &amp; điền vào biểu mẫu
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
