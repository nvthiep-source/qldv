import React from 'react';
import { BookOpen, HelpCircle, Laptop, Play, Server, Database, ShieldAlert, GitBranch } from 'lucide-react';

export default function HelpManual() {
  return (
    <div id="help-manual-root" className="space-y-8 animate-fade-in">
      {/* Title Header */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-cyan-50 text-cyan-600 rounded-xl">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">Hướng Dẫn Cài Đặt & Vận Hành Hệ Thống</h2>
            <p className="text-sm text-gray-500">
              Chi tiết các bước thiết lập mã nguồn, chạy thử nghiệm môi trường phát triển (Development) và triển khai thực tế (Production).
            </p>
          </div>
        </div>
      </div>

      {/* Grid Steps */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-bold mb-3">
              <Laptop className="w-5 h-5" />
              <span>BƯỚC 1: Chuẩn bị Môi trường</span>
            </div>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Cài đặt các công cụ nền tảng thiết yếu trên máy tính cá nhân của ban quản trị:
            </p>
            <ul className="text-xs text-slate-500 space-y-2 list-decimal pl-4">
              <li><strong>Node.js LTS</strong> (Phiên bản v18 trở lên hoặc v20).</li>
              <li>Trình quản lý gói <strong>npm</strong> (đi kèm Node.js) hoặc <strong>yarn / pnpm</strong>.</li>
              <li>Trình soạn thảo mã nguồn <strong>VS Code</strong> hoặc tương đương để dễ chỉnh sửa.</li>
            </ul>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-bold mb-3">
              <Play className="w-5 h-5" />
              <span>BƯỚC 2: Chạy Thử (Dev Mode)</span>
            </div>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Giải nén thư mục dự án và thực hiện tuần tự các câu lệnh sau trong Terminal / Command Prompt:
            </p>
            <div className="bg-slate-950 text-slate-200 p-3 rounded-lg font-mono text-[11px] space-y-1.5 overflow-x-auto text-left">
              <span># 1. Đi chuyển vào thư mục dự án</span>
              <br />
              <span className="text-emerald-400">cd quan-ly-doan-vien</span>
              <br /><br />
              <span># 2. Cài đặt toàn bộ thư viện cần thiết</span>
              <br />
              <span className="text-emerald-400">npm install</span>
              <br /><br />
              <span># 3. Khởi động máy chủ thử nghiệm</span>
              <br />
              <span className="text-emerald-400">npm run dev</span>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              👉 Truy cập đường dẫn hiển thị trên terminal (thông thường là <strong className="text-indigo-600">http://localhost:3000</strong>) để trải nghiệm.
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-bold mb-3">
              <Server className="w-5 h-5" />
              <span>BƯỚC 3: Đóng gói Triển Khai</span>
            </div>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Tiến hành build biên dịch tối ưu hóa tài nguyên trước khi đưa lên máy chủ hoặc hosting thực tế:
            </p>
            <div className="bg-slate-950 text-slate-200 p-3 rounded-lg font-mono text-[11px] space-y-1">
              <span># 1. Trình biên dịch mã nguồn tối ưu</span>
              <br />
              <span className="text-amber-400">npm run build</span>
              <br /><br />
              <span># 2. Chạy ứng dụng sản phẩm</span>
              <br />
              <span className="text-amber-400">npm run preview</span>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Hệ thống sẽ nén toàn bộ mã HTML, CSS và JS sang thư mục <code className="bg-slate-100 px-1 py-0.5 rounded text-indigo-600 font-mono text-[10px]">dist/</code> giúp tốc độ tải trang cực nhanh và bảo mật tuyệt đối.
            </p>
          </div>
        </div>
      </div>

      {/* Tech Architecture & Databases Integration */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
          <Database className="w-5 h-5 text-indigo-600" />
          Tích hợp Cơ Sở Dữ Liệu SQL (Cho dự án quy mô thực tế)
        </h3>
        <p className="text-sm text-slate-600 mb-4 leading-relaxed">
          Hiện tại ứng dụng đang lưu trữ thông minh và bền vững thông qua <strong>LocalStorage</strong> của trình duyệt giúp tiện dùng ngay tức khắc không cần cấu hình phức tạp. Nếu bạn muốn mở rộng quy mô chạy tập trung lên hàng ngàn người và đồng bộ dữ liệu giữa các máy tính, hãy tham khảo giải pháp kiến trúc full-stack sau:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
          <div className="p-5 bg-slate-50 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-800 text-sm mb-2 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              Lựa chọn Cơ sở dữ liệu tương ứng:
            </h4>
            <ul className="text-xs text-slate-600 space-y-2.5 list-disc pl-4 leading-relaxed">
              <li>
                <strong>SQLite (Cho quy mô nhỏ hoặc offline):</strong> Đơn giản nhất, lưu trữ trực tiếp vào 1 file nhỏ trên đĩa cứng máy chủ, không cần cài đặt thêm phần mềm dịch vụ.
              </li>
              <li>
                <strong>PostgreSQL / MySQL (Cho quy mô lớn trường học/doanh nghiệp):</strong> Cực mạnh mẽ, bảo mật cao, hỗ trợ truy vấn đồng thời tốc độ cao từ hàng trăm cán bộ cơ sở.
              </li>
            </ul>
          </div>

          <div className="p-5 bg-slate-50 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-800 text-sm mb-2 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              Mô hình triển khai đề xuất:
            </h4>
            <ul className="text-xs text-slate-600 space-y-2.5 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Backend API:</strong> ExpressJS (Cực kỳ tương thích với setup mã nguồn hiện tại) hoặc Python Django, FastAPI để quản lý các tuyến đường dẫn API <code className="bg-slate-200 px-1 rounded text-red-600">/api/members</code> kết nối trực tiếp DB.
              </li>
              <li>
                <strong>Bảo mật phân quyền:</strong> Sử dụng mã hóa Token <strong>JWT (JSON Web Token)</strong> để chứng thực phiên đăng nhập của Bí thư, Phó bí thư hoặc Admin hệ thống tránh lộ cấu trúc thông tin đoàn viên.
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Security Caution */}
      <div className="p-6 bg-rose-50 border border-rose-100 rounded-2xl flex gap-3 text-rose-800 text-sm">
        <ShieldAlert className="w-6 h-6 text-rose-600 flex-shrink-0" />
        <div>
          <h4 className="font-bold text-rose-900 mb-1">Cảnh báo An Toàn & Bảo Mật dữ liệu cá nhân</h4>
          <p className="leading-relaxed">
            Hồ sơ đoàn viên chứa nhiều thông tin nhạy cảm như Số điện thoại, Email, Quê quán, Ngày sinh. Khi triển khai lên internet công cộng, hãy đảm bảo:
          </p>
          <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-rose-700 leading-relaxed">
            <li>Luôn sử dụng cấu hình giao thức truyền tải bảo mật <strong>HTTPS (SSL)</strong>.</li>
            <li>Ràng buộc mật khẩu truy cập của các Bí thư Chi đoàn mạnh mẽ (tối thiểu 8 ký tự kèm chữ hoa, số).</li>
            <li>Thường xuyên sao lưu dự phòng (Backup) tệp dữ liệu SQLite/PostgreSQL phòng tránh sự cố mất điện hỏng ổ cứng máy chủ.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
