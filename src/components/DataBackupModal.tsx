import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  X,
  AlertTriangle,
  CheckCircle2,
  Database,
  FileJson,
  Cloud,
} from 'lucide-react';
import {
  AppBackupData,
  AppBackupFile,
  exportAppBackup,
  parseAppBackup,
} from '../utils/dataBackup';

interface DataBackupModalProps {
  data: AppBackupData;
  onClose: () => void;
  onRestore: (backup: AppBackupData) => Promise<boolean>;
}

export default function DataBackupModal({
  data,
  onClose,
  onRestore,
}: DataBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingBackup, setPendingBackup] = useState<AppBackupFile | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleExport = () => {
    try {
      const filename = exportAppBackup(data);
      setNotice({
        type: 'success',
        text: `Đã tải file sao lưu "${filename}".`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Không thể tạo file sao lưu. Vui lòng thử lại.',
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setNotice(null);
    setPendingBackup(null);

    try {
      const text = await file.text();
      const result = parseAppBackup(text);
      if (result.ok === false) {
        setNotice({ type: 'error', text: result.error });
        return;
      }
      setPendingBackup(result.backup);
    } catch {
      setNotice({
        type: 'error',
        text: 'Không thể đọc tệp đã chọn. Vui lòng chọn đúng tệp sao lưu .json.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup || isRestoring) return;
    setIsRestoring(true);
    setNotice(null);
    try {
      const ok = await onRestore(pendingBackup.data);
      setPendingBackup(null);
      if (ok) {
        setNotice({
          type: 'success',
          text: 'Đã khôi phục và đồng bộ toàn bộ dữ liệu lên đám mây Firebase thành công.',
        });
      } else {
        setNotice({
          type: 'error',
          text: 'Không thể ghi toàn bộ dữ liệu lên Firebase. Vui lòng kiểm tra kết nối mạng và thử lại.',
        });
      }
    } catch {
      setNotice({
        type: 'error',
        text: 'Có lỗi khi khôi phục dữ liệu lên đám mây.',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const stats = [
    { label: 'Chi đoàn', count: data.branches.length },
    { label: 'Đoàn viên', count: data.members.length },
    { label: 'Đoàn phí', count: data.fees.length },
    { label: 'Chuyển SH', count: data.transfers.length },
    { label: 'Đánh giá', count: data.evaluations.length },
    { label: 'Tài khoản', count: data.users.length },
  ];

  const formatExportTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('vi-VN');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="backup-modal-title"
                className="text-sm font-extrabold text-slate-800 uppercase tracking-tight"
              >
                Sao lưu &amp; Khôi phục dữ liệu
              </h2>
              <p className="text-[11px] text-slate-500">
                Xuất dự phòng hoặc nhập lại tệp JSON lên cơ sở dữ liệu đám mây
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs leading-relaxed flex gap-2.5">
            <Cloud className="w-4 h-4 text-indigo-600 flex-shrink-0 mt-0.5" />
            <div>
              Dữ liệu hiện được lưu và <strong>đồng bộ tự động trên Firebase Firestore</strong>. Mở ứng dụng trên bất kỳ trình duyệt hay thiết bị nào và đăng nhập bằng tài khoản đã cấp đều thấy đúng dữ liệu này. Bạn vẫn có thể tải file sao lưu JSON để lưu trữ dự phòng hoặc nạp dữ liệu cũ lên đám mây.
            </div>
          </div>

          {notice && (
            <div
              className={`p-3.5 rounded-xl border text-xs leading-relaxed flex gap-2.5 ${
                notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              Dữ liệu hiện có trên hệ thống
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              {stats.map((s) => (
                <div
                  key={s.label}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center"
                >
                  <div className="text-base font-extrabold text-slate-800">
                    {s.count}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {!pendingBackup ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleExport}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Tải file sao lưu (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Nhập file sao lưu lên đám mây</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-3">
              <div className="flex items-start gap-2.5">
                <FileJson className="w-5 h-5 text-indigo-600 flex-shrink-0 mt-0.5" />
                <div className="text-xs text-indigo-950 space-y-1">
                  <p className="font-bold">Xác nhận nhập dữ liệu lên Firebase</p>
                  <p className="text-[11px] text-indigo-700">
                    Ngày xuất: {formatExportTime(pendingBackup.exportedAt)}
                  </p>
                  <p className="text-[11px] text-indigo-800">
                    Gồm: <strong>{pendingBackup.data.branches.length}</strong> chi đoàn,{' '}
                    <strong>{pendingBackup.data.members.length}</strong> đoàn viên,{' '}
                    <strong>{pendingBackup.data.fees.length}</strong> đoàn phí,{' '}
                    <strong>{pendingBackup.data.transfers.length}</strong> chuyển SH,{' '}
                    <strong>{pendingBackup.data.evaluations.length}</strong> đánh giá,{' '}
                    <strong>{pendingBackup.data.users.length}</strong> tài khoản.
                  </p>
                  <p className="text-[11px] text-rose-700 font-semibold">
                    Các bản ghi trùng mã sẽ được cập nhật theo dữ liệu trong tệp này trên toàn bộ trình duyệt.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => setPendingBackup(null)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={handleConfirmRestore}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:bg-indigo-400"
                >
                  {isRestoring ? 'Đang tải lên Firebase...' : 'Xác nhận nhập dữ liệu'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
