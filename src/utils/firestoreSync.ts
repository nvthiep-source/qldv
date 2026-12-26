import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_AUTH_EMAIL,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  BranchScope,
  ChiDoan,
  ChuyenSinhHoat,
  DanhGiaXepLoai,
  DoanPhi,
  DoanVien,
  ReviewSlipData,
  Role,
  SystemUser,
} from '../types';
import { AppBackupData } from './dataBackup';
import { usernameToAuthEmail } from './firebaseAuthHelpers';

const MAX_IMAGE_DATA_URL = 350000;
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface AccessGrantDoc {
  email: string;
  userId: string;
  role: Role;
  scope: BranchScope | '';
  branchId: string;
  isActive: boolean;
}

export interface SigningAssetDoc {
  id: string;
  userId: string;
  assetType: 'stamp' | 'signature';
  role: Role;
  image?: string;
  label?: string;
  signerName?: string;
  signerTitle?: string;
}

export interface CloudAuthProfile {
  authorized: boolean;
  isAdmin: boolean;
  userId?: string;
  role: Role;
  scope?: BranchScope;
  branchId?: string;
}

export function sanitizeId(id: string): string {
  const cleaned = id.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  return cleaned || `id-${Date.now().toString(36)}`;
}

export function isValidFirestoreId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const norm = normalizeEmail(email);
  return norm.length >= 3 && norm.length <= 160 && EMAIL_REGEX.test(norm);
}

export function emailToKey(email: string): string {
  return normalizeEmail(email)
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/\+/g, '_plus_');
}

function clampStr(val: string | undefined | null, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function clampOptionalStr(
  val: string | undefined | null,
  maxLen: number
): string | undefined {
  if (typeof val !== 'string') return undefined;
  return val.slice(0, maxLen);
}

function safeImageDataUrl(val?: string): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  if (val.length > MAX_IMAGE_DATA_URL) return undefined;
  return val;
}

function cleanReviewSlip(slip?: ReviewSlipData): ReviewSlipData | undefined {
  if (!slip || typeof slip !== 'object') return undefined;
  const cleaned: Record<string, unknown> = {};
  const strKeys: Array<[keyof ReviewSlipData, number]> = [
    ['communeUnion', 200],
    ['residenceBranch', 200],
    ['location', 160],
    ['day', 16],
    ['month', 16],
    ['year', 16],
    ['memberBranchName', 200],
    ['schoolName', 200],
    ['schoolYear', 60],
    ['regulationIssuer', 200],
    ['detailedComment', 4000],
    ['communeConfirmTitle', 200],
    ['communeSecretary', 160],
    ['branchSecretary', 160],
    ['signedAt', 64],
    ['signedBy', 160],
    ['signatureContentHash', 128],
    ['lastModifiedAt', 64],
    ['lastModifiedBy', 160],
  ];
  for (const [k, max] of strKeys) {
    const v = slip[k];
    if (typeof v === 'string') cleaned[k] = v.slice(0, max);
  }
  if (['TOT', 'KHA', 'TRUNG_BINH', 'YEU'].includes(slip.ethics)) {
    cleaned.ethics = slip.ethics;
  }
  if (
    [
      'DAY_DU_TICH_CUC',
      'DAY_DU_CHUA_TICH_CUC',
      'CHUA_DAY_DU',
      'KHONG_THAM_GIA',
    ].includes(slip.participation)
  ) {
    cleaned.participation = slip.participation;
  }
  if (['BIEU_DUONG', 'KHONG_DE_NGHI', 'NHAC_NHO'].includes(slip.proposal)) {
    cleaned.proposal = slip.proposal;
  }
  if (['TOT', 'KHA', 'TRUNG_BINH', 'YEU'].includes(slip.overall)) {
    cleaned.overall = slip.overall;
  }
  if (typeof slip.includeNotes === 'boolean') {
    cleaned.includeNotes = slip.includeNotes;
  }
  if (Array.isArray(slip.overlays)) {
    cleaned.overlays = slip.overlays
      .filter((item) => item && typeof item === 'object')
      .slice(0, 10)
      .map((item) => ({
        ...item,
        image:
          typeof item.image === 'string' && item.image.length <= 250000
            ? item.image
            : '',
      }));
  }
  return cleaned as unknown as ReviewSlipData;
}

