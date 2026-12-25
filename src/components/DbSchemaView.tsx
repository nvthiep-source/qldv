import React from 'react';
import { Database, Table, Key, Link2, Info } from 'lucide-react';

export default function DbSchemaView() {
  const schema = [
    {
      name: 'ChiDoan (Chi đoàn)',
      desc: 'Lưu trữ thông tin các Chi đoàn trực thuộc Đoàn trường/Đoàn cơ sở.',
      columns: [
        { name: 'id', type: 'VARCHAR(50)', desc: 'Khóa chính (Primary Key)', pk: true },
        { name: 'name', type: 'NVARCHAR(100)', desc: 'Tên Chi đoàn (ví dụ: Chi đoàn 12A1)', req: true },
        { name: 'leader', type: 'NVARCHAR(100)', desc: 'Họ tên Bí thư Chi đoàn' },
        { name: 'contactPhone', type: 'VARCHAR(15)', desc: 'Số điện thoại liên hệ' },
        { name: 'description', type: 'NVARCHAR(250)', desc: 'Mô tả hoặc thông tin bổ sung' }
      ]
    },
    {
      name: 'DoanVien (Đoàn viên)',
      desc: 'Lưu trữ thông tin lý lịch cá nhân chi tiết của từng Đoàn viên.',
      columns: [
        { name: 'id', type: 'VARCHAR(50)', desc: 'Khóa chính (Primary Key)', pk: true },
        { name: 'fullName', type: 'NVARCHAR(100)', desc: 'Họ và tên đoàn viên', req: true },
        { name: 'gender', type: 'NVARCHAR(10)', desc: 'Giới tính (Nam / Nữ)', req: true },
        { name: 'dob', type: 'DATE', desc: 'Ngày sinh', req: true },
        { name: 'joinDate', type: 'DATE', desc: 'Ngày kết nạp vào Đoàn', req: true },
        { name: 'position', type: 'NVARCHAR(50)', desc: 'Chức danh hiện tại (Đoàn viên, Bí thư...)', req: true },
        { name: 'branchId', type: 'VARCHAR(50)', desc: 'Khóa ngoại (Foreign Key) tham chiếu bảng ChiDoan.id', fk: true },
        { name: 'phone', type: 'VARCHAR(15)', desc: 'Số điện thoại cá nhân' },
        { name: 'email', type: 'VARCHAR(100)', desc: 'Hộp thư điện tử' },
        { name: 'hometown', type: 'NVARCHAR(200)', desc: 'Quê quán' },
        { name: 'status', type: 'VARCHAR(20)', desc: 'Trạng thái: ACTIVE (Đang hoạt động), TRANSFERRED, RETIRED' },
        { name: 'isNewMember', type: 'BOOLEAN', desc: 'Đã kết nạp trong năm học hiện tại' }
      ]
    },
    {
      name: 'DoanPhi (Đoàn phí)',
      desc: 'Bảng theo dõi nghĩa vụ đóng Đoàn phí định kỳ theo tháng và năm.',
      columns: [
        { name: 'id', type: 'VARCHAR(50)', desc: 'Khóa chính (Primary Key)', pk: true },
        { name: 'memberId', type: 'VARCHAR(50)', desc: 'Khóa ngoại (Foreign Key) tham chiếu bảng DoanVien.id', fk: true },
        { name: 'year', type: 'INT', desc: 'Năm đóng đoàn phí (ví dụ: 2026)', req: true },
        { name: 'month', type: 'INT', desc: 'Tháng đóng đoàn phí (1 -> 12)', req: true },
        { name: 'amount', type: 'DECIMAL', desc: 'Số tiền nộp (ví dụ: 2000 VND/tháng)', req: true },
        { name: 'status', type: 'VARCHAR(15)', desc: 'Trạng thái: PAID (Đã đóng) hoặc UNPAID (Chưa đóng)', req: true },
        { name: 'payDate', type: 'DATE', desc: 'Ngày thanh toán thực tế (nếu có)' }
      ]
    },
    {
      name: 'ChuyenSinhHoat (Chuyển sinh hoạt)',
      desc: 'Lịch sử tiếp nhận và chuyển đi của Đoàn viên ra khỏi cơ sở.',
      columns: [
        { name: 'id', type: 'VARCHAR(50)', desc: 'Khóa chính (Primary Key)', pk: true },
        { name: 'memberId', type: 'VARCHAR(50)', desc: 'Khóa ngoại (Foreign Key) tham chiếu bảng DoanVien.id', fk: true },
        { name: 'transferType', type: 'VARCHAR(10)', desc: 'Loại chuyển: INCOMING (Tiếp nhận) hoặc OUTGOING (Chuyển đi)', req: true },
        { name: 'fromUnit', type: 'NVARCHAR(150)', desc: 'Đơn vị nới đi', req: true },
        { name: 'toUnit', type: 'NVARCHAR(150)', desc: 'Đơn vị nơi đến', req: true },
        { name: 'transferDate', type: 'DATE', desc: 'Ngày chuyển', req: true },
        { name: 'status', type: 'VARCHAR(15)', desc: 'Trạng thái đơn: PENDING, APPROVED, REJECTED', req: true },
        { name: 'note', type: 'NVARCHAR(250)', desc: 'Ghi chú lý do chuyển' }
      ]
    },
    {
      name: 'DanhGiaXepLoai (Đánh giá xếp loại)',
      desc: 'Bảng đánh giá rèn luyện và xếp phân loại đoàn viên theo năm đóng.',
      columns: [
        { name: 'id', type: 'VARCHAR(50)', desc: 'Khóa chính (Primary Key)', pk: true },
        { name: 'memberId', type: 'VARCHAR(50)', desc: 'Khóa ngoại (Foreign Key) tham chiếu bảng DoanVien.id', fk: true },
        { name: 'year', type: 'INT', desc: 'Năm học xếp loại', req: true },
        { name: 'rating', type: 'VARCHAR(15)', desc: 'Xếp loại: EXCELLENT (Xuất sắc), GOOD (Khá), AVERAGE, WEAK', req: true },
        { name: 'notes', type: 'NVARCHAR(500)', desc: 'Ưu nhược điểm hoặc đánh giá lý do' }
      ]
    }
  ];

  return (
    <div id="db-schema-view-root" className="space-y-8 animate-fade-in">
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">Sơ Đồ & Cấu Trúc Cơ Sở Dữ Liệu Quan Hệ</h2>
            <p className="text-sm text-gray-500">Thiết kế logic chuẩn hóa phù hợp quy mô dữ liệu tổ chức Đoàn (Quản lý Quan hệ 1-N và các nghiệp vụ nghiệp vụ liên quan)</p>
          </div>
        </div>

        <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 flex gap-3 text-amber-800 text-sm">
          <Info className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
          <div>
            <span className="font-semibold">Mô hình quan hệ:</span> 
            <ul className="list-disc pl-4 mt-1 space-y-1">
              <li>Một <strong>Chi đoàn (ChiDoan)</strong> gồm nhiều <strong>Đoàn viên (DoanVien)</strong> (Quan hệ 1 - Nhiều).</li>
              <li>Mỗi <strong>Đoàn viên</strong> có một lịch sử của <strong>Đoàn phí (DoanPhi)</strong>, <strong>Chuyển sinh hoạt (ChuyenSinhHoat)</strong>, và <strong>Đánh giá (DanhGiaXepLoai)</strong> (Quan hệ 1 - Nhiều).</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {schema.map((tbl, i) => (
          <div id={`table-card-${i}`} key={tbl.name} className="bg-white rounded-2xl p-6 shadow-xs border border-gray-100 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
                <div className="flex items-center gap-2">
                  <Table className="w-5 h-5 text-indigo-600" />
                  <h3 className="font-bold text-gray-800 text-lg">{tbl.name}</h3>
                </div>
                <span className="text-xs bg-indigo-50 text-indigo-600 font-medium px-2.5 py-1 rounded-full">
                  Relation Table
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-4 italic">{tbl.desc}</p>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 uppercase tracking-wider">
                      <th className="py-2 px-3 rounded-l-md font-semibold">Tên cột (Field)</th>
                      <th className="py-2 px-2 font-semibold">Kiểu dữ liệu</th>
                      <th className="py-2 px-3 font-semibold">Phân loại / Ràng buộc</th>
                      <th className="py-2 px-3 rounded-r-md font-semibold">Giải nghĩa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tbl.columns.map((col) => (
                      <tr key={col.name} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-800 flex items-center gap-1.5">
                          {col.pk && <Key className="w-3.5 h-3.5 text-amber-500" strokeWidth={2.5} />}
                          {col.fk && <Link2 className="w-3.5 h-3.5 text-emerald-500" />}
                          {col.name}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-slate-500 text-[11px]">{col.type}</td>
                        <td className="py-2.5 px-3">
                          {col.pk && <span className="bg-amber-100 text-amber-800 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded">PK</span>}
                          {col.fk && <span className="bg-emerald-100 text-emerald-800 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ml-1">FK</span>}
                          {col.req && <span className="text-red-500 font-bold ml-1 text-xs" title="Bắt buộc">* NOT NULL</span>}
                          {!col.pk && !col.fk && !col.req && <span className="text-slate-400">Tùy chọn</span>}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{col.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
