import { ChiDoan, DoanVien, DoanPhi, ChuyenSinhHoat, DanhGiaXepLoai, SystemUser } from '../types';

export const INITIAL_BRANCHES: ChiDoan[] = [
  { id: 'cd-12a1', name: 'Chi đoàn 12A1', leader: 'Nguyễn Văn Hải', contactPhone: '0912345678', description: 'Chi đoàn xuất sắc khối 12 niên khóa 2023 - 2026', scope: 'SCHOOL' },
  { id: 'cd-12a2', name: 'Chi đoàn 12A2', leader: 'Trần Thị Mai', contactPhone: '0987654321', description: 'Chi đoàn tiên tiến khối 12 niên khóa 2023 - 2026', scope: 'SCHOOL' },
  { id: 'cd-11b1', name: 'Chi đoàn 11B1', leader: 'Lê Hoàng Minh', contactPhone: '0905123456', description: 'Chi đoàn năng động khối 11 niên khóa 2024 - 2027', scope: 'SCHOOL' },
  { id: 'cd-cbgv', name: 'Chi đoàn Cán bộ Giáo viên', leader: 'Phạm Thanh Sơn', contactPhone: '0944888999', description: 'Chi đoàn tập hợp các thầy cô giáo trẻ của nhà trường', scope: 'SCHOOL' },
  { id: 'cd-mn-trungkenh', name: 'Chi đoàn Trường Mầm non Trung Kênh', leader: 'Nguyễn Thị Hường', contactPhone: '0916111222', description: 'Chi đoàn giáo viên Trường Mầm non Trung Kênh', scope: 'SCHOOL' },
  { id: 'cd-mn-anthinh', name: 'Chi đoàn Trường Mầm non An Thịnh', leader: 'Trần Thị Thu', contactPhone: '0916333444', description: 'Chi đoàn giáo viên Trường Mầm non An Thịnh', scope: 'SCHOOL' },
  { id: 'cd-mn-antap', name: 'Chi đoàn Trường Mầm non An Tập', leader: 'Lê Thị Hoa', contactPhone: '0916555666', description: 'Chi đoàn giáo viên Trường Mầm non An Tập', scope: 'SCHOOL' },
  { id: 'cd-th-trungkenh', name: 'Chi đoàn Trường Tiểu học Trung Kênh', leader: 'Phạm Văn Nam', contactPhone: '0916777888', description: 'Chi đoàn giáo viên Trường Tiểu học Trung Kênh', scope: 'SCHOOL' },
  { id: 'cd-thon-anthinh', name: 'Chi đoàn thôn An Thịnh', leader: 'Nguyễn Thị Lan', contactPhone: '0915666777', description: 'Chi đoàn thanh niên sinh hoạt tại thôn An Thịnh, xã Trung Kênh', scope: 'VILLAGE' },
  { id: 'cd-thon-trungkenh', name: 'Chi đoàn thôn Trung Kênh', leader: 'Trần Văn Bình', contactPhone: '0982333444', description: 'Chi đoàn thanh niên sinh hoạt tại thôn Trung Kênh, xã Trung Kênh', scope: 'VILLAGE' },
];

