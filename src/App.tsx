import React, { useState, useEffect, useMemo, useRef } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  QueryConstraint,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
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
import {
  INITIAL_BRANCHES,
  INITIAL_MEMBERS,
  INITIAL_FEES,
  INITIAL_TRANSFERS,
  INITIAL_EVALUATIONS,
  INITIAL_USERS,
} from './data/initialData';
import {
  canAccessBranch,
  getRoleLabel,
  getUserScopeDescription,
  NON_ADMIN_ALLOWED_TABS,
} from './utils/permissions';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  CloudAuthProfile,
  deleteBranchFromCloud,
  deleteMemberFromCloud,
  deleteMembersBatchFromCloud,
  deleteTransferFromCloud,
  deleteUserFromCloud,
  resolveCloudAuthProfile,
  sanitizeId,
  saveBranchToCloud,
  saveEvaluationToCloud,
  saveFeesBatchToCloud,
  saveFeeToCloud,
  saveMemberToCloud,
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
  ChevronRight,
  ChevronDown,
  Menu,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  X,
} from 'lucide-react';
import huyHieuDoanImg from './assets/images/huy_hieu_doan.png';

function formatSyncErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Không đủ quyền thực hiện thao tác trên Firestore. Vui lòng kiểm tra phân quyền hoặc đăng nhập lại.';
  }
  if (raw.includes('resource-exhausted') || raw.includes('quota')) {
    return 'Hệ thống tạm đạt giới hạn lượt đọc/ghi Firestore trong ngày. Vui lòng thử lại sau.';
  }
  if (raw.includes('offline') || raw.includes('network')) {
    return 'Mất kết nối tới máy chủ Firebase. Dữ liệu chưa được lưu lên đám mây.';
  }
  return 'Không thể đồng bộ dữ liệu lên Firebase. Vui lòng kiểm tra mạng và thử lại.';
}

