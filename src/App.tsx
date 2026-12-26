import React, { useState, useEffect, useRef, useMemo } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ChiDoan,
  DoanVien,
  DoanPhi,
  ChuyenSinhHoat,
  DanhGiaXepLoai,
  SystemUser,
  RatingType,
  TransferStatus,
} from './types';
import { INITIAL_USERS } from './data/initialData';
import {
  canAccessBranch,
  getRoleLabel,
  getUserScopeDescription,
  NON_ADMIN_ALLOWED_TABS,
} from './utils/permissions';
import {
  AppBackupData,
  REVIEW_SLIP_DEFAULTS_KEY,
  safeWriteJson,
} from './utils/dataBackup';
import {
  CloudAuthProfile,
  deleteBranchFromCloud,
  deleteMemberFromCloud,
  deleteMembersBatchFromCloud,
  deleteTransferFromCloud,
  deleteUserFromCloud,
  resolveCloudAuthProfile,
  restoreBackupToCloud,
  saveBranchToCloud,
  saveEvaluationToCloud,
  saveFeeToCloud,
  saveFeesBatchToCloud,
  saveMemberToCloud,
  saveReviewSlipDefaultsToCloud,
  saveTransferToCloud,
  saveUserToCloud,
  SigningAssetDoc,
  syncSigningAsset,
} from './utils/firestoreSync';

// Import components
import Dashboard from './components/Dashboard';
import MemberManager from './components/MemberManager';
import BranchManager from './components/BranchManager';
import FeeManager from './components/FeeManager';
import TransferManager from './components/TransferManager';
import EvaluationManager from './components/EvaluationManager';
import ActiveMembersList from './components/ActiveMembersList';
import AccountManager from './components/AccountManager';
import LoginPage from './components/LoginPage';
import SignatureModal from './components/SignatureModal';
import StampModal from './components/StampModal';
import DataBackupModal from './components/DataBackupModal';
import HelpManual from './components/HelpManual';

