import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, BOOTSTRAP_ADMIN_AUTH_EMAIL } from '../firebase';
import {
  deriveAuthPassword,
  mapAuthErrorToVietnamese,
  usernameToAuthEmail,
} from '../utils/firebaseAuthHelpers';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) {
      setError('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    const email = usernameToAuthEmail(cleanUsername);
    const authPassword = deriveAuthPassword(password);

    setIsSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email, authPassword);
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';

      if (
        email === BOOTSTRAP_ADMIN_AUTH_EMAIL &&
        password === 'admin' &&
        (code === 'auth/user-not-found' || code === 'auth/invalid-credential')
      ) {
        try {
          await createUserWithEmailAndPassword(auth, email, authPassword);
          return;
        } catch (bootstrapErr: unknown) {
          const bCode =
            bootstrapErr && typeof bootstrapErr === 'object' && 'code' in bootstrapErr
              ? String((bootstrapErr as { code?: unknown }).code)
              : '';
          if (bCode === 'auth/email-already-in-use') {
            setError('Mật khẩu tài khoản admin chưa chính xác. Vui lòng thử lại.');
          } else {
            setError(mapAuthErrorToVietnamese(bCode));
          }
          return;
        }
      }

      setError(mapAuthErrorToVietnamese(code));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setIsGoogleSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      setError(mapAuthErrorToVietnamese(code));
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const handleSignOutUnauthorized = async () => {
    setError('');
    try {
      await signOut(auth);
    } catch {
      setError('Không thể đăng xuất lúc này. Vui lòng tải lại trang.');
    }
  };

  const displayedError = error || authError || '';
  const displayedAccount = unauthorizedEmail
    ? unauthorizedEmail.replace(/@qldv-trungkenh\.local$/i, '')
    : '';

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
                  Mỗi tài khoản chỉ truy cập đúng phạm vi chi đoàn và nghiệp vụ được phân quyền, đồng bộ dữ liệu trực tuyến trên mọi thiết bị.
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

          {/* Right Login Form Panel */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-5">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">Đăng nhập hệ thống</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Nhập tài khoản và mật khẩu được cấp để bắt đầu làm việc.
              </p>
            </div>

            {isLoadingAuth ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
                <p className="text-xs font-semibold">Đang kiểm tra phiên đăng nhập...</p>
              </div>
            ) : unauthorizedEmail ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
                  <div className="flex items-start gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
                    <span>Tài khoản chưa được cấp quyền hoặc đang tạm khóa</span>
                  </div>
                  <p className="leading-relaxed text-amber-800">
                    Tài khoản <strong className="font-mono">{displayedAccount}</strong> chưa có phân quyền hoạt động trên hệ thống. Vui lòng liên hệ Quản trị viên (Admin) để kiểm tra lại.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSignOutUnauthorized}
                  className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Quay lại trang đăng nhập
                </button>
              </div>
            ) : (
              <>
                {displayedError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{displayedError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                      Tài khoản (Tên đăng nhập)
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="Nhập tên đăng nhập (vd: admin)"
                        autoComplete="username"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl pl-10 pr-4 py-3 text-sm text-slate-800 outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="Nhập mật khẩu"
                        autoComplete="current-password"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl pl-10 pr-11 py-3 text-sm text-slate-800 outline-none transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || isGoogleSubmitting}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-sm py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    {isSubmitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
                  </button>
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="flex-shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Hoặc
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isGoogleSubmitting || isSubmitting}
                  className="w-full bg-white hover:bg-slate-50 disabled:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-sm py-2.5 rounded-xl shadow-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  {isGoogleSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  ) : (
                    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                  )}
                  <span>
                    {isGoogleSubmitting ? 'Đang mở Google...' : 'Đăng nhập bằng Google'}
                  </span>
                </button>
              </>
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