export const INITIAL_MEMBERS: DoanVien[] = [
  {
    id: 'dv-001',
    fullName: 'Lê Văn An',
    gender: 'Nam',
    dob: '2008-05-15',
    joinDate: '2024-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-12a1',
    phone: '0911223344',
    email: 'levanan@gmail.com',
    hometown: 'Hải Phòng',
    status: 'ACTIVE',
    isNewMember: false,
    createdAt: '2024-03-26T10:00:00.000Z'
  },
  {
    id: 'dv-002',
    fullName: 'Hoàng Thị Bích',
    gender: 'Nữ',
    dob: '2008-11-20',
    joinDate: '2024-03-26',
    position: 'Phó Bí thư',
    branchId: 'cd-12a1',
    phone: '0922334455',
    email: 'hoangbich12@gmail.com',
    hometown: 'Hà Nội',
    status: 'ACTIVE',
    isNewMember: false,
    createdAt: '2024-03-26T10:15:00.000Z'
  },
  {
    id: 'dv-003',
    fullName: 'Nguyễn Minh Cường',
    gender: 'Nam',
    dob: '2008-01-10',
    joinDate: '2025-05-19',
    position: 'Đoàn viên',
    branchId: 'cd-12a1',
    phone: '0933445566',
    email: 'cuongnguyen@gmail.com',
    hometown: 'Thanh Hóa',
    status: 'ACTIVE',
    isNewMember: true, // Kết nạp trong năm 2025/2026
    createdAt: '2025-05-19T09:00:00.000Z'
  },
  {
    id: 'dv-004',
    fullName: 'Phạm Thị Diệu',
    gender: 'Nữ',
    dob: '2008-07-04',
    joinDate: '2024-03-26',
    position: 'Đoàn viên',
    branchId: 'cd-12a2',
    phone: '0944556677',
    email: 'diupham@gmail.com',
    hometown: 'Nghệ An',
    status: 'ACTIVE',
    isNewMember: false,
    createdAt: '2024-03-26T08:30:00.000Z'
  },
  {
    id: 'dv-005',
    fullName: 'Trần Văn Dũng',
    gender: 'Nam',
    dob: '2008-09-30',
    joinDate: '2026-03-26',
    position: 'Đoàn viên',
    branchId: 'cd-12a2',
    phone: '0955667788',
    email: 'dungtran@gmail.com',
    hometown: 'Nam Định',
    status: 'ACTIVE',
    isNewMember: true, // Kết nạp mới năm nay 2026
    createdAt: '2026-03-26T11:00:00.000Z'
  },
  {
    id: 'dv-006',
    fullName: 'Vũ Thị Hương',
    gender: 'Nữ',
    dob: '2009-02-14',
    joinDate: '2025-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-11b1',
    phone: '0966778899',
    email: 'huongvu@gmail.com',
    hometown: 'Hải Dương',
    status: 'ACTIVE',
    isNewMember: false,
    createdAt: '2025-03-26T07:45:00.000Z'
  },
  {
    id: 'dv-007',
    fullName: 'Phan Văn Hùng',
    gender: 'Nam',
    dob: '2009-12-05',
    joinDate: '2025-10-20',
    position: 'Đoàn viên',
    branchId: 'cd-11b1',
    phone: '0977889900',
    email: 'hungphan@gmail.com',
    hometown: 'Quảng Bình',
    status: 'ACTIVE',
    isNewMember: true,
    createdAt: '2025-10-20T14:20:00.000Z'
  },
  {
    id: 'dv-008',
    fullName: 'Đỗ Minh Tuấn',
    gender: 'Nam',
    dob: '1998-04-12',
    joinDate: '2014-03-26',
    position: 'Phó Bí thư',
    branchId: 'cd-cbgv',
    phone: '0988990011',
    email: 'tuan.dm@school.edu.vn',
    hometown: 'Thái Bình',
    status: 'ACTIVE',
    isNewMember: false,
    isPartyMember: true,
    createdAt: '2020-09-01T08:00:00.000Z'
  },
  {
    id: 'dv-009',
    fullName: 'Nguyễn Thị Thảo',
    gender: 'Nữ',
    dob: '2008-03-22',
    joinDate: '2024-03-26',
    position: 'Đoàn viên',
    branchId: 'cd-12a1',
    phone: '0355443322',
    email: 'thaonguyen@gmail.com',
    hometown: 'Hưng Yên',
    status: 'TRANSFERRED', // Đã chuyển sinh hoạt đi
    isNewMember: false,
    createdAt: '2024-03-26T09:10:00.000Z'
  },
  {
    id: 'dv-010',
    fullName: 'Bùi Anh Tuấn',
    gender: 'Nam',
    dob: '2008-08-08',
    joinDate: '2025-03-26',
    position: 'Đoàn viên',
    branchId: 'cd-12a2',
    phone: '0366778899',
    email: 'anhtuanbui@gmail.com',
    hometown: 'Lạng Sơn',
    status: 'RETIRED', // Đã trưởng thành đoàn
    isNewMember: false,
    createdAt: '2025-03-26T10:00:00.000Z'
  },
  {
    id: 'dv-011',
    fullName: 'Nguyễn Thị Lan',
    gender: 'Nữ',
    dob: '2003-04-18',
    joinDate: '2020-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-thon-anthinh',
    phone: '0915666777',
    email: 'lan.anthinh@gmail.com',
    hometown: 'Trung Kênh, Bắc Ninh',
    status: 'ACTIVE',
    isNewMember: false,
    isPartyMember: true,
    createdAt: '2024-01-10T08:00:00.000Z'
  },
  {
    id: 'dv-012',
    fullName: 'Trần Văn Bình',
    gender: 'Nam',
    dob: '2004-09-12',
    joinDate: '2026-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-thon-trungkenh',
    phone: '0982333444',
    email: 'binh.trungkenh@gmail.com',
    hometown: 'Trung Kênh, Bắc Ninh',
    status: 'ACTIVE',
    isNewMember: true,
    createdAt: '2026-03-26T08:30:00.000Z'
  },
  {
    id: 'dv-013',
    fullName: 'Nguyễn Thị Hường',
    gender: 'Nữ',
    dob: '1997-06-14',
    joinDate: '2013-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-mn-trungkenh',
    phone: '0916111222',
    email: 'huong.mntk@edu.vn',
    hometown: 'Trung Kênh, Bắc Ninh',
    status: 'ACTIVE',
    isNewMember: false,
    isPartyMember: true,
    createdAt: '2022-09-05T08:00:00.000Z'
  },
  {
    id: 'dv-014',
    fullName: 'Trần Thị Thu',
    gender: 'Nữ',
    dob: '1998-10-08',
    joinDate: '2014-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-mn-anthinh',
    phone: '0916333444',
    email: 'thu.mnat@edu.vn',
    hometown: 'Trung Kênh, Bắc Ninh',
    status: 'ACTIVE',
    isNewMember: false,
    isPartyMember: false,
    createdAt: '2023-09-05T08:00:00.000Z'
  },
  {
    id: 'dv-015',
    fullName: 'Lê Thị Hoa',
    gender: 'Nữ',
    dob: '1996-02-25',
    joinDate: '2012-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-mn-antap',
    phone: '0916555666',
    email: 'hoa.mnatap@edu.vn',
    hometown: 'Trung Kênh, Bắc Ninh',
    status: 'ACTIVE',
    isNewMember: false,
    isPartyMember: true,
    createdAt: '2021-09-05T08:00:00.000Z'
  },
  {
    id: 'dv-016',
    fullName: 'Phạm Văn Nam',
    gender: 'Nam',
    dob: '1995-11-19',
    joinDate: '2011-03-26',
    position: 'Bí thư Chi đoàn',
    branchId: 'cd-th-trungkenh',
    phone: '0916777888',
    email: 'nam.thtk@edu.vn',
    hometown: 'Trung Kênh, Bắc Ninh',
    status: 'ACTIVE',
    isNewMember: false,
    isPartyMember: true,
    createdAt: '2020-09-05T08:00:00.000Z'
  },
];