function getBranchScopeMap(branches: ChiDoan[]): Map<string, BranchScope | ''> {
  const map = new Map<string, BranchScope | ''>();
  for (const b of branches) {
    map.set(b.id, b.scope === 'SCHOOL' || b.scope === 'VILLAGE' ? b.scope : '');
  }
  return map;
}

function serializeBranch(b: ChiDoan): Record<string, unknown> {
  const scope: BranchScope | '' =
    b.scope === 'SCHOOL' || b.scope === 'VILLAGE' ? b.scope : '';
  const payload: Record<string, unknown> = {
    id: sanitizeId(b.id),
    name: clampStr(b.name, 160) || 'Chi đoàn',
    leader: clampStr(b.leader, 160),
    contactPhone: clampStr(b.contactPhone, 40),
    scope,
    updatedAt: serverTimestamp(),
  };
  if (typeof b.description === 'string') {
    payload.description = clampStr(b.description, 1000);
  }
  return payload;
}

function serializeMember(
  m: DoanVien,
  branchScope: BranchScope | ''
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(m.id),
    fullName: clampStr(m.fullName, 160) || 'Đoàn viên',
    gender: m.gender === 'Nữ' ? 'Nữ' : 'Nam',
    dob: clampStr(m.dob, 20),
    joinDate: clampStr(m.joinDate, 20),
    position: clampStr(m.position, 120),
    branchId: clampStr(m.branchId, 128),
    branchScope,
    phone: clampStr(m.phone, 40),
    email: clampStr(m.email, 160),
    hometown: clampStr(m.hometown, 300),
    status: ['ACTIVE', 'TRANSFERRED', 'RETIRED'].includes(m.status)
      ? m.status
      : 'ACTIVE',
    isNewMember: Boolean(m.isNewMember),
    createdAt: clampStr(m.createdAt || new Date().toISOString(), 64),
    updatedAt: serverTimestamp(),
  };
  if (typeof m.cccd === 'string') payload.cccd = clampStr(m.cccd, 40);
  if (typeof m.isPartyMember === 'boolean') {
    payload.isPartyMember = m.isPartyMember;
  }
  const photo = safeImageDataUrl(m.photoUrl);
  if (photo) payload.photoUrl = photo;
  return payload;
}

function serializeFee(
  f: DoanPhi,
  branchId: string,
  branchScope: BranchScope | ''
): Record<string, unknown> {
  const year = Math.min(2100, Math.max(2000, Math.round(Number(f.year) || 2025)));
  const month = Math.min(12, Math.max(1, Math.round(Number(f.month) || 1)));
  const amount = Math.min(100000000, Math.max(0, Number(f.amount) || 0));
  const payload: Record<string, unknown> = {
    id: sanitizeId(f.id),
    memberId: sanitizeId(f.memberId),
    branchId: clampStr(branchId, 128),
    branchScope,
    year,
    month,
    amount,
    status: f.status === 'PAID' ? 'PAID' : 'UNPAID',
    updatedAt: serverTimestamp(),
  };
  if (typeof f.payDate === 'string' && f.payDate) {
    payload.payDate = clampStr(f.payDate, 20);
  }
  return payload;
}

