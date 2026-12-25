import React, { useState } from 'react';
import { ChiDoan, SystemUser } from '../types';
import { verifyPassword } from '../utils/passwordHash';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  LogIn,
  AlertTriangle,
} from 'lucide-react';
import youthUnionLoginImg from '../assets/images/youth_union_login_1798207274833.jpg';
import huyHieuDoanImg from '../assets/images/huy_hieu_doan.png';

interface LoginPageProps {
  users: SystemUser[];
  branches: ChiDoan[];
  onLoginSuccess: (user: SystemUser) => void;
}

export default function LoginPage({
  users,
  onLoginSuccess,
}: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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

    const matchedUser = users.find(
      (u) => u.username.trim().toLowerCase() === cleanUsername
    );
    if (!matchedUser) {
      setError('Tài khoản không tồn tại. Vui lòng kiểm tra lại tên đăng nhập.');
      return;
    }
    if (matchedUser.isActive === false) {
      setError('Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Quản trị viên (Admin).');
      return;
    }

    setIsSubmitting(true);
    try {
      const valid = await verifyPassword(password, matchedUser);
      if (!valid) {
        setError('Mật khẩu chưa chính xác. Vui lòng thử lại.');
        return;
      }
      onLoginSuccess(matchedUser);
    } catch {
      setError('Không thể xác thực tài khoản lúc này. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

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
                  Mỗi tài khoản chỉ truy cập đúng phạm vi chi đoàn và nghiệp vụ được phân quyền, hỗ trợ quản lý đoàn viên, đoàn phí, chuyển sinh hoạt, xếp loại và chữ ký điện tử.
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
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-6">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">Đăng nhập hệ thống</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Nhập tài khoản và mật khẩu được cấp để bắt đầu làm việc.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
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
                    placeholder="Nhập tên đăng nhập"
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
                disabled={isSubmitting}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-sm py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {isSubmitting ? 'Đang kiểm tra...' : 'Đăng nhập'}
              </button>
            </form>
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