import {
  Users,
  UserCheck,
  UserCog,
  Home,
  Coins,
  ArrowLeftRight,
  Award,
  HelpCircle,
  Shield,
  LogOut,
  PenTool,
  Stamp,
  Database,
  ChevronRight,
  ChevronDown,
  Menu,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import huyHieuDoanImg from './assets/images/huy_hieu_doan.png';

export default function App() {
  // Navigation & UI state
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isStampModalOpen, setIsStampModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudProfile, setCloudProfile] = useState<CloudAuthProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isCheckingAccess, setIsCheckingAccess] = useState(false);

  // Cloud-synced datasets (single source of truth = Firestore)
  const [users, setUsers] = useState<SystemUser[]>(INITIAL_USERS);
  const [signingAssets, setSigningAssets] = useState<SigningAssetDoc[]>([]);
  const [branches, setBranches] = useState<ChiDoan[]>([]);
  const [members, setMembers] = useState<DoanVien[]>([]);
  const [fees, setFees] = useState<DoanPhi[]>([]);
  const [transfers, setTransfers] = useState<ChuyenSinhHoat[]>([]);
  const [evaluations, setEvaluations] = useState<DanhGiaXepLoai[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>(INITIAL_USERS[0].id);

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthError(null);

      if (!fbUser) {
        setCloudProfile(null);
        setBranches([]);
        setMembers([]);
        setFees([]);
        setTransfers([]);
        setEvaluations([]);
        setUsers(INITIAL_USERS);
        setSigningAssets([]);
        setAuthReady(true);
        setIsCheckingAccess(false);
        return;
      }

      setIsCheckingAccess(true);
      try {
        const profile = await resolveCloudAuthProfile(
          fbUser.uid,
          fbUser.email,
          fbUser.emailVerified
        );
        setCloudProfile(profile);
        if (profile.authorized && profile.userId) {
          setCurrentUserId(profile.userId);
        } else if (profile.isAdmin) {
          setCurrentUserId(INITIAL_USERS[0].id);
        }
      } catch {
        setCloudProfile(null);
        setAuthError('Không thể xác minh quyền truy cập từ hệ thống đám mây.');
      } finally {
        setAuthReady(true);
        setIsCheckingAccess(false);
      }
    });
    return unsubscribe;
  }, []);

  // Attach scoped real-time Firestore listeners once authenticated & authorized
  const uid = firebaseUser?.uid;
  const isAuthorized = Boolean(cloudProfile?.authorized);
  const isCloudAdmin = Boolean(cloudProfile?.isAdmin);
  const grantBranchId = cloudProfile?.branchId || '';
  const grantScope = cloudProfile?.scope || '';
  const grantUserId = cloudProfile?.userId || '';

  useEffect(() => {
    if (!authReady || !uid || !isAuthorized) return;
    if (!isCloudAdmin && !grantBranchId && !grantScope) return;

    const unsubs: Array<() => void> = [];

    const buildScopedQuery = (colName: string, isBranchCol = false) => {
      const colRef = collection(db, colName);
      if (isCloudAdmin) {
        return query(colRef, limit(500));
      }
      if (grantBranchId) {
        return query(
          colRef,
          where(isBranchCol ? 'id' : 'branchId', '==', grantBranchId),
          limit(500)
        );
      }
      return query(
        colRef,
        where(isBranchCol ? 'scope' : 'branchScope', '==', grantScope),
        limit(500)
      );
    };

    const reportListenerError = (path: string) => (err: unknown) => {
      setSyncError('Không thể tải dữ liệu trực tuyến từ Firebase.');
      handleFirestoreError(err, OperationType.LIST, path);
    };

    unsubs.push(
      onSnapshot(
        buildScopedQuery('branches', true),
        (snap) => {
          setBranches(snap.docs.map((d) => ({ ...(d.data() as ChiDoan), id: d.id })));
        },
        reportListenerError('branches')
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('members'),
        (snap) => {
          setMembers(snap.docs.map((d) => ({ ...(d.data() as DoanVien), id: d.id })));
        },
        reportListenerError('members')
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('fees'),
        (snap) => {
          setFees(snap.docs.map((d) => ({ ...(d.data() as DoanPhi), id: d.id })));
        },
        reportListenerError('fees')
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('transfers'),
        (snap) => {
          setTransfers(
            snap.docs.map((d) => ({ ...(d.data() as ChuyenSinhHoat), id: d.id }))
          );
        },
        reportListenerError('transfers')
      )
    );

    unsubs.push(
      onSnapshot(
        buildScopedQuery('evaluations'),
        (snap) => {
          setEvaluations(
            snap.docs.map((d) => ({ ...(d.data() as DanhGiaXepLoai), id: d.id }))
          );
        },
        reportListenerError('evaluations')
      )
    );

    const usersQuery = isCloudAdmin
      ? query(collection(db, 'users'), limit(200))
      : query(
          collection(db, 'users'),
          where('id', '==', grantUserId || '__none__'),
          limit(5)
        );
    unsubs.push(
      onSnapshot(
        usersQuery,
        (snap) => {
          const loaded = snap.docs.map((d) => ({
            ...(d.data() as SystemUser),
            id: d.id,
          }));
          if (loaded.length > 0) {
            setUsers(loaded);
          } else if (isCloudAdmin) {
            setUsers(INITIAL_USERS);
          }
        },
        reportListenerError('users')
      )
    );

    const assetsQuery = isCloudAdmin
      ? query(collection(db, 'signingAssets'), limit(200))
      : query(
          collection(db, 'signingAssets'),
          where('assetType', 'in', ['stamp', 'signature']),
          limit(200)
        );
    unsubs.push(
      onSnapshot(
        assetsQuery,
        (snap) => {
          setSigningAssets(
            snap.docs.map((d) => ({ ...(d.data() as SigningAssetDoc), id: d.id }))
          );
        },
        reportListenerError('signingAssets')
      )
    );

    // Load shared review slip defaults once per session
    getDoc(doc(db, 'settings', 'reviewSlipDefaults'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          const clean: Record<string, string> = {};
          for (const [k, v] of Object.entries(data)) {
            if (k !== 'updatedAt' && typeof v === 'string') {
              clean[k] = v;
            }
          }
          safeWriteJson(REVIEW_SLIP_DEFAULTS_KEY, clean);
        }
      })
      .catch(() => {
        // Ignore if document doesn't exist yet
      });

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [authReady, uid, isAuthorized, isCloudAdmin, grantBranchId, grantScope, grantUserId]);

  // Merge non-PII signing assets so officers always see Admin's stamp and signatures
  const usersWithAssets = useMemo<SystemUser[]>(() => {
    const merged = [...users];
    const byId = new Map(merged.map((u, idx) => [u.id, idx]));

    for (const asset of signingAssets) {
      const idx = byId.get(asset.userId);
      if (idx !== undefined) {
        const cur = merged[idx];
        if (asset.assetType === 'stamp' && asset.image && !cur.stampImage) {
          merged[idx] = {
            ...cur,
            stampImage: asset.image,
            stampLabel: cur.stampLabel || asset.label,
          };
        }
        if (asset.assetType === 'signature' && asset.image && !cur.signatureImage) {
          merged[idx] = {
            ...cur,
            signatureImage: asset.image,
            signatureName: cur.signatureName || asset.signerName,
            signatureTitle: cur.signatureTitle || asset.signerTitle,
          };
        }
      } else if (!isCloudAdmin) {
        const stub: SystemUser = {
          id: asset.userId,
          username: asset.userId,
          fullName: asset.signerName || (asset.role === 'ADMIN' ? 'Admin' : 'Cán bộ Đoàn'),
          role: asset.role,
          isActive: true,
          stampImage: asset.assetType === 'stamp' ? asset.image : undefined,
          stampLabel: asset.assetType === 'stamp' ? asset.label : undefined,
          signatureImage: asset.assetType === 'signature' ? asset.image : undefined,
          signatureName: asset.assetType === 'signature' ? asset.signerName : undefined,
          signatureTitle: asset.assetType === 'signature' ? asset.signerTitle : undefined,
        };
        byId.set(stub.id, merged.length);
        merged.push(stub);
      }
    }
    return merged;
  }, [users, signingAssets, isCloudAdmin]);

  const currentUser = useMemo<SystemUser>(() => {
    const activeMatched = usersWithAssets.find(
      (u) => u.id === currentUserId && u.isActive !== false
    );
    if (activeMatched) return activeMatched;

    if (cloudProfile && !cloudProfile.isAdmin) {
      return {
        id: cloudProfile.userId || 'officer',
        username: firebaseUser?.email?.split('@')[0] || 'canbo',
        fullName: firebaseUser?.displayName || firebaseUser?.email || 'Cán bộ Đoàn',
        role: cloudProfile.role,
        scope: cloudProfile.scope,
        branchId: cloudProfile.branchId,
        isActive: true,
      };
    }

    return (
      usersWithAssets.find((u) => u.role === 'ADMIN' && u.isActive !== false) ||
      usersWithAssets.find((u) => u.isActive !== false) ||
      INITIAL_USERS[0]
    );
  }, [usersWithAssets, currentUserId, cloudProfile, firebaseUser]);

  const isAdmin = currentUser.role === 'ADMIN';

  useEffect(() => {
    if (!isAdmin && !NON_ADMIN_ALLOWED_TABS.has(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [isAdmin, activeTab]);

  useEffect(() => {
    if (!isAccountMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setIsAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAccountMenuOpen]);

  const runCloudOp = (promise: Promise<void>, fallbackMessage: string) => {
    setSyncError(null);
    promise.catch((err) => {
      console.error(fallbackMessage, err);
      setSyncError(fallbackMessage);
    });
  };

  // Handler functions (sync directly with Firestore)
  const handleAddMember = (newMember: Omit<DoanVien, 'id' | 'createdAt'>) => {
    const existingIds = new Set(members.map((m) => m.id));
    let nextNum = members.length + 1;
    let id = `dv-${String(nextNum).padStart(3, '0')}`;
    while (existingIds.has(id)) {
      nextNum += 1;
      id = `dv-${String(nextNum).padStart(3, '0')}`;
    }
    const entry: DoanVien = {
      ...newMember,
      id,
      createdAt: new Date().toISOString(),
    };
    setMembers((prev) => [entry, ...prev]);
    runCloudOp(
      saveMemberToCloud(entry, branches),
      'Không thể lưu hồ sơ đoàn viên mới lên đám mây.'
    );
  };

  const handleUpdateMember = (updatedMember: DoanVien) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === updatedMember.id ? updatedMember : m))
    );
    runCloudOp(
      saveMemberToCloud(updatedMember, branches),
      'Không thể cập nhật hồ sơ đoàn viên lên đám mây.'
    );
  };

  const handleDeleteMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    runCloudOp(
      deleteMemberFromCloud(id),
      'Không thể xóa hồ sơ đoàn viên trên đám mây.'
    );
  };

  const handleDeleteMembers = (ids: string[]) => {
    const idSet = new Set(ids);
    setMembers((prev) => prev.filter((m) => !idSet.has(m.id)));
    runCloudOp(
      deleteMembersBatchFromCloud(ids),
      'Không thể xóa danh sách đoàn viên đã chọn trên đám mây.'
    );
  };

  const handleAddBranch = (newBranch: Omit<ChiDoan, 'id'>) => {
    const slug = newBranch.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const id = `cd-${slug || 'moi'}-${Date.now().toString(36)}`;
    const entry: ChiDoan = {
      ...newBranch,
      id,
    };
    setBranches((prev) => [...prev, entry]);
    runCloudOp(
      saveBranchToCloud(entry),
      'Không thể thêm chi đoàn mới lên đám mây.'
    );
  };

  const handleUpdateBranch = (updatedBranch: ChiDoan) => {
    setBranches((prev) =>
      prev.map((b) => (b.id === updatedBranch.id ? updatedBranch : b))
    );
    runCloudOp(
      saveBranchToCloud(updatedBranch),
      'Không thể cập nhật chi đoàn lên đám mây.'
    );
  };

  const handleDeleteBranch = (id: string) => {
    const affected = members.filter((m) => m.branchId === id);
    const nextBranches = branches.filter((b) => b.id !== id);
    setBranches(nextBranches);
    setMembers((prev) =>
      prev.map((m) => (m.branchId === id ? { ...m, branchId: '' } : m))
    );
    runCloudOp(
      (async () => {
        await deleteBranchFromCloud(id);
        for (const m of affected) {
          await saveMemberToCloud({ ...m, branchId: '' }, nextBranches);
        }
      })(),
      'Không thể xóa chi đoàn trên đám mây.'
    );
  };

  const handleToggleFeeStatus = (
    memberId: string,
    year: number,
    month: number,
    isPaid: boolean,
    amount?: number
  ) => {
    const existingFee = fees.find(
      (f) => f.memberId === memberId && f.year === year && f.month === month
    );
    const updatedRecord: DoanPhi = existingFee
      ? {
          ...existingFee,
          status: isPaid ? 'PAID' : 'UNPAID',
          payDate: isPaid ? new Date().toISOString().split('T')[0] : undefined,
        }
      : {
          id: `f-${Date.now()}-${memberId}`,
          memberId,
          year,
          month,
          amount: amount || 2000,
          status: isPaid ? 'PAID' : 'UNPAID',
          payDate: isPaid ? new Date().toISOString().split('T')[0] : undefined,
        };

    setFees((prev) => {
      const idx = prev.findIndex((f) => f.id === updatedRecord.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = updatedRecord;
        return copy;
      }
      return [...prev, updatedRecord];
    });
    runCloudOp(
      saveFeeToCloud(updatedRecord, members, branches),
      'Không thể lưu trạng thái đoàn phí lên đám mây.'
    );
  };

  const handlePayGroupFee = (
    memberIds: string[],
    year: number,
    month: number,
    amount: number
  ) => {
    const payDate = new Date().toISOString().split('T')[0];
    const changed: DoanPhi[] = [];

    const nextFees = [...fees];
    memberIds.forEach((memberId) => {
      const feeIndex = nextFees.findIndex(
        (f) => f.memberId === memberId && f.year === year && f.month === month
      );
      if (feeIndex > -1) {
        const updated: DoanPhi = {
          ...nextFees[feeIndex],
          status: 'PAID',
          payDate,
        };
        nextFees[feeIndex] = updated;
        changed.push(updated);
      } else {
        const created: DoanPhi = {
          id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          memberId,
          year,
          month,
          amount,
          status: 'PAID',
          payDate,
        };
        nextFees.push(created);
        changed.push(created);
      }
    });

    setFees(nextFees);
    runCloudOp(
      saveFeesBatchToCloud(changed, members, branches),
      'Không thể lưu thu đoàn phí hàng loạt lên đám mây.'
    );
  };

  const handleAddTransfer = (newTransfer: Omit<ChuyenSinhHoat, 'id' | 'status'>) => {
    const existingIds = new Set(transfers.map((t) => t.id));
    let nextNum = transfers.length + 1;
    let id = `t-${nextNum}`;
    while (existingIds.has(id)) {
      nextNum += 1;
      id = `t-${nextNum}`;
    }
    const entry: ChuyenSinhHoat = {
      ...newTransfer,
      id,
      status: 'PENDING',
    };
    setTransfers((prev) => [entry, ...prev]);
    runCloudOp(
      saveTransferToCloud(entry, members, branches),
      'Không thể lưu phiếu chuyển sinh hoạt lên đám mây.'
    );
  };

  const handleUpdateTransfer = (updated: ChuyenSinhHoat) => {
    const prevRecord = transfers.find((t) => t.id === updated.id);
    setTransfers((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    runCloudOp(
      saveTransferToCloud(updated, members, branches),
      'Không thể cập nhật lịch sử chuyển sinh hoạt lên đám mây.'
    );

    if (
      updated.status === 'APPROVED' &&
      (!prevRecord ||
        prevRecord.status !== 'APPROVED' ||
        prevRecord.transferType !== updated.transferType ||
        prevRecord.memberId !== updated.memberId)
    ) {
      const target = members.find((m) => m.id === updated.memberId);
      if (target) {
        const nextMember: DoanVien = {
          ...target,
          status: updated.transferType === 'OUTGOING' ? 'TRANSFERRED' : 'ACTIVE',
        };
        setMembers((prev) =>
          prev.map((m) => (m.id === nextMember.id ? nextMember : m))
        );
        runCloudOp(
          saveMemberToCloud(nextMember, branches),
          'Không thể đồng bộ trạng thái đoàn viên sau chuyển sinh hoạt.'
        );
      }
    }
  };

  const handleDeleteTransfer = (id: string) => {
    setTransfers((prev) => prev.filter((t) => t.id !== id));
    runCloudOp(
      deleteTransferFromCloud(id),
      'Không thể xóa lịch sử chuyển sinh hoạt trên đám mây.'
    );
  };

  const handleProcessTransfer = (
    id: string,
    status: TransferStatus,
    note?: string
  ) => {
    const transferRec = transfers.find((t) => t.id === id);
    if (!transferRec) return;

    const updatedTransfer: ChuyenSinhHoat = {
      ...transferRec,
      status,
      note: note || transferRec.note,
    };
    setTransfers((prev) => prev.map((t) => (t.id === id ? updatedTransfer : t)));
    runCloudOp(
      saveTransferToCloud(updatedTransfer, members, branches),
      'Không thể xử lý chuyển sinh hoạt trên đám mây.'
    );

    if (status === 'APPROVED') {
      const target = members.find((m) => m.id === transferRec.memberId);
      if (target) {
        const nextMember: DoanVien = {
          ...target,
          status:
            transferRec.transferType === 'OUTGOING' ? 'TRANSFERRED' : 'ACTIVE',
        };
        setMembers((prev) =>
          prev.map((m) => (m.id === nextMember.id ? nextMember : m))
        );
        runCloudOp(
          saveMemberToCloud(nextMember, branches),
          'Không thể đồng bộ trạng thái đoàn viên lên đám mây.'
        );
      }
    }
  };

  const handleUpsertEvaluation = (
    memberId: string,
    year: number,
    rating: RatingType,
    notes?: string,
    reviewSlip?: DanhGiaXepLoai['reviewSlip']
  ) => {
    const existingEval = evaluations.find(
      (e) => e.memberId === memberId && e.year === year
    );
    const updatedEval: DanhGiaXepLoai = existingEval
      ? {
          ...existingEval,
          rating,
          notes: notes !== undefined ? notes : existingEval.notes,
          reviewSlip:
            reviewSlip !== undefined ? reviewSlip : existingEval.reviewSlip,
        }
      : {
          id: `e-${Date.now()}-${memberId}`,
          memberId,
          year,
          rating,
          notes,
          reviewSlip,
        };

    setEvaluations((prev) => {
      const idx = prev.findIndex((e) => e.id === updatedEval.id);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = updatedEval;
        return copy;
      }
      return [...prev, updatedEval];
    });

    runCloudOp(
      saveEvaluationToCloud(updatedEval, members, branches),
      'Không thể lưu đánh giá xếp loại lên đám mây.'
    );

    if (reviewSlip) {
      runCloudOp(
        saveReviewSlipDefaultsToCloud({
          communeUnion: reviewSlip.communeUnion,
          residenceBranch: reviewSlip.residenceBranch,
          location: reviewSlip.location,
          schoolName: reviewSlip.schoolName,
          regulationIssuer: reviewSlip.regulationIssuer,
          communeConfirmTitle: reviewSlip.communeConfirmTitle,
          communeSecretary: reviewSlip.communeSecretary,
        }),
        'Không thể lưu thông tin mặc định phiếu đánh giá lên đám mây.'
      );
    }
  };

  const handleLogout = async () => {
    setIsMobileMenuOpen(false);
    setIsAccountMenuOpen(false);
    setIsSignatureModalOpen(false);
    setIsStampModalOpen(false);
    setIsBackupModalOpen(false);
    try {
      await signOut(auth);
    } catch {
      setSyncError('Không thể đăng xuất lúc này.');
    }
  };

  const handleRestoreBackup = async (backup: AppBackupData): Promise<boolean> => {
    try {
      await restoreBackupToCloud(backup);
      if (backup.reviewSlipDefaults) {
        safeWriteJson(REVIEW_SLIP_DEFAULTS_KEY, backup.reviewSlipDefaults);
      }
      return true;
    } catch (err) {
      console.error('Restore backup failed:', err);
      return false;
    }
  };

  const handleSaveSignature = (
    updates: Pick<SystemUser, 'signatureImage' | 'signatureTitle' | 'signatureName'>
  ) => {
    const nextUser: SystemUser = { ...currentUser, ...updates };
    setUsers((prev) => {
      const exists = prev.some((u) => u.id === currentUser.id);
      if (exists) {
        return prev.map((u) => (u.id === currentUser.id ? nextUser : u));
      }
      return [...prev, nextUser];
    });
    runCloudOp(
      isCloudAdmin
        ? saveUserToCloud(nextUser)
        : syncSigningAsset(nextUser),
      'Không thể lưu chữ ký lên đám mây.'
    );
  };

  const handleSaveStamp = (
    updates: Pick<SystemUser, 'stampImage' | 'stampLabel'>
  ) => {
    const nextUser: SystemUser = { ...currentUser, ...updates };
    setUsers((prev) => {
      const exists = prev.some((u) => u.id === currentUser.id);
      if (exists) {
        return prev.map((u) => (u.id === currentUser.id ? nextUser : u));
      }
      return [...prev, nextUser];
    });
    runCloudOp(
      saveUserToCloud(nextUser),
      'Không thể lưu con dấu lên đám mây.'
    );
  };

  const handleSwitchUser = (targetUser: SystemUser) => {
    if (!isCloudAdmin || targetUser.isActive === false) return;
    setCurrentUserId(targetUser.id);
    if (targetUser.role !== 'ADMIN' && !NON_ADMIN_ALLOWED_TABS.has(activeTab)) {
      setActiveTab('dashboard');
    }
  };

  const handleAddUser = (newUser: Omit<SystemUser, 'id'>) => {
    const id = `u-${Date.now()}`;
    const entry: SystemUser = {
      ...newUser,
      id,
      isActive: newUser.isActive !== false,
    };
    setUsers((prev) => [...prev, entry]);
    runCloudOp(
      saveUserToCloud(entry),
      'Không thể lưu tài khoản mới lên đám mây.'
    );
  };

  const handleUpdateUser = (updatedUser: SystemUser) => {
    const prevUser = users.find((u) => u.id === updatedUser.id);
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    runCloudOp(
      saveUserToCloud(updatedUser, prevUser?.googleEmail),
      'Không thể cập nhật tài khoản lên đám mây.'
    );
    if (
      updatedUser.id === currentUser.id &&
      updatedUser.role !== 'ADMIN' &&
      !NON_ADMIN_ALLOWED_TABS.has(activeTab)
    ) {
      setActiveTab('dashboard');
    }
  };

  const handleDeleteUser = (id: string) => {
    const target = users.find((u) => u.id === id);
    setUsers((prev) => {
      const next = prev.filter((u) => u.id !== id);
      if (id === currentUserId) {
        const fallback =
          next.find((u) => u.role === 'ADMIN' && u.isActive !== false) ||
          next.find((u) => u.isActive !== false);
        if (fallback) setCurrentUserId(fallback.id);
      }
      return next;
    });
    if (target) {
      runCloudOp(
        deleteUserFromCloud(target),
        'Không thể xóa tài khoản trên đám mây.'
      );
    }
  };

  // Scoped datasets enforced by role
  const visibleBranches = branches.filter((b) => canAccessBranch(currentUser, b));
  const visibleBranchIds = new Set(visibleBranches.map((b) => b.id));
  const visibleMembers = isAdmin
    ? members
    : members.filter((m) => visibleBranchIds.has(m.branchId));
  const visibleMemberIds = new Set(visibleMembers.map((m) => m.id));
  const visibleFees = isAdmin
    ? fees
    : fees.filter((f) => visibleMemberIds.has(f.memberId));
  const visibleTransfers = isAdmin
    ? transfers
    : transfers.filter((t) => visibleMemberIds.has(t.memberId));
  const visibleEvaluations = isAdmin
    ? evaluations
    : evaluations.filter((e) => visibleMemberIds.has(e.memberId));

  const lockedOwnBranch = !isAdmin
    ? (currentUser.branchId
        ? visibleBranches.find((b) => b.id === currentUser.branchId)
        : undefined) || visibleBranches[0]
    : undefined;
  const scopedDashboardBranches = isAdmin
    ? visibleBranches
    : lockedOwnBranch
      ? [lockedOwnBranch]
      : [];
  const scopedDashboardBranchIds = new Set(
    scopedDashboardBranches.map((b) => b.id)
  );
  const scopedDashboardMembers = isAdmin
    ? visibleMembers
    : visibleMembers.filter((m) => scopedDashboardBranchIds.has(m.branchId));
  const scopedDashboardMemberIds = new Set(
    scopedDashboardMembers.map((m) => m.id)
  );
  const scopedDashboardFees = isAdmin
    ? visibleFees
    : visibleFees.filter((f) => scopedDashboardMemberIds.has(f.memberId));
  const scopedDashboardTransfers = isAdmin
    ? visibleTransfers
    : visibleTransfers.filter((t) => scopedDashboardMemberIds.has(t.memberId));
  const scopedDashboardEvaluations = isAdmin
    ? visibleEvaluations
    : visibleEvaluations.filter((e) => scopedDashboardMemberIds.has(e.memberId));

  const allNavItems = [
    { id: 'dashboard', name: 'Tổng quan', icon: Home, adminOnly: false },
    { id: 'branches', name: 'Danh sách Chi đoàn', icon: Home, adminOnly: true },
    { id: 'active-members', name: 'Danh sách đoàn viên', icon: UserCheck, adminOnly: false },
    { id: 'members', name: 'Hồ sơ Đoàn viên', icon: Users, adminOnly: true },
    { id: 'fees', name: 'Đoàn phí & Quỹ', icon: Coins, adminOnly: false },
    { id: 'transfers', name: 'Chuyển sinh hoạt', icon: ArrowLeftRight, adminOnly: false },
    { id: 'evaluations', name: 'Đánh giá xếp loại', icon: Award, adminOnly: false },
    { id: 'accounts', name: 'Quản lý tài khoản', icon: UserCog, adminOnly: true },
    { id: 'help', name: 'Hướng dẫn sử dụng', icon: HelpCircle, adminOnly: false },
  ];

  const navItems = isAdmin
    ? allNavItems
    : allNavItems.filter((item) => NON_ADMIN_ALLOWED_TABS.has(item.id));

  if (!authReady || isCheckingAccess || !firebaseUser || !cloudProfile?.authorized) {
    return (
      <LoginPage
        isLoadingAuth={!authReady || isCheckingAccess}
        unauthorizedEmail={
          authReady && !isCheckingAccess && firebaseUser && !cloudProfile?.authorized
            ? firebaseUser.email
            : null
        }
        authError={authError}
      />
    );
  }

  return (
    <div id="application-container" className="min-h-screen bg-slate-50 flex flex-col md:flex-row antialiased font-sans">
      {/* Side Navigation Bar */}
      <aside className={`bg-slate-900 text-slate-100 flex-shrink-0 w-full md:w-64 flex flex-col transition-all duration-300 z-30 ${isMobileMenuOpen ? 'block' : 'hidden md:flex'}`}>
        <div className="p-6 border-b border-slate-800 bg-slate-950/50 flex items-center gap-3">
          <img
            src={huyHieuDoanImg}
            alt="Huy hiệu Đoàn TNCS Hồ Chí Minh"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-full object-contain bg-white p-1 ring-2 ring-emerald-400/50 shadow-md flex-shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-extrabold text-white text-sm tracking-tight uppercase whitespace-nowrap">QUẢN LÝ ĐOÀN VIÊN</h1>
            <span className="text-[10px] text-emerald-300 block tracking-wider font-semibold uppercase whitespace-nowrap">Xã Trung Kênh</span>
          </div>
        </div>

        <nav className="p-4 space-y-1 flex-grow">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.id;
            return (
              <button
                id={`sidebar-tab-${item.id}`}
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full text-left py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-between transition-all group ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'}`} />
                  <span>{item.name}</span>
                </div>
                {isSelected && <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Workspace */}
      <main className="flex-grow flex flex-col min-w-0 bg-slate-50">
        <header className="md:hidden bg-slate-900 text-slate-100 p-4 flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={huyHieuDoanImg}
              alt="Huy hiệu Đoàn TNCS Hồ Chí Minh"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-contain bg-white p-0.5 ring-2 ring-white/40 shadow-sm flex-shrink-0"
            />
            <h1 className="font-bold text-[11px] sm:text-sm leading-tight whitespace-nowrap truncate">Hệ thống Quản lý Đoàn viên xã Trung Kênh</h1>
          </div>
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-1 text-slate-400 hover:text-slate-100"
          >
            <Menu className="w-6 h-6" />
          </button>
        </header>

        {/* Global Floating Header */}
        <div className="mx-4 mt-4 md:mx-8 md:mt-6 bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4 transition-all">
          <div className="text-left flex items-center space-x-3.5 min-w-0">
            <img
              src={huyHieuDoanImg}
              alt="Huy hiệu Đoàn TNCS Hồ Chí Minh"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-contain bg-white p-1 ring-2 ring-emerald-100 shadow-sm flex-shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-[11px] sm:text-sm lg:text-base font-extrabold text-slate-800 uppercase tracking-tight whitespace-nowrap">
                Hệ Thống Quản Lý Đoàn Viên Xã Trung Kênh
              </h1>
              <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">{navItems.find((t) => t.id === activeTab)?.name}</p>
            </div>
          </div>

          <div ref={accountMenuRef} className="relative self-start xl:self-center flex-shrink-0">
            <button
              type="button"
              onClick={() => setIsAccountMenuOpen((prev) => !prev)}
              aria-expanded={isAccountMenuOpen}
              aria-haspopup="menu"
              className={`flex items-center gap-2.5 bg-slate-50 hover:bg-slate-100 border rounded-xl px-3 py-2 transition-all cursor-pointer ${
                isAccountMenuOpen ? 'border-indigo-300 ring-2 ring-indigo-100 bg-white' : 'border-slate-200'
              }`}
            >
              <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg flex-shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0 pr-1">
                <span className="text-[8px] font-bold uppercase text-slate-400 block leading-tight">
                  {getRoleLabel(currentUser.role)} • {getUserScopeDescription(currentUser, branches)}
                </span>
                <span className="text-xs font-extrabold text-slate-800 block truncate max-w-[200px]">
                  {currentUser.fullName}
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform duration-200 flex-shrink-0 ${
                  isAccountMenuOpen ? 'rotate-180 text-indigo-600' : ''
                }`}
              />
            </button>

            {isAccountMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 xl:left-auto xl:right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 overflow-hidden"
              >
                <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70">
                  <p className="text-xs font-extrabold text-slate-800 truncate">{currentUser.fullName}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {firebaseUser.email || `@${currentUser.username}`}
                  </p>
                </div>

                <div className="p-1.5 space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      setIsSignatureModalOpen(true);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <PenTool className="w-4 h-4 text-indigo-600" />
                      <span>Thông tin ký</span>
                    </span>
                    {currentUser.signatureImage && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsAccountMenuOpen(false);
                        setIsStampModalOpen(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Stamp className="w-4 h-4 text-rose-600" />
                        <span>Thông tin dấu</span>
                      </span>
                      {currentUser.stampImage && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      )}
                    </button>
                  )}

                  {isCloudAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsAccountMenuOpen(false);
                        setIsBackupModalOpen(true);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Database className="w-4 h-4 text-emerald-600" />
                        <span>Sao lưu &amp; Khôi phục</span>
                      </span>
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-rose-50 text-rose-600 hover:text-rose-700 text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Thoát tài khoản</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {syncError && (
          <div className="mx-4 mt-3 md:mx-8 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{syncError}</span>
            </span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="text-[11px] font-bold underline cursor-pointer"
            >
              Ẩn
            </button>
          </div>
        )}

        <div className="px-4 py-4 md:px-8 md:py-6 flex-grow overflow-x-hidden">
          {activeTab === 'dashboard' && (
            <Dashboard
              members={scopedDashboardMembers}
              branches={scopedDashboardBranches}
              fees={scopedDashboardFees}
              transfers={scopedDashboardTransfers}
              evaluations={scopedDashboardEvaluations}
              currentUser={currentUser}
              onNavigateToTab={(tabId) => setActiveTab(tabId)}
            />
          )}

          {activeTab === 'active-members' && (
            <ActiveMembersList
              members={visibleMembers}
              branches={visibleBranches}
              fees={visibleFees}
              evaluations={visibleEvaluations}
              transfers={visibleTransfers}
              users={usersWithAssets}
              currentUser={currentUser}
              canViewProfile={isAdmin}
              canAdmit={!isAdmin}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onNavigateToTab={(tabId) => setActiveTab(tabId)}
            />
          )}

          {activeTab === 'members' && isAdmin && (
            <MemberManager
              members={visibleMembers}
              branches={visibleBranches}
              users={usersWithAssets}
              fees={visibleFees}
              evaluations={visibleEvaluations}
              currentUser={currentUser}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onDeleteMember={handleDeleteMember}
              onDeleteMembers={handleDeleteMembers}
            />
          )}

          {activeTab === 'branches' && isAdmin && (
            <BranchManager
              branches={visibleBranches}
              members={visibleMembers}
              currentUser={currentUser}
              onAddBranch={handleAddBranch}
              onUpdateBranch={handleUpdateBranch}
              onDeleteBranch={handleDeleteBranch}
            />
          )}

          {activeTab === 'fees' && (
            <FeeManager
              members={visibleMembers}
              branches={visibleBranches}
              fees={visibleFees}
              evaluations={visibleEvaluations}
              transfers={visibleTransfers}
              currentUser={currentUser}
              onToggleFeeStatus={handleToggleFeeStatus}
              onPayGroupFee={handlePayGroupFee}
            />
          )}

          {activeTab === 'transfers' && (
            <TransferManager
              transfers={visibleTransfers}
              members={visibleMembers}
              branches={visibleBranches}
              onAddTransfer={handleAddTransfer}
              onUpdateTransfer={handleUpdateTransfer}
              onDeleteTransfer={handleDeleteTransfer}
              onProcessTransfer={handleProcessTransfer}
            />
          )}

          {activeTab === 'evaluations' && (
            <EvaluationManager
              members={visibleMembers}
              branches={visibleBranches}
              evaluations={visibleEvaluations}
              fees={visibleFees}
              transfers={visibleTransfers}
              users={usersWithAssets}
              currentUser={currentUser}
              onUpsertEvaluation={handleUpsertEvaluation}
            />
          )}

          {activeTab === 'accounts' && isAdmin && (
            <AccountManager
              users={users}
              branches={branches}
              members={members}
              currentUser={currentUser}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              onSwitchUser={handleSwitchUser}
            />
          )}

          {activeTab === 'help' && <HelpManual />}

          <footer className="mt-auto px-4 py-6 md:px-8 bg-white border-t border-slate-200 text-center space-y-1">
            <p className="text-xs font-bold text-slate-700">
              Copyright © 2026. Nguyễn Văn Thiệp - Bí thư đoàn trường Tiểu học An Thịnh
            </p>
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              Hệ thống Quản lý Số hóa Đoàn viên xã Trung Kênh, Thành phố Bắc Ninh
            </p>
          </footer>
        </div>
      </main>

      {isSignatureModalOpen && (
        <SignatureModal
          user={currentUser}
          scopeDescription={getUserScopeDescription(currentUser, branches)}
          onClose={() => setIsSignatureModalOpen(false)}
          onSave={handleSaveSignature}
        />
      )}

      {isAdmin && isStampModalOpen && (
        <StampModal
          user={currentUser}
          scopeDescription={getUserScopeDescription(currentUser, branches)}
          onClose={() => setIsStampModalOpen(false)}
          onSave={handleSaveStamp}
        />
      )}

      {isCloudAdmin && isBackupModalOpen && (
        <DataBackupModal
          data={{
            branches,
            members,
            fees,
            transfers,
            evaluations,
            users,
          }}
          onClose={() => setIsBackupModalOpen(false)}
          onRestore={handleRestoreBackup}
        />
      )}
    </div>
  );
}