// Tạo danh sách Đoàn phí mẫu cho năm 2026 (Từ tháng 1 tới tháng 5)
export const INITIAL_FEES: DoanPhi[] = [
  // dv-001 (Đã đóng đủ các tháng)
  { id: 'f-1', memberId: 'dv-001', year: 2026, month: 1, amount: 2000, status: 'PAID', payDate: '2026-01-10' },
  { id: 'f-2', memberId: 'dv-001', year: 2026, month: 2, amount: 2000, status: 'PAID', payDate: '2026-02-15' },
  { id: 'f-3', memberId: 'dv-001', year: 2026, month: 3, amount: 2000, status: 'PAID', payDate: '2026-03-12' },
  { id: 'f-4', memberId: 'dv-001', year: 2026, month: 4, amount: 2000, status: 'PAID', payDate: '2026-04-05' },
  { id: 'f-5', memberId: 'dv-001', year: 2026, month: 5, amount: 2000, status: 'PAID', payDate: '2026-05-10' },

  // dv-002
  { id: 'f-6', memberId: 'dv-002', year: 2026, month: 1, amount: 2000, status: 'PAID', payDate: '2026-01-11' },
  { id: 'f-7', memberId: 'dv-002', year: 2026, month: 2, amount: 2000, status: 'PAID', payDate: '2026-02-14' },
  { id: 'f-8', memberId: 'dv-002', year: 2026, month: 3, amount: 2000, status: 'PAID', payDate: '2026-03-12' },
  { id: 'f-9', memberId: 'dv-002', year: 2026, month: 4, amount: 2000, status: 'UNPAID' },
  { id: 'f-10', memberId: 'dv-002', year: 2026, month: 5, amount: 2000, status: 'UNPAID' },

  // dv-003 (Mới đóng tháng 5)
  { id: 'f-11', memberId: 'dv-003', year: 2026, month: 4, amount: 2000, status: 'PAID', payDate: '2026-04-20' },
  { id: 'f-12', memberId: 'dv-003', year: 2026, month: 5, amount: 2000, status: 'PAID', payDate: '2026-05-15' },

  // dv-004
  { id: 'f-13', memberId: 'dv-004', year: 2026, month: 1, amount: 2000, status: 'PAID', payDate: '2026-01-15' },
  { id: 'f-14', memberId: 'dv-004', year: 2026, month: 2, amount: 2000, status: 'PAID', payDate: '2026-02-18' },
  { id: 'f-15', memberId: 'dv-004', year: 2026, month: 3, amount: 2000, status: 'UNPAID' },
  { id: 'f-16', memberId: 'dv-004', year: 2026, month: 4, amount: 2000, status: 'UNPAID' },
  { id: 'f-17', memberId: 'dv-004', year: 2026, month: 5, amount: 2000, status: 'UNPAID' },

  // dv-005
  { id: 'f-18', memberId: 'dv-005', year: 2026, month: 4, amount: 2000, status: 'PAID', payDate: '2026-04-01' },
  { id: 'f-19', memberId: 'dv-005', year: 2026, month: 5, amount: 2000, status: 'PAID', payDate: '2026-05-02' },

  // dv-006
  { id: 'f-20', memberId: 'dv-006', year: 2026, month: 1, amount: 2000, status: 'PAID', payDate: '2026-01-05' },
  { id: 'f-21', memberId: 'dv-006', year: 2026, month: 2, amount: 2000, status: 'PAID', payDate: '2026-02-05' },
  { id: 'f-22', memberId: 'dv-006', year: 2026, month: 3, amount: 2000, status: 'PAID', payDate: '2026-03-05' },
  { id: 'f-23', memberId: 'dv-006', year: 2026, month: 4, amount: 2000, status: 'PAID', payDate: '2026-04-05' },
  { id: 'f-24', memberId: 'dv-006', year: 2026, month: 5, amount: 2000, status: 'PAID', payDate: '2026-05-05' },

  // dv-007
  { id: 'f-25', memberId: 'dv-007', year: 2026, month: 1, amount: 2000, status: 'PAID', payDate: '2026-01-10' },
  { id: 'f-26', memberId: 'dv-007', year: 2026, month: 2, amount: 2000, status: 'UNPAID' },
  { id: 'f-27', memberId: 'dv-007', year: 2026, month: 3, amount: 2000, status: 'UNPAID' },
  { id: 'f-28', memberId: 'dv-007', year: 2026, month: 4, amount: 2000, status: 'UNPAID' },
  { id: 'f-29', memberId: 'dv-007', year: 2026, month: 5, amount: 2000, status: 'UNPAID' },

  // dv-008
  { id: 'f-30', memberId: 'dv-008', year: 2026, month: 1, amount: 2000, status: 'PAID', payDate: '2026-01-15' },
  { id: 'f-31', memberId: 'dv-008', year: 2026, month: 2, amount: 2000, status: 'PAID', payDate: '2026-02-15' },
  { id: 'f-32', memberId: 'dv-008', year: 2026, month: 3, amount: 2000, status: 'PAID', payDate: '2026-03-15' },
  { id: 'f-33', memberId: 'dv-008', year: 2026, month: 4, amount: 2000, status: 'PAID', payDate: '2026-04-15' },
  { id: 'f-34', memberId: 'dv-008', year: 2026, month: 5, amount: 2000, status: 'PAID', payDate: '2026-05-15' },
  { id: 'f-35', memberId: 'dv-011', year: 2026, month: 4, amount: 2000, status: 'PAID', payDate: '2026-04-10' },
  { id: 'f-36', memberId: 'dv-011', year: 2026, month: 5, amount: 2000, status: 'PAID', payDate: '2026-05-10' },
  { id: 'f-37', memberId: 'dv-012', year: 2026, month: 4, amount: 2000, status: 'PAID', payDate: '2026-04-12' },
];