export default function App() {
  // Navigation tab
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isStampModalOpen, setIsStampModalOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  // Firebase Auth & Cloud authorization state
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [cloudAuth, setCloudAuth] = useState<CloudAuthProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [usersLoadedFromCloud, setUsersLoadedFromCloud] = useState<boolean>(false);
  const hasEnsuredAdminDocRef = useRef<boolean>(false);

  // Cloud-synced collections
  const [users, setUsers] = useState<SystemUser[]>(INITIAL_USERS);
  const [signingAssets, setSigningAssets] = useState<SigningAssetDoc[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>(INITIAL_USERS[0].id);

  const [branches, setBranches] = useState<ChiDoan[]>(INITIAL_BRANCHES);
  const [members, setMembers] = useState<DoanVien[]>(INITIAL_MEMBERS);
  const [fees, setFees] = useState<DoanPhi[]>(INITIAL_FEES);
  const [transfers, setTransfers] = useState<ChuyenSinhHoat[]>(INITIAL_TRANSFERS);
  const [evaluations, setEvaluations] = useState<DanhGiaXepLoai[]>(INITIAL_EVALUATIONS);

  const isCloudAdmin = Boolean(cloudAuth?.authorized && cloudAuth.isAdmin);

  // Merge non-PII signing assets (stamps & signatures) so officers can export PDFs/DOCX with Admin's stamp
  const usersWithAssets = useMemo<SystemUser[]>(() => {
    const adminStampAsset = signingAssets.find(
      (a) => a.assetType === 'stamp' && a.role === 'ADMIN'
    );
    const adminSigAsset = signingAssets.find(
      (a) => a.assetType === 'signature' && a.role === 'ADMIN'
    );

    const mapped = users.map((u) => {
      const userSig = signingAssets.find(
        (a) => a.assetType === 'signature' && a.userId === u.id
      );
      const userStamp =
        u.role === 'ADMIN'
          ? signingAssets.find((a) => a.assetType === 'stamp' && a.userId === u.id) ||
            adminStampAsset
          : undefined;
      return {
        ...u,
        signatureImage: u.signatureImage || userSig?.image,
        signatureName: u.signatureName || userSig?.signerName,
        signatureTitle: u.signatureTitle || userSig?.signerTitle,
        stampImage: u.role === 'ADMIN' ? u.stampImage || userStamp?.image : u.stampImage,
        stampLabel: u.role === 'ADMIN' ? u.stampLabel || userStamp?.label : u.stampLabel,
      };
    });

    // If an officer has no ADMIN user doc (due to PII isolation), expose a minimal non-PII placeholder carrying Admin's stamp/signature for PDF/DOCX exports
    if (!isCloudAdmin && !mapped.some((u) => u.role === 'ADMIN') && (adminStampAsset || adminSigAsset)) {
      mapped.push({
        id: adminStampAsset?.userId || adminSigAsset?.userId || 'u-1',
        username: 'admin',
        fullName: adminSigAsset?.signerName || 'BCH Đoàn xã',
        role: 'ADMIN',
        isActive: true,
        signatureImage: adminSigAsset?.image,
        signatureName: adminSigAsset?.signerName,
        signatureTitle: adminSigAsset?.signerTitle,
        stampImage: adminStampAsset?.image,
        stampLabel: adminStampAsset?.label,
      });
    }

    return mapped;
  }, [users, signingAssets, isCloudAdmin]);

  // Never fall back currentUser to a non-admin officer when signed in as Cloud Admin
  const currentUser: SystemUser = useMemo(() => {
    if (isCloudAdmin) {
      return (
        usersWithAssets.find((u) => u.id === currentUserId && u.isActive !== false) ||
        usersWithAssets.find((u) => u.id === 'u-1') ||
        usersWithAssets.find((u) => u.role === 'ADMIN' && u.isActive !== false) ||
        INITIAL_USERS[0]
      );
    }

    const officerProfile =
      (cloudAuth?.userId && usersWithAssets.find((u) => u.id === cloudAuth.userId)) ||
      usersWithAssets.find((u) => u.role !== 'ADMIN' && u.isActive !== false);

    if (officerProfile) return officerProfile;

    return {
      id: cloudAuth?.userId || 'officer',
      username: authUser?.email?.replace(/@qldv-trungkenh\.local$/i, '') || 'officer',
      fullName: 'Cán bộ chi đoàn',
      role: cloudAuth?.role || 'VILLAGE_OFFICER',
      scope: cloudAuth?.scope,
      branchId: cloudAuth?.branchId,
      isActive: true,
    };
  }, [isCloudAdmin, usersWithAssets, currentUserId, cloudAuth, authUser?.email]);

  const runCloudTask = (task: Promise<unknown>) => {
    task.catch((err) => {
      setSyncError(formatSyncErrorMessage(err));
    });
  };

  // Monitor Firebase Auth session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setAuthError(null);
      setSyncError(null);
      setUsersLoadedFromCloud(false);
      hasEnsuredAdminDocRef.current = false;

      if (!fbUser) {
        setAuthUser(null);
        setCloudAuth(null);
        setUsers(INITIAL_USERS);
        setSigningAssets([]);
        setBranches(INITIAL_BRANCHES);
        setMembers(INITIAL_MEMBERS);
        setFees(INITIAL_FEES);
        setTransfers(INITIAL_TRANSFERS);
        setEvaluations(INITIAL_EVALUATIONS);
        setCurrentUserId(INITIAL_USERS[0].id);
        setIsAuthLoading(false);
        return;
      }

      setIsAuthLoading(true);
      setAuthUser(fbUser);
      try {
        const profile = await resolveCloudAuthProfile(
          fbUser.uid,
          fbUser.email,
          fbUser.emailVerified
        );
        setCloudAuth(profile);
        if (profile.authorized) {
          setCurrentUserId(profile.isAdmin ? INITIAL_USERS[0].id : profile.userId || 'officer');
        }
      } catch (err) {
        setCloudAuth({ authorized: false, isAdmin: false, role: 'VILLAGE_OFFICER' });
        setAuthError(formatSyncErrorMessage(err));
      } finally {
        setIsAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Scoped real-time Firestore listeners
  useEffect(() => {
    if (!authUser || !cloudAuth?.authorized) return;

    const unsubscribers: Array<() => void> = [];
    const onListenerError = (path: string) => (err: unknown) => {
      setSyncError(formatSyncErrorMessage(err));
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Error surfaced inline via syncError banner
      }
    };

    const branchConstraints: QueryConstraint[] = [];
    const memberConstraints: QueryConstraint[] = [];

    if (!cloudAuth.isAdmin) {
      if (cloudAuth.branchId) {
        branchConstraints.push(where('id', '==', cloudAuth.branchId));
        memberConstraints.push(where('branchId', '==', cloudAuth.branchId));
      } else if (cloudAuth.scope) {
        branchConstraints.push(where('scope', '==', cloudAuth.scope));
        memberConstraints.push(where('branchScope', '==', cloudAuth.scope));
      } else {
        // Unscoped officer receives empty datasets instead of failing rules
        setBranches([]);
        setMembers([]);
        setFees([]);
        setTransfers([]);
        setEvaluations([]);
        return;
      }
    }

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'branches'), ...branchConstraints, limit(500)),
        (snap) => {
          setBranches(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChiDoan, 'id'>) })));
        },
        onListenerError('branches')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'members'), ...memberConstraints, limit(500)),
        (snap) => {
          setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DoanVien, 'id'>) })));
        },
        onListenerError('members')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'fees'), ...memberConstraints, limit(500)),
        (snap) => {
          setFees(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DoanPhi, 'id'>) })));
        },
        onListenerError('fees')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'transfers'), ...memberConstraints, limit(500)),
        (snap) => {
          setTransfers(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChuyenSinhHoat, 'id'>) }))
          );
        },
        onListenerError('transfers')
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'evaluations'), ...memberConstraints, limit(500)),
        (snap) => {
          setEvaluations(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DanhGiaXepLoai, 'id'>) }))
          );
        },
        onListenerError('evaluations')
      )
    );

    const userConstraints: QueryConstraint[] = cloudAuth.isAdmin
      ? [limit(200)]
      : cloudAuth.userId
        ? [where('id', '==', cloudAuth.userId), limit(10)]
        : [];

    if (userConstraints.length > 0) {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'users'), ...userConstraints),
          (snap) => {
            const loaded = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<SystemUser, 'id'>),
            }));
            if (cloudAuth.isAdmin) {
              // Always keep default primary Admin (u-1) present in state
              const hasPrimaryAdmin = loaded.some((u) => u.id === 'u-1');
              setUsers(hasPrimaryAdmin ? loaded : [INITIAL_USERS[0], ...loaded]);
              setUsersLoadedFromCloud(true);
            } else if (loaded.length > 0) {
              setUsers(loaded);
            }
          },
          onListenerError('users')
        )
      );
    }

    const assetConstraints: QueryConstraint[] = cloudAuth.isAdmin
      ? [limit(200)]
      : [where('assetType', 'in', ['stamp', 'signature']), limit(200)];

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'signingAssets'), ...assetConstraints),
        (snap) => {
          setSigningAssets(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SigningAssetDoc, 'id'>) }))
          );
        },
        onListenerError('signingAssets')
      )
    );

    // One-time load of shared review slip defaults cached safely for DOCX export
    getDoc(doc(db, 'settings', 'reviewSlipDefaults'))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const clean: Record<string, string> = {};
        for (const key of [
          'communeUnion',
          'residenceBranch',
          'location',
          'schoolName',
          'regulationIssuer',
          'communeConfirmTitle',
          'communeSecretary',
        ]) {
          if (typeof data[key] === 'string') clean[key] = data[key] as string;
        }
        try {
          localStorage.setItem('y_review_slip_defaults', JSON.stringify(clean));
        } catch {
          // Ignore storage quota or restricted mode errors
        }
      })
      .catch(() => {
        // Optional shared defaults; keep local defaults if unreadable
      });

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [authUser, cloudAuth]);

  // Persist default primary Admin doc (/users/u-1) once if absent in Firestore (outside onSnapshot)
  useEffect(() => {
    if (!isCloudAdmin || !usersLoadedFromCloud || hasEnsuredAdminDocRef.current) return;
    hasEnsuredAdminDocRef.current = true;
    getDoc(doc(db, 'users', 'u-1'))
      .then((snap) => {
        if (!snap.exists()) {
          return saveUserToCloud(INITIAL_USERS[0]);
        }
        return undefined;
      })
      .catch((err) => {
        setSyncError(formatSyncErrorMessage(err));
      });
  }, [isCloudAdmin, usersLoadedFromCloud]);

  useEffect(() => {
    if (currentUser.role !== 'ADMIN' && !NON_ADMIN_ALLOWED_TABS.has(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [currentUser.role, activeTab]);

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

  // Handler functions (optimistic UI + Firestore cloud sync)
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
    runCloudTask(saveMemberToCloud(entry, branches));
  };

  const handleUpdateMember = (updatedMember: DoanVien) => {
    setMembers((prev) => prev.map((m) => (m.id === updatedMember.id ? updatedMember : m)));
    runCloudTask(saveMemberToCloud(updatedMember, branches));
  };

  const handleDeleteMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
    runCloudTask(deleteMemberFromCloud(id));
  };

  const handleDeleteMembers = (ids: string[]) => {
    const idSet = new Set(ids);
    setMembers((prev) => prev.filter((m) => !idSet.has(m.id)));
    runCloudTask(deleteMembersBatchFromCloud(ids));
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
    runCloudTask(saveBranchToCloud(entry));
  };

  const handleUpdateBranch = (updatedBranch: ChiDoan) => {
    setBranches((prev) => prev.map((b) => (b.id === updatedBranch.id ? updatedBranch : b)));
    runCloudTask(saveBranchToCloud(updatedBranch));
  };

  const handleDeleteBranch = (id: string) => {
    const affectedMembers = members
      .filter((m) => m.branchId === id)
      .map((m) => ({ ...m, branchId: '' }));
    const nextBranches = branches.filter((b) => b.id !== id);
    setBranches(nextBranches);
    setMembers((prev) => prev.map((m) => (m.branchId === id ? { ...m, branchId: '' } : m)));
    runCloudTask(deleteBranchFromCloud(id));
    affectedMembers.forEach((m) => runCloudTask(saveMemberToCloud(m, nextBranches)));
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
    const todayStr = new Date().toISOString().split('T')[0];

    const record: DoanPhi = existingFee
      ? {
          ...existingFee,
          status: isPaid ? 'PAID' : 'UNPAID',
          payDate: isPaid ? todayStr : undefined,
        }
      : {
          id: `f-${Date.now()}-${sanitizeId(memberId)}`,
          memberId,
          year,
          month,
          amount: amount || 2000,
          status: isPaid ? 'PAID' : 'UNPAID',
          payDate: isPaid ? todayStr : undefined,
        };

    setFees((prev) =>
      existingFee
        ? prev.map((f) => (f.id === record.id ? record : f))
        : [...prev, record]
    );
    runCloudTask(saveFeeToCloud(record, members, branches));
  };

  const handlePayGroupFee = (
    memberIds: string[],
    year: number,
    month: number,
    amount: number
  ) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const updatedRecords: DoanPhi[] = [];
    const nextFees = [...fees];

    memberIds.forEach((memberId) => {
      const feeIndex = nextFees.findIndex(
        (f) => f.memberId === memberId && f.year === year && f.month === month
      );
      if (feeIndex > -1) {
        const updated: DoanPhi = {
          ...nextFees[feeIndex],
          status: 'PAID',
          payDate: todayStr,
        };
        nextFees[feeIndex] = updated;
        updatedRecords.push(updated);
      } else {
        const created: DoanPhi = {
          id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          memberId,
          year,
          month,
          amount,
          status: 'PAID',
          payDate: todayStr,
        };
        nextFees.push(created);
        updatedRecords.push(created);
      }
    });

    setFees(nextFees);
    if (updatedRecords.length > 0) {
      runCloudTask(saveFeesBatchToCloud(updatedRecords, members, branches));
    }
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
    runCloudTask(saveTransferToCloud(entry, members, branches));
  };

  const handleUpdateTransfer = (updated: ChuyenSinhHoat) => {
    const prevRecord = transfers.find((t) => t.id === updated.id);
    setTransfers((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    runCloudTask(saveTransferToCloud(updated, members, branches));

    if (
      updated.status === 'APPROVED' &&
      (!prevRecord ||
        prevRecord.status !== 'APPROVED' ||
        prevRecord.transferType !== updated.transferType ||
        prevRecord.memberId !== updated.memberId)
    ) {
      const targetMember = members.find((m) => m.id === updated.memberId);
      if (targetMember) {
        const updatedMember: DoanVien = {
          ...targetMember,
          status: updated.transferType === 'OUTGOING' ? 'TRANSFERRED' : 'ACTIVE',
        };
        setMembers((prev) =>
          prev.map((m) => (m.id === updatedMember.id ? updatedMember : m))
        );
        runCloudTask(saveMemberToCloud(updatedMember, branches));
      }
    }
  };

  const handleDeleteTransfer = (id: string) => {
    setTransfers((prev) => prev.filter((t) => t.id !== id));
    runCloudTask(deleteTransferFromCloud(id));
  };

  const handleProcessTransfer = (id: string, status: TransferStatus, note?: string) => {
    const transferRec = transfers.find((t) => t.id === id);
    if (!transferRec) return;

    const updatedTransfer: ChuyenSinhHoat = {
      ...transferRec,
      status,
      note: note || transferRec.note,
    };
    setTransfers((prev) => prev.map((t) => (t.id === id ? updatedTransfer : t)));
    runCloudTask(saveTransferToCloud(updatedTransfer, members, branches));

    if (status === 'APPROVED') {
      const targetMember = members.find((m) => m.id === transferRec.memberId);
      if (targetMember) {
        const updatedMember: DoanVien = {
          ...targetMember,
          status: transferRec.transferType === 'OUTGOING' ? 'TRANSFERRED' : 'ACTIVE',
        };
        setMembers((prev) =>
          prev.map((m) => (m.id === updatedMember.id ? updatedMember : m))
        );
        runCloudTask(saveMemberToCloud(updatedMember, branches));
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
    const record: DanhGiaXepLoai = existingEval
      ? {
          ...existingEval,
          rating,
          notes: notes !== undefined ? notes : existingEval.notes,
          reviewSlip: reviewSlip !== undefined ? reviewSlip : existingEval.reviewSlip,
        }
      : {
          id: `e-${Date.now()}-${sanitizeId(memberId)}`,
          memberId,
          year,
          rating,
          notes,
          reviewSlip,
        };

    setEvaluations((prev) =>
      existingEval
        ? prev.map((e) => (e.id === record.id ? record : e))
        : [...prev, record]
    );
    runCloudTask(saveEvaluationToCloud(record, members, branches));
  };

  const handleLogout = async () => {
    setIsMobileMenuOpen(false);
    setIsAccountMenuOpen(false);
    setIsSignatureModalOpen(false);
    setIsStampModalOpen(false);
    try {
      await signOut(auth);
    } catch (err) {
      setSyncError(formatSyncErrorMessage(err));
    }
  };

  const handleSaveSignature = (
    updates: Pick<SystemUser, 'signatureImage' | 'signatureTitle' | 'signatureName'>
  ) => {
    const updatedUser: SystemUser = { ...currentUser, ...updates };
    setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? updatedUser : u)));

    if (isCloudAdmin) {
      runCloudTask(saveUserToCloud(updatedUser, currentUser.username));
    } else {
      const sigPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.signatureTitle === 'string') {
        sigPatch.signatureTitle = updates.signatureTitle.slice(0, 160);
      }
      if (typeof updates.signatureName === 'string') {
        sigPatch.signatureName = updates.signatureName.slice(0, 160);
      }
      if (typeof updates.signatureImage === 'string' && updates.signatureImage.length <= 350000) {
        sigPatch.signatureImage = updates.signatureImage;
      }
      runCloudTask(updateDoc(doc(db, 'users', sanitizeId(currentUser.id)), sigPatch));
      runCloudTask(syncSigningAsset(updatedUser));
    }
  };

  const handleSaveStamp = (
    updates: Pick<SystemUser, 'stampImage' | 'stampLabel'>
  ) => {
    if (!isCloudAdmin) return;
    const updatedUser: SystemUser = { ...currentUser, ...updates };
    setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? updatedUser : u)));
    runCloudTask(saveUserToCloud(updatedUser, currentUser.username));
  };

  const handleSwitchUser = (targetUser: SystemUser) => {
    if (!isCloudAdmin || targetUser.isActive === false) return;
    setCurrentUserId(targetUser.id);
    if (targetUser.role !== 'ADMIN' && !NON_ADMIN_ALLOWED_TABS.has(activeTab)) {
      setActiveTab('dashboard');
    }
  };

  const handleReturnToAdmin = () => {
    const adminUser =
      usersWithAssets.find((u) => u.id === 'u-1') ||
      usersWithAssets.find((u) => u.role === 'ADMIN' && u.isActive !== false) ||
      INITIAL_USERS[0];
    setCurrentUserId(adminUser.id);
    setIsAccountMenuOpen(false);
    setActiveTab('dashboard');
  };

  const handleAddUser = (newUser: Omit<SystemUser, 'id'>) => {
    const id = `u-${Date.now()}`;
    const entry: SystemUser = {
      ...newUser,
      id,
      isActive: newUser.isActive !== false,
    };
    setUsers((prev) => [...prev, entry]);
    runCloudTask(saveUserToCloud(entry));
  };

  const handleUpdateUser = (updatedUser: SystemUser) => {
    const prevUser = users.find((u) => u.id === updatedUser.id);
    const safeUser: SystemUser =
      updatedUser.id === 'u-1'
        ? { ...updatedUser, username: 'admin', role: 'ADMIN', isActive: true }
        : updatedUser;

    setUsers((prev) => prev.map((u) => (u.id === safeUser.id ? safeUser : u)));
    runCloudTask(saveUserToCloud(safeUser, prevUser?.username, prevUser?.googleEmail));

    if (
      safeUser.id === currentUser.id &&
      safeUser.role !== 'ADMIN' &&
      !NON_ADMIN_ALLOWED_TABS.has(activeTab)
    ) {
      setActiveTab('dashboard');
    }
  };

  const handleDeleteUser = (id: string) => {
    if (id === 'u-1') {
      setSyncError('Không thể xóa tài khoản Admin gốc của hệ thống.');
      return;
    }
    const target = users.find((u) => u.id === id);
    setUsers((prev) => {
      const next = prev.filter((u) => u.id !== id);
      if (id === currentUserId) {
        const fallback =
          next.find((u) => u.id === 'u-1') ||
          next.find((u) => u.role === 'ADMIN' && u.isActive !== false) ||
          INITIAL_USERS[0];
        setCurrentUserId(fallback.id);
      }
      return next;
    });
    if (target) {
      runCloudTask(deleteUserFromCloud(target));
    }
  };

  const isAdmin = currentUser.role === 'ADMIN';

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

  // Strict single-branch scope for non-Admin Dashboard & statistics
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
  const scopedDashboardBranchIds = new Set(scopedDashboardBranches.map((b) => b.id));
  const scopedDashboardMembers = isAdmin
    ? visibleMembers
    : visibleMembers.filter((m) => scopedDashboardBranchIds.has(m.branchId));
  const scopedDashboardMemberIds = new Set(scopedDashboardMembers.map((m) => m.id));
  const scopedDashboardFees = isAdmin
    ? visibleFees
    : visibleFees.filter((f) => scopedDashboardMemberIds.has(f.memberId));
  const scopedDashboardTransfers = isAdmin
    ? visibleTransfers
    : visibleTransfers.filter((t) => scopedDashboardMemberIds.has(t.memberId));
  const scopedDashboardEvaluations = isAdmin
    ? visibleEvaluations
    : visibleEvaluations.filter((e) => scopedDashboardMemberIds.has(e.memberId));

  // Tab navigation config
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

  if (isAuthLoading) {
    return <LoginPage isLoadingAuth />;
  }

  if (!authUser) {
    return <LoginPage authError={authError} />;
  }

  if (!cloudAuth?.authorized) {
    return (
      <LoginPage
        unauthorizedEmail={authUser.email}
        authError={authError}
      />
    );
  }

  return (
    <div id="application-container" className="min-h-screen bg-slate-50 flex flex-col md:flex-row antialiased font-sans">
      {/* Side Navigation Bar */}
      <aside className={`bg-slate-900 text-slate-100 flex-shrink-0 w-full md:w-64 flex flex-col transition-all duration-300 z-30 ${isMobileMenuOpen ? 'block' : 'hidden md:flex'}`}>
        {/* Brand Banner */}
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

        {/* Sidebar Nav Items */}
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
        {/* Mobile Header Bar */}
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

        {/* Global Floating Header (Bento Styled) */}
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

          {/* Active Account Dropdown Menu */}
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
                  <p className="text-[11px] text-slate-500 truncate font-mono">@{currentUser.username}</p>
                </div>

                <div className="p-1.5 space-y-1">
                  {isCloudAdmin && !isAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleReturnToAdmin}
                      className="w-full px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Quay về tài khoản Admin</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      setIsSignatureModalOpen(true);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer"
                    title="Cập nhật chức danh ký và tải chữ ký (có xóa nền)"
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
                      title="Tải ảnh con dấu Đoàn xã (chỉ tài khoản Admin)"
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

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-rose-50 text-rose-600 hover:text-rose-700 text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer"
                    title="Đăng xuất về trang đăng nhập"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Thoát tài khoản</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Inline Cloud Sync Error Banner */}
        {syncError && (
          <div className="mx-4 mt-3 md:mx-8 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 text-rose-600" />
              <span>{syncError}</span>
            </span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="p-1 text-rose-500 hover:text-rose-800 cursor-pointer"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Actual Dynamic Tab Panel Component Workspace wrapper */}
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
              users={usersWithAssets}
              branches={branches}
              members={members}
              currentUser={currentUser}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              onSwitchUser={handleSwitchUser}
            />
          )}

          {activeTab === 'help' && (
            <HelpManual />
          )}

          {/* Author / System Copyright Footer */}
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

      {/* Signature & Signing Info Modal */}
      {isSignatureModalOpen && (
        <SignatureModal
          user={currentUser}
          scopeDescription={getUserScopeDescription(currentUser, branches)}
          onClose={() => setIsSignatureModalOpen(false)}
          onSave={handleSaveSignature}
        />
      )}

      {/* Official Stamp Modal (Admin only) */}
      {isAdmin && isStampModalOpen && (
        <StampModal
          user={currentUser}
          scopeDescription={getUserScopeDescription(currentUser, branches)}
          onClose={() => setIsStampModalOpen(false)}
          onSave={handleSaveStamp}
        />
      )}
    </div>
  );
}
