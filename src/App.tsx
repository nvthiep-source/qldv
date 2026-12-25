import React, { useState, useEffect, useRef } from 'react';
import { ChiDoan, DoanVien, DoanPhi, ChuyenSinhHoat, DanhGiaXepLoai, SystemUser, RatingType, TransferStatus, FeeStatus } from './types';
import { 
  INITIAL_BRANCHES, 
  INITIAL_MEMBERS, 
  INITIAL_FEES, 
  INITIAL_TRANSFERS, 
  INITIAL_EVALUATIONS, 
  INITIAL_USERS 
} from './data/initialData';
import {
  canAccessBranch,
  getRoleLabel,
  getUserScopeDescription,
  NON_ADMIN_ALLOWED_TABS,
} from './utils/permissions';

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
  Users, UserCheck, UserCog, Home, Coins, ArrowLeftRight, Award, 
  HelpCircle, Shield, LogOut, PenTool, Stamp, ChevronRight, ChevronDown, Menu, CheckCircle2
} from 'lucide-react';

const CLEAN_BLANK_VERSION_KEY = 'y_clean_blank_v1';

function ensureCleanBlankState() {
  try {
    if (localStorage.getItem(CLEAN_BLANK_VERSION_KEY) !== 'true') {
      localStorage.removeItem('y_branches');
      localStorage.removeItem('y_members');
      localStorage.removeItem('y_fees');
      localStorage.removeItem('y_transfers');
      localStorage.removeItem('y_evaluations');
      localStorage.removeItem('y_users');
      localStorage.removeItem('y_current_user_id');
      localStorage.removeItem('y_is_logged_in');
      localStorage.setItem(CLEAN_BLANK_VERSION_KEY, 'true');
    }
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
}

export default function App() {
  // Wipe legacy sample data from localStorage once so the app starts blank
  ensureCleanBlankState();

  // Navigation tab
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [isStampModalOpen, setIsStampModalOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('y_is_logged_in') === 'true';
  });

  // Managed user accounts persisted in localStorage
  const [users, setUsers] = useState<SystemUser[]>(() => {
    const saved = localStorage.getItem('y_users');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((u: SystemUser) =>
            u.id === 'u-1' &&
            u.username?.trim().toLowerCase() === 'admin' &&
            u.fullName?.trim() === 'Nguyễn Văn Thiệp'
              ? { ...u, fullName: 'Admin' }
              : u
          );
        }
      } catch {
        // Fallback to initial users on malformed storage
      }
    }
    return INITIAL_USERS;
  });

  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    return localStorage.getItem('y_current_user_id') || INITIAL_USERS[0].id;
  });

  const currentUser =
    users.find((u) => u.id === currentUserId && u.isActive !== false) ||
    users.find((u) => u.role === 'ADMIN' && u.isActive !== false) ||
    users.find((u) => u.isActive !== false) ||
    INITIAL_USERS[0];

  // Main databases managed via state
  const [branches, setBranches] = useState<ChiDoan[]>(() => {
    const saved = localStorage.getItem('y_branches');
    return saved ? JSON.parse(saved) : INITIAL_BRANCHES;
  });

  const [members, setMembers] = useState<DoanVien[]>(() => {
    const saved = localStorage.getItem('y_members');
    return saved ? JSON.parse(saved) : INITIAL_MEMBERS;
  });

  const [fees, setFees] = useState<DoanPhi[]>(() => {
    const saved = localStorage.getItem('y_fees');
    return saved ? JSON.parse(saved) : INITIAL_FEES;
  });

  const [transfers, setTransfers] = useState<ChuyenSinhHoat[]>(() => {
    const saved = localStorage.getItem('y_transfers');
    return saved ? JSON.parse(saved) : INITIAL_TRANSFERS;
  });

  const [evaluations, setEvaluations] = useState<DanhGiaXepLoai[]>(() => {
    const saved = localStorage.getItem('y_evaluations');
    return saved ? JSON.parse(saved) : INITIAL_EVALUATIONS;
  });

  // Save changes to localStorage on state mutations
  useEffect(() => {
    localStorage.setItem('y_branches', JSON.stringify(branches));
  }, [branches]);

  useEffect(() => {
    localStorage.setItem('y_members', JSON.stringify(members));
  }, [members]);

  useEffect(() => {
    localStorage.setItem('y_fees', JSON.stringify(fees));
  }, [fees]);

  useEffect(() => {
    localStorage.setItem('y_transfers', JSON.stringify(transfers));
  }, [transfers]);

  useEffect(() => {
    localStorage.setItem('y_evaluations', JSON.stringify(evaluations));
  }, [evaluations]);

  useEffect(() => {
    localStorage.setItem('y_users', JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    localStorage.setItem('y_current_user_id', currentUser.id);
  }, [currentUser.id]);

  useEffect(() => {
    localStorage.setItem('y_is_logged_in', String(isAuthenticated));
  }, [isAuthenticated]);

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

  // Handler functions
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
  };

  const handleUpdateMember = (updatedMember: DoanVien) => {
    setMembers((prev) => prev.map((m) => (m.id === updatedMember.id ? updatedMember : m)));
  };

  const handleDeleteMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
  };

  const handleDeleteMembers = (ids: string[]) => {
    const idSet = new Set(ids);
    setMembers((prev) => prev.filter((m) => !idSet.has(m.id)));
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
  };

  const handleUpdateBranch = (updatedBranch: ChiDoan) => {
    setBranches((prev) => prev.map((b) => (b.id === updatedBranch.id ? updatedBranch : b)));
  };

  const handleDeleteBranch = (id: string) => {
    setBranches((prev) => prev.filter((b) => b.id !== id));
    // Set members belonging to this branch to empty branch
    setMembers((prev) => prev.map((m) => m.branchId === id ? { ...m, branchId: '' } : m));
  };

  const handleToggleFeeStatus = (
    memberId: string, 
    year: number, 
    month: number, 
    isPaid: boolean, 
    amount?: number
  ) => {
    const feeIndex = fees.findIndex(
      (f) => f.memberId === memberId && f.year === year && f.month === month
    );

    if (feeIndex > -1) {
      // Modify existing
      setFees((prev) => {
        const copy = [...prev];
        copy[feeIndex] = {
          ...copy[feeIndex],
          status: isPaid ? 'PAID' : 'UNPAID',
          payDate: isPaid ? new Date().toISOString().split('T')[0] : undefined,
        };
        return copy;
      });
    } else {
      // Create new fee record
      const id = `f-${Date.now()}-${memberId}`;
      const newRecord: DoanPhi = {
        id,
        memberId,
        year,
        month,
        amount: amount || 2000,
        status: isPaid ? 'PAID' : 'UNPAID',
        payDate: isPaid ? new Date().toISOString().split('T')[0] : undefined,
      };
      setFees((prev) => [...prev, newRecord]);
    }
  };

  const handlePayGroupFee = (memberIds: string[], year: number, month: number, amount: number) => {
    setFees((prev) => {
      let updatedFees = [...prev];
      memberIds.forEach((memberId) => {
        const feeIndex = updatedFees.findIndex(
          (f) => f.memberId === memberId && f.year === year && f.month === month
        );

        if (feeIndex > -1) {
          updatedFees[feeIndex] = {
            ...updatedFees[feeIndex],
            status: 'PAID',
            payDate: new Date().toISOString().split('T')[0],
          };
        } else {
          updatedFees.push({
            id: `f-${Math.random().toString(36).substr(2, 9)}`,
            memberId,
            year,
            month,
            amount,
            status: 'PAID',
            payDate: new Date().toISOString().split('T')[0],
          });
        }
      });
      return updatedFees;
    });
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
  };

  const handleUpdateTransfer = (updated: ChuyenSinhHoat) => {
    const prevRecord = transfers.find((t) => t.id === updated.id);
    setTransfers((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));

    // Sync member status when transitioning into APPROVED or changing type while APPROVED
    if (
      updated.status === 'APPROVED' &&
      (!prevRecord ||
        prevRecord.status !== 'APPROVED' ||
        prevRecord.transferType !== updated.transferType ||
        prevRecord.memberId !== updated.memberId)
    ) {
      const isOutgoing = updated.transferType === 'OUTGOING';
      setMembers((prev) =>
        prev.map((m) =>
          m.id === updated.memberId
            ? { ...m, status: isOutgoing ? 'TRANSFERRED' : 'ACTIVE' }
            : m
        )
      );
    }
  };

  const handleDeleteTransfer = (id: string) => {
    setTransfers((prev) => prev.filter((t) => t.id !== id));
  };

  const handleProcessTransfer = (id: string, status: TransferStatus, note?: string) => {
    setTransfers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status, note: note || t.note } : t))
    );

    // If approved, update member status automatically
    const transferRec = transfers.find((t) => t.id === id);
    if (transferRec && status === 'APPROVED') {
      const isOutgoing = transferRec.transferType === 'OUTGOING';
      setMembers((prev) =>
        prev.map((m) =>
          m.id === transferRec.memberId
            ? { ...m, status: isOutgoing ? 'TRANSFERRED' : 'ACTIVE' }
            : m
        )
      );
    }
  };

  const handleUpsertEvaluation = (
    memberId: string,
    year: number,
    rating: RatingType,
    notes?: string,
    reviewSlip?: DanhGiaXepLoai['reviewSlip']
  ) => {
    const evalIndex = evaluations.findIndex((e) => e.memberId === memberId && e.year === year);

    if (evalIndex > -1) {
      setEvaluations((prev) => {
        const copy = [...prev];
        copy[evalIndex] = {
          ...copy[evalIndex],
          rating,
          notes: notes !== undefined ? notes : copy[evalIndex].notes,
          reviewSlip: reviewSlip !== undefined ? reviewSlip : copy[evalIndex].reviewSlip,
        };
        return copy;
      });
    } else {
      const id = `e-${Date.now()}-${memberId}`;
      const newRecord: DanhGiaXepLoai = {
        id,
        memberId,
        year,
        rating,
        notes,
        reviewSlip,
      };
      setEvaluations((prev) => [...prev, newRecord]);
    }
  };

  const handleLoginSuccess = (user: SystemUser) => {
    setCurrentUserId(user.id);
    setIsAuthenticated(true);
    setIsMobileMenuOpen(false);
    setIsAccountMenuOpen(false);
    setActiveTab('dashboard');
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setIsMobileMenuOpen(false);
    setIsAccountMenuOpen(false);
    setIsSignatureModalOpen(false);
    setIsStampModalOpen(false);
  };

  const handleSaveSignature = (
    updates: Pick<SystemUser, 'signatureImage' | 'signatureTitle' | 'signatureName'>
  ) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, ...updates } : u))
    );
  };

  const handleSaveStamp = (
    updates: Pick<SystemUser, 'stampImage' | 'stampLabel'>
  ) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, ...updates } : u))
    );
  };

  const handleSwitchUser = (targetUser: SystemUser) => {
    if (targetUser.isActive === false) return;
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
  };

  const handleUpdateUser = (updatedUser: SystemUser) => {
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    if (
      updatedUser.id === currentUser.id &&
      updatedUser.role !== 'ADMIN' &&
      !NON_ADMIN_ALLOWED_TABS.has(activeTab)
    ) {
      setActiveTab('dashboard');
    }
  };

  const handleDeleteUser = (id: string) => {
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
  };

  const isAdmin = currentUser.role === 'ADMIN';

  // Scoped datasets enforced by role: Admin (full), Bí thư đoàn trường (school branches), Bí thư thôn (village branches)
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

  // Strict single-branch scope for non-Admin Dashboard & statistics (never aggregates other branches)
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

  if (!isAuthenticated) {
    return (
      <LoginPage
        users={users}
        branches={branches}
        onLoginSuccess={handleLoginSuccess}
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
            src="/assets/aistudio/Huy_Hi_u__o_n_6acb5527.png"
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
              src="/assets/aistudio/Huy_Hi_u__o_n_6acb5527.png"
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
          {/* Breadcrumb or Active category */}
          <div className="text-left flex items-center space-x-3.5 min-w-0">
            <img
              src="/assets/aistudio/Huy_Hi_u__o_n_6acb5527.png"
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
                  <p className="text-[11px] text-slate-500 truncate">@{currentUser.username}</p>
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
              users={users}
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
              users={users}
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
              users={users}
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