export const INITIAL_TRANSFERS: ChuyenSinhHoat[] = [
  {
    id: 't-1',
    memberId: 'dv-009',
    transferType: 'OUTGOING',
    fromUnit: 'Chi đoàn 12A1 - THPT X',
    toUnit: 'Xã đoàn Tiên Dương, Đông Anh, Hà Nội',
    transferDate: '2026-05-10',
    status: 'APPROVED',
    note: 'Chuyển về sinh hoạt tại địa phương sau khi tốt nghiệp sớm hoặc lý do gia đình.'
  },
  {
    id: 't-2',
    memberId: 'dv-003',
    transferType: 'INCOMING',
    fromUnit: 'Trường THPT Thọ Xuân 1, Thanh Hóa',
    toUnit: 'Chi đoàn 12A1 - THPT X',
    transferDate: '2025-05-15',
    status: 'APPROVED',
    note: 'Chuyển trường, hồ sơ Đoàn đầy đủ hợp lệ.'
  },
  {
    id: 't-3',
    memberId: 'dv-004',
    transferType: 'OUTGOING',
    fromUnit: 'Chi đoàn 12A2 - THPT X',
    toUnit: 'Đoàn phường Bến Nghé, Quận 1, TP. HCM',
    transferDate: '2026-06-02',
    status: 'PENDING',
    note: 'Đoàn viên chuyển gia đình vào TP. Hồ Chí Minh.'
  }
];