function serializeTransfer(
  t: ChuyenSinhHoat,
  branchId: string,
  branchScope: BranchScope | ''
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(t.id),
    memberId: sanitizeId(t.memberId),
    branchId: clampStr(branchId, 128),
    branchScope,
    transferType: t.transferType === 'INCOMING' ? 'INCOMING' : 'OUTGOING',
    fromUnit: clampStr(t.fromUnit, 240),
    toUnit: clampStr(t.toUnit, 240),
    transferDate: clampStr(t.transferDate, 20),
    status: ['PENDING', 'APPROVED', 'REJECTED'].includes(t.status)
      ? t.status
      : 'PENDING',
    updatedAt: serverTimestamp(),
  };
  if (typeof t.note === 'string') {
    payload.note = clampStr(t.note, 2000);
  }
  return payload;
}

function serializeEvaluation(
  ev: DanhGiaXepLoai,
  branchId: string,
  branchScope: BranchScope | ''
): Record<string, unknown> {
  const year = Math.min(2100, Math.max(2000, Math.round(Number(ev.year) || 2025)));
  const payload: Record<string, unknown> = {
    id: sanitizeId(ev.id),
    memberId: sanitizeId(ev.memberId),
    branchId: clampStr(branchId, 128),
    branchScope,
    year,
    rating: ['EXCELLENT', 'GOOD', 'AVERAGE', 'WEAK'].includes(ev.rating)
      ? ev.rating
      : 'GOOD',
    updatedAt: serverTimestamp(),
  };
  if (typeof ev.notes === 'string') {
    payload.notes = clampStr(ev.notes, 2000);
  }
  const slip = cleanReviewSlip(ev.reviewSlip);
  if (slip) payload.reviewSlip = slip;
  return payload;
}

function serializeUser(u: SystemUser): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(u.id),
    username: clampStr(u.username, 100) || 'user',
    fullName: clampStr(u.fullName, 160) || 'Người dùng',
    role: ['ADMIN', 'SCHOOL_OFFICER', 'VILLAGE_OFFICER'].includes(u.role)
      ? u.role
      : 'VILLAGE_OFFICER',
    isActive: u.isActive !== false,
    updatedAt: serverTimestamp(),
  };
  if (u.scope === 'SCHOOL' || u.scope === 'VILLAGE') payload.scope = u.scope;
  const optFields: Array<[keyof SystemUser, number]> = [
    ['branchId', 128],
    ['phone', 40],
    ['googleEmail', 160],
    ['passwordHash', 128],
    ['passwordSalt', 128],
    ['passwordUpdatedAt', 64],
    ['signatureTitle', 160],
    ['signatureName', 160],
    ['stampLabel', 160],
  ];
  for (const [k, max] of optFields) {
    const val = clampOptionalStr(u[k] as string | undefined, max);
    if (val !== undefined) payload[k] = val;
  }
  const sigImg = safeImageDataUrl(u.signatureImage);
  if (sigImg) payload.signatureImage = sigImg;
  const stampImg = safeImageDataUrl(u.stampImage);
  if (stampImg) payload.stampImage = stampImg;
  return payload;
}

