import { ChiDoan, DoanVien, DoanPhi, ChuyenSinhHoat, DanhGiaXepLoai, SystemUser } from '../types';

export const INITIAL_BRANCHES: ChiDoan[] = [];

export const INITIAL_MEMBERS: DoanVien[] = [];

export const INITIAL_FEES: DoanPhi[] = [];

export const INITIAL_TRANSFERS: ChuyenSinhHoat[] = [];

export const INITIAL_EVALUATIONS: DanhGiaXepLoai[] = [];

export const INITIAL_USERS: SystemUser[] = [
  { id: 'u-1', username: 'admin', fullName: 'Admin', role: 'ADMIN' },
];