export const INITIAL_EVALUATIONS: DanhGiaXepLoai[] = [
  // Năm 2025
  { id: 'e-1', memberId: 'dv-001', year: 2025, rating: 'EXCELLENT', notes: 'Gương mẫu đi đầu, hoàn thành xuất sắc mọi nhiệm vụ được giao.' },
  { id: 'e-2', memberId: 'dv-002', year: 2025, rating: 'EXCELLENT', notes: 'BCH năng nổ, tổ chức nhiều hoạt động văn nghệ sôi nổi.' },
  { id: 'e-3', memberId: 'dv-004', year: 2025, rating: 'GOOD', notes: 'Tham gia đầy đủ các buổi sinh hoạt Chi đoàn.' },
  { id: 'e-4', memberId: 'dv-006', year: 2025, rating: 'EXCELLENT', notes: 'Bí thư gương mẫu, xây dựng tập thể Chi đoàn vững mạnh.' },
  { id: 'e-5', memberId: 'dv-007', year: 2025, rating: 'AVERAGE', notes: 'Còn vắng mặt 2 buổi không phép, đóng đoàn phí muộn.' },
  { id: 'e-6', memberId: 'dv-008', year: 2025, rating: 'EXCELLENT', notes: 'Thầy giáo trẻ đóng góp nhiều sáng kiến đổi mới sinh hoạt Đoàn.' },

  // Năm 2026 (Chưa xếp loại hết, có vài đánh giá sớm hoặc dự kiến)
  { id: 'e-7', memberId: 'dv-001', year: 2026, rating: 'EXCELLENT', notes: 'Dự kiến: Giữ nguyên năng lực xuất sắc xuất sắc suốt học kỳ.' },
  { id: 'e-8', memberId: 'dv-011', year: 2026, rating: 'EXCELLENT', notes: 'Tích cực vận động đoàn viên thôn tham gia hoạt động hè tại xã Trung Kênh.' }
];

export const INITIAL_USERS: SystemUser[] = [
  { id: 'u-1', username: 'admin', fullName: 'Admin', role: 'ADMIN' },
  { id: 'u-2', username: 'canbo_truong', fullName: 'Lê Văn An', role: 'SCHOOL_OFFICER', scope: 'SCHOOL' },
  { id: 'u-3', username: 'canbo_thon', fullName: 'Phạm Thị Hà', role: 'VILLAGE_OFFICER', scope: 'VILLAGE', branchId: 'cd-thon-anthinh' },
];
