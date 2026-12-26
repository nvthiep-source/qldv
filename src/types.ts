export type Role = 'ADMIN' | 'SCHOOL_OFFICER' | 'VILLAGE_OFFICER';
export type BranchScope = 'SCHOOL' | 'VILLAGE';

export interface SystemUser {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  scope?: BranchScope; // SCHOOL (Chi đoàn nhà trường) hoặc VILLAGE (Chi đoàn thôn)
  branchId?: string;   // Nếu gán cụ thể chi đoàn, tài khoản chỉ quản lý chi đoàn đó
  phone?: string;
  googleEmail?: string; // Email Google (Gmail) để cán bộ có thể đăng nhập bằng Google ngay
  isActive?: boolean;  // Mặc định true; false = tạm khóa tài khoản
  passwordHash?: string;
  passwordSalt?: string;
  passwordUpdatedAt?: string;
  signatureImage?: string; // PNG data URL (có thể đã xóa nền)
  signatureTitle?: string; // Chức danh ký (VD: BÍ THƯ, TM. BCH CHI ĐOÀN)
  signatureName?: string;  // Họ tên hiển thị dưới chữ ký
  stampImage?: string;     // PNG data URL của con dấu (có thể đã xóa nền)
  stampLabel?: string;     // Tên đơn vị/ghi chú con dấu (VD: BCH ĐOÀN XÃ TRUNG KÊNH)
}

export interface ChiDoan {
  id: string;
  name: string;
  leader: string;      // Bí thư Chi đoàn
  contactPhone: string;
  description?: string;
  scope?: BranchScope; // Phân loại Chi đoàn nhà trường hoặc Chi đoàn thôn
}

export type MemberStatus = 'ACTIVE' | 'TRANSFERRED' | 'RETIRED'; // Đang sinh hoạt, Có chuyển đi, Trưởng thành đoàn

export interface DoanVien {
  id: string;
  cccd?: string;       // Số CCCD / CMND dùng làm Mã số đoàn viên
  fullName: string;
  gender: 'Nam' | 'Nữ';
  dob: string;         // YYYY-MM-DD
  joinDate: string;    // YYYY-MM-DD
  position: string;    // Đoàn viên, Bí thư Chi đoàn, Phó Bí thư, Ủy viên BCH, etc.
  branchId: string;    // FK sang ChiDoan
  phone: string;
  email: string;
  hometown: string;
  status: MemberStatus;
  isNewMember: boolean;// Đánh dấu nếu kết nạp mới trong năm nay để thống kê
  isPartyMember?: boolean; // Đánh dấu đoàn viên là Đảng viên
  photoUrl?: string;   // Ảnh chân dung 3x4 (data URL) hiển thị trên Thẻ đoàn viên
  createdAt: string;
}

export type FeeStatus = 'PAID' | 'UNPAID';

export interface DoanPhi {
  id: string;
  memberId: string;    // FK sang DoanVien
  year: number;
  month: number;
  amount: number;      // Thường cố định ví dụ 2,000 VND / tháng hoặc tùy chọn
  status: FeeStatus;
  payDate?: string;    // Ngày đóng ví dụ YYYY-MM-DD
}

export type TransferType = 'INCOMING' | 'OUTGOING';
export type TransferStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ChuyenSinhHoat {
  id: string;
  memberId: string;    // FK sang DoanVien
  transferType: TransferType; // Tiếp nhận (INCOMING) hoặc Chuyển đi (OUTGOING)
  fromUnit: string;    // Đơn vị đi
  toUnit: string;      // Đơn vị đến
  transferDate: string;// Ngày chuyển
  status: TransferStatus;
  note?: string;
}

export type RatingType = 'EXCELLENT' | 'GOOD' | 'AVERAGE' | 'WEAK'; // Xuất sắc, Khá, Trung bình, Yếu

export type SlipGrade = 'TOT' | 'KHA' | 'TRUNG_BINH' | 'YEU';
export type SlipParticipation = 'DAY_DU_TICH_CUC' | 'DAY_DU_CHUA_TICH_CUC' | 'CHUA_DAY_DU' | 'KHONG_THAM_GIA';
export type SlipProposal = 'BIEU_DUONG' | 'KHONG_DE_NGHI' | 'NHAC_NHO';

export interface PlacedOverlayItem {
  id: string;
  type: 'stamp' | 'signature';
  image: string;        // PNG data URL (có thể đã xóa nền)
  label?: string;       // Nhãn hiển thị khi chọn trên phiếu
  sourceKey?: string;   // Khóa nhận diện nguồn (VD: stamp-u-1, sig-u-3)
  signerName?: string;  // Họ tên người ký / đơn vị đóng dấu
  signerRole?: string;  // Chức danh / vai trò
  xPercent: number;     // Vị trí ngang tâm ảnh (%) tính từ mép trái tờ A4
  yPercent: number;     // Vị trí dọc tâm ảnh (%) tính từ mép trên tờ A4
  widthPercent: number; // Chiều rộng ảnh (%) so với chiều rộng tờ A4
  confirmed?: boolean;  // Đã bấm tích ✓ xác nhận chèn chữ ký / con dấu
  confirmedAt?: string; // ISO timestamp ngày giờ xác nhận
  confirmedBy?: string; // Họ tên người xác nhận
}

export interface ReviewSlipData {
  communeUnion: string;      // VD: BCH ĐOÀN XÃ TRUNG KÊNH
  residenceBranch: string;   // Chi đoàn nơi cư trú (VD: Chi đoàn thôn ...)
  location: string;          // Địa danh (VD: Trung Kênh)
  day: string;               // Ngày (để trống để viết tay hoặc điền số)
  month: string;             // Tháng
  year: string;              // Năm
  memberBranchName: string;  // Chi đoàn đang sinh hoạt
  schoolName: string;        // Đoàn trường (VD: THPT Lương Tài ...)
  schoolYear: string;        // Năm học (VD: 2025 - 2026)
  regulationIssuer: string;  // VD: Tỉnh đoàn - Sở Giáo dục và Đào tạo
  ethics: SlipGrade;
  participation: SlipParticipation;
  proposal: SlipProposal;
  overall: SlipGrade;
  includeNotes: boolean;
  detailedComment: string;
  communeConfirmTitle: string;
  communeSecretary: string;  // Họ và tên Bí thư Đoàn xã (VD: Phạm Thị Hà)
  branchSecretary: string;
  overlays?: PlacedOverlayItem[]; // Con dấu và chữ ký được kéo thả vào phiếu
  signedAt?: string;              // ISO timestamp ngày giờ ký xác nhận gần nhất
  signedBy?: string;              // Người xác nhận ký gần nhất
  signatureContentHash?: string;  // Mã kiểm tra nội dung phiếu tại lúc ký
  lastModifiedAt?: string;        // ISO timestamp lưu gần nhất
  lastModifiedBy?: string;        // Người lưu gần nhất
}

export interface DanhGiaXepLoai {
  id: string;
  memberId: string;    // FK sang DoanVien
  year: number;
  rating: RatingType;
  notes?: string;
  reviewSlip?: ReviewSlipData;
}