export async function resolveCloudAuthProfile(
  uid: string,
  email: string | null,
  emailVerified: boolean
): Promise<CloudAuthProfile> {
  if (!email) {
    return { authorized: false, isAdmin: false, role: 'VILLAGE_OFFICER' };
  }
  const norm = normalizeEmail(email);
  if (
    norm === BOOTSTRAP_ADMIN_AUTH_EMAIL ||
    (emailVerified && norm === BOOTSTRAP_ADMIN_EMAIL)
  ) {
    return {
      authorized: true,
      isAdmin: true,
      userId: 'u-1',
      role: 'ADMIN',
    };
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) {
      return {
        authorized: true,
        isAdmin: true,
        role: 'ADMIN',
      };
    }
  } catch {
    // Non-admin receives permission-denied on /admins/{uid}; continue checking accessGrants
  }

  const key = emailToKey(norm);
  if (!isValidFirestoreId(key)) {
    return { authorized: false, isAdmin: false, role: 'VILLAGE_OFFICER' };
  }

  try {
    const grantSnap = await getDoc(doc(db, 'accessGrants', key));
    if (grantSnap.exists()) {
      const g = grantSnap.data() as AccessGrantDoc;
      if (g.isActive && (g.role === 'SCHOOL_OFFICER' || g.role === 'VILLAGE_OFFICER')) {
        return {
          authorized: true,
          isAdmin: false,
          userId: g.userId,
          role: g.role,
          scope: g.scope === 'SCHOOL' || g.scope === 'VILLAGE' ? g.scope : undefined,
          branchId: g.branchId || undefined,
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `accessGrants/${key}`);
  }

  return { authorized: false, isAdmin: false, role: 'VILLAGE_OFFICER' };
}

export async function saveBranchToCloud(branch: ChiDoan): Promise<void> {
  const id = sanitizeId(branch.id);
  try {
    await setDoc(doc(db, 'branches', id), serializeBranch({ ...branch, id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `branches/${id}`);
  }
}

export async function deleteBranchFromCloud(branchId: string): Promise<void> {
  const id = sanitizeId(branchId);
  try {
    await deleteDoc(doc(db, 'branches', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `branches/${id}`);
  }
}

export async function saveMemberToCloud(
  member: DoanVien,
  branches: ChiDoan[]
): Promise<void> {
  const id = sanitizeId(member.id);
  const scopeMap = getBranchScopeMap(branches);
  const scope = scopeMap.get(member.branchId) || '';
  try {
    await setDoc(
      doc(db, 'members', id),
      serializeMember({ ...member, id }, scope)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `members/${id}`);
  }
}

export async function deleteMemberFromCloud(memberId: string): Promise<void> {
  const id = sanitizeId(memberId);
  try {
    await deleteDoc(doc(db, 'members', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `members/${id}`);
  }
}

export async function deleteMembersBatchFromCloud(
  memberIds: string[]
): Promise<void> {
  const chunks: string[][] = [];
  for (let i = 0; i < memberIds.length; i += 400) {
    chunks.push(memberIds.slice(i, i + 400));
  }
  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const rawId of chunk) {
        batch.delete(doc(db, 'members', sanitizeId(rawId)));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'members');
  }
}

export async function saveFeeToCloud(
  fee: DoanPhi,
  members: DoanVien[],
  branches: ChiDoan[]
): Promise<void> {
  const id = sanitizeId(fee.id);
  const member = members.find((m) => m.id === fee.memberId);
  const branchId = member?.branchId || '';
  const scopeMap = getBranchScopeMap(branches);
  const scope = scopeMap.get(branchId) || '';
  try {
    await setDoc(
      doc(db, 'fees', id),
      serializeFee({ ...fee, id }, branchId, scope)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `fees/${id}`);
  }
}

export async function saveFeesBatchToCloud(
  feeList: DoanPhi[],
  members: DoanVien[],
  branches: ChiDoan[]
): Promise<void> {
  const memberBranchMap = new Map(members.map((m) => [m.id, m.branchId]));
  const scopeMap = getBranchScopeMap(branches);
  try {
    for (let i = 0; i < feeList.length; i += 400) {
      const chunk = feeList.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const fee of chunk) {
        const id = sanitizeId(fee.id);
        const branchId = memberBranchMap.get(fee.memberId) || '';
        const scope = scopeMap.get(branchId) || '';
        batch.set(
          doc(db, 'fees', id),
          serializeFee({ ...fee, id }, branchId, scope)
        );
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'fees');
  }
}

export async function saveTransferToCloud(
  transfer: ChuyenSinhHoat,
  members: DoanVien[],
  branches: ChiDoan[]
): Promise<void> {
  const id = sanitizeId(transfer.id);
  const member = members.find((m) => m.id === transfer.memberId);
  const branchId = member?.branchId || '';
  const scopeMap = getBranchScopeMap(branches);
  const scope = scopeMap.get(branchId) || '';
  try {
    await setDoc(
      doc(db, 'transfers', id),
      serializeTransfer({ ...transfer, id }, branchId, scope)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transfers/${id}`);
  }
}

export async function deleteTransferFromCloud(
  transferId: string
): Promise<void> {
  const id = sanitizeId(transferId);
  try {
    await deleteDoc(doc(db, 'transfers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `transfers/${id}`);
  }
}

export async function saveEvaluationToCloud(
  evaluation: DanhGiaXepLoai,
  members: DoanVien[],
  branches: ChiDoan[]
): Promise<void> {
  const id = sanitizeId(evaluation.id);
  const member = members.find((m) => m.id === evaluation.memberId);
  const branchId = member?.branchId || '';
  const scopeMap = getBranchScopeMap(branches);
  const scope = scopeMap.get(branchId) || '';
  try {
    await setDoc(
      doc(db, 'evaluations', id),
      serializeEvaluation({ ...evaluation, id }, branchId, scope)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `evaluations/${id}`);
  }
}

export async function syncSigningAsset(user: SystemUser): Promise<void> {
  const userId = sanitizeId(user.id);
  const sigAssetId = sanitizeId(`sig-${userId}`);
  const stampAssetId = sanitizeId(`stamp-${userId}`);

  try {
    const sigImg = safeImageDataUrl(user.signatureImage);
    if (sigImg || user.signatureName || user.signatureTitle) {
      const payload: Record<string, unknown> = {
        id: sigAssetId,
        userId,
        assetType: 'signature',
        role: user.role,
        signerName: clampStr(user.signatureName || user.fullName, 160),
        signerTitle: clampStr(user.signatureTitle, 160),
        updatedAt: serverTimestamp(),
      };
      if (sigImg) payload.image = sigImg;
      await setDoc(doc(db, 'signingAssets', sigAssetId), payload);
    }

    if (user.role === 'ADMIN') {
      const stampImg = safeImageDataUrl(user.stampImage);
      if (stampImg || user.stampLabel) {
        const payload: Record<string, unknown> = {
          id: stampAssetId,
          userId,
          assetType: 'stamp',
          role: 'ADMIN',
          label: clampStr(user.stampLabel, 160),
          updatedAt: serverTimestamp(),
        };
        if (stampImg) payload.image = stampImg;
        await setDoc(doc(db, 'signingAssets', stampAssetId), payload);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'signingAssets');
  }
}

export async function saveUserToCloud(
  user: SystemUser,
  previousUsername?: string
): Promise<void> {
  const id = sanitizeId(user.id);
  try {
    await setDoc(doc(db, 'users', id), serializeUser({ ...user, id }));

    const prevEmail = previousUsername ? usernameToAuthEmail(previousUsername) : '';
    const nextEmail = usernameToAuthEmail(user.username);

    if (prevEmail && prevEmail !== nextEmail && isValidEmail(prevEmail)) {
      const prevKey = emailToKey(prevEmail);
      if (isValidFirestoreId(prevKey)) {
        await deleteDoc(doc(db, 'accessGrants', prevKey));
      }
    }

    if (nextEmail && isValidEmail(nextEmail) && user.role !== 'ADMIN') {
      const nextKey = emailToKey(nextEmail);
      if (isValidFirestoreId(nextKey)) {
        await setDoc(doc(db, 'accessGrants', nextKey), {
          email: nextEmail,
          userId: id,
          role: user.role,
          scope:
            user.scope === 'SCHOOL' || user.scope === 'VILLAGE' ? user.scope : '',
          branchId: clampStr(user.branchId, 128),
          isActive: user.isActive !== false,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await syncSigningAsset({ ...user, id });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${id}`);
  }
}

export async function deleteUserFromCloud(user: SystemUser): Promise<void> {
  const id = sanitizeId(user.id);
  try {
    await deleteDoc(doc(db, 'users', id));
    const authEmail = usernameToAuthEmail(user.username);
    if (isValidEmail(authEmail)) {
      const key = emailToKey(authEmail);
      if (isValidFirestoreId(key)) {
        await deleteDoc(doc(db, 'accessGrants', key));
      }
    }
    await deleteDoc(doc(db, 'signingAssets', sanitizeId(`sig-${id}`)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${id}`);
  }
}

export async function saveReviewSlipDefaultsToCloud(
  defaults: Record<string, string>
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  const allowed: Array<[string, number]> = [
    ['communeUnion', 200],
    ['residenceBranch', 200],
    ['location', 160],
    ['schoolName', 200],
    ['regulationIssuer', 200],
    ['communeConfirmTitle', 200],
    ['communeSecretary', 160],
  ];
  for (const [k, max] of allowed) {
    if (typeof defaults[k] === 'string') {
      payload[k] = defaults[k].slice(0, max);
    }
  }
  try {
    await setDoc(doc(db, 'settings', 'reviewSlipDefaults'), payload, {
      merge: true,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      'settings/reviewSlipDefaults'
    );
  }
}

export async function restoreBackupToCloud(backup: AppBackupData): Promise<void> {
  const scopeMap = getBranchScopeMap(backup.branches);
  const memberBranchMap = new Map(backup.members.map((m) => [m.id, m.branchId]));

  type WriteOp = { path: string; id: string; data: Record<string, unknown> };
  const ops: WriteOp[] = [];

  for (const b of backup.branches) {
    const id = sanitizeId(b.id);
    ops.push({
      path: 'branches',
      id,
      data: serializeBranch({ ...b, id }),
    });
  }
  for (const m of backup.members) {
    const id = sanitizeId(m.id);
    ops.push({
      path: 'members',
      id,
      data: serializeMember({ ...m, id }, scopeMap.get(m.branchId) || ''),
    });
  }
  for (const f of backup.fees) {
    const id = sanitizeId(f.id);
    const branchId = memberBranchMap.get(f.memberId) || '';
    ops.push({
      path: 'fees',
      id,
      data: serializeFee({ ...f, id }, branchId, scopeMap.get(branchId) || ''),
    });
  }
  for (const t of backup.transfers) {
    const id = sanitizeId(t.id);
    const branchId = memberBranchMap.get(t.memberId) || '';
    ops.push({
      path: 'transfers',
      id,
      data: serializeTransfer(
        { ...t, id },
        branchId,
        scopeMap.get(branchId) || ''
      ),
    });
  }
  for (const ev of backup.evaluations) {
    const id = sanitizeId(ev.id);
    const branchId = memberBranchMap.get(ev.memberId) || '';
    ops.push({
      path: 'evaluations',
      id,
      data: serializeEvaluation(
        { ...ev, id },
        branchId,
        scopeMap.get(branchId) || ''
      ),
    });
  }
  for (const u of backup.users) {
    const id = sanitizeId(u.id);
    ops.push({
      path: 'users',
      id,
      data: serializeUser({ ...u, id }),
    });
    if (u.role !== 'ADMIN') {
      const authEmail = usernameToAuthEmail(u.username);
      if (isValidEmail(authEmail)) {
        const key = emailToKey(authEmail);
        if (isValidFirestoreId(key)) {
          ops.push({
            path: 'accessGrants',
            id: key,
            data: {
              email: authEmail,
              userId: id,
              role: u.role,
              scope:
                u.scope === 'SCHOOL' || u.scope === 'VILLAGE' ? u.scope : '',
              branchId: clampStr(u.branchId, 128),
              isActive: u.isActive !== false,
              updatedAt: serverTimestamp(),
            },
          });
        }
      }
    }
  }

  try {
    for (let i = 0; i < ops.length; i += 350) {
      const chunk = ops.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.set(doc(collection(db, op.path), op.id), op.data);
      }
      await batch.commit();
    }

    if (backup.reviewSlipDefaults) {
      await saveReviewSlipDefaultsToCloud(backup.reviewSlipDefaults);
    }
    for (const u of backup.users) {
      await syncSigningAsset(u);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backup-restore');
  }
}
