import React, { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { AlertTriangle, Cloud, LogOut, ShieldAlert } from 'lucide-react';
import youthUnionLoginImg from '../assets/images/youth_union_login_1798207274833.jpg';
import huyHieuDoanImg from '../assets/images/huy_hieu_doan.png';

interface LoginPageProps {
  isLoadingAuth?: boolean;
  unauthorizedEmail?: string | null;
  authError?: string | null;
}

export default function LoginPage({
  isLoadingAuth = false,
  unauthorizedEmail = null,
  authError = null,
}: LoginPageProps) {
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Bạn đã đóng cửa sổ đăng nhập Google.');
      } else if (code === 'auth/popup-blocked') {
        setError('Trình duyệt đã chặn cửa sổ đăng nhập. Vui lòng cho phép popup rồi thử lại.');
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          'Tên miền trang web này chưa được thêm vào Authorized Domains trên Firebase Console.'
        );
      } else {
        setError('Không thể đăng nhập bằng Google lúc này. Vui lòng thử lại.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setError('');
    try {
      await signOut(auth);
    } catch {
      setError('Không thể đăng xuất lúc này.');
    }
  };

  const displayError = error || authError;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between">
      <div className="flex-grow flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Branding Panel */}
          <div className="lg:col-span-6 bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
            <div className="relative z-10 space-y-6">
              <div className="flex items-center gap-4">
                <img
                  src={huyHieuDoanImg}
                  alt="Huy hiệu Đoàn TNCS Hồ Chí Minh"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-contain bg-white p-1.5 ring-4 ring-emerald-400/40 shadow-xl flex-shrink-0"
                />
                <div className="min-w-0">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                    Đoàn TNCS Hồ Chí Minh
                  </span>
                  <h1 className="text-sm sm:text-lg font-extrabold tracking-tight leading-snug">
                    HỆ THỐNG QUẢN LÝ ĐOÀN VIÊN
                  </h1>
                  <p className="text-xs sm:text-sm font-extrabold text-cyan-300 tracking-wider uppercase whitespace-nowrap">
                    XÃ TRUNG KÊNH
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <h2 className="text-[12.5px] sm:text-lg lg:text-[19px] font-extrabold leading-tight tracking-tight text-center whitespace-nowrap">
                  Đăng nhập theo đúng vai trò phụ trách
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Dữ liệu được đồng bộ trực tiếp trên cơ sở dữ liệu đám mây Firebase, giúp xem và cập nhật thông tin đoàn viên nhất quán trên mọi trình duyệt và thiết bị.
                </p>
              </div>

              <div className="rounded-2xl overflow-hidden border border-white/15 bg-slate-900/40 shadow-xl">
                <img
                  src={youthUnionLoginImg}
                  alt="Minh họa thanh niên xã Trung Kênh quản lý đoàn viên số hóa"
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[4/3] object-cover block"
                />
              </div>
            </div>

            <div className="relative z-10 pt-6 mt-6 border-t border-white/15 text-[11px] text-slate-300 text-center">
              Hệ thống Quản lý Số hóa Đoàn viên xã Trung Kênh, Thành phố Bắc Ninh
            </div>
          </div>

          {/* Right Login Panel */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-6">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">
                Đăng nhập hệ thống
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Sử dụng tài khoản Google đã được cấp quyền để truy cập và đồng bộ dữ liệu trên mọi trình duyệt.
              </p>
            </div>

            {displayError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{displayError}</span>
              </div>
            )}

            {unauthorizedEmail ? (
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs text-amber-900 leading-relaxed">
                    <p className="font-extrabold text-sm">
                      Tài khoản chưa được cấp quyền truy cập
                    </p>
                    <p>
                      Email <strong className="font-mono">{unauthorizedEmail}</strong> chưa được Admin gán vào chi đoàn nào. Vui lòng liên hệ Quản trị viên để thêm email này trong mục <strong>Quản lý tài khoản</strong>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-xs py-2.5 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Đăng xuất / Chọn tài khoản Google khác</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={isSubmitting || isLoadingAuth}
                  onClick={handleGoogleSignIn}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-sm py-3.5 px-5 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 cursor-pointer"
                >
                  <svg
                    className="w-5 h-5 bg-white rounded-full p-0.5 flex-shrink-0"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                    />
                  </svg>
                  <span>
                    {isLoadingAuth
                      ? 'Đang kiểm tra phiên đăng nhập...'
                      : isSubmitting
                        ? 'Đang kết nối Google...'
                        : 'Đăng nhập bằng Google'}
                  </span>
                </button>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                  <Cloud className="w-4 h-4 text-indigo-600 flex-shrink-0 mt-0.5" />
                  <span>
                    Quản trị viên (Admin) và các Bí thư Chi đoàn đã được gán email Google có thể đăng nhập từ bất kỳ trình duyệt hoặc điện thoại nào — toàn bộ dữ liệu luôn được giữ nguyên và đồng bộ tự động.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="px-4 py-4 text-center space-y-0.5 text-slate-500">
        <p className="text-xs font-bold text-slate-700">
          Copyright © 2026. Nguyễn Văn Thiệp - Bí thư đoàn trường Tiểu học An Thịnh
        </p>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Hệ thống Quản lý Số hóa Đoàn viên xã Trung Kênh, Thành phố Bắc Ninh
        </p>
      </footer>
    </div>
  );
}
