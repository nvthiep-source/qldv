import { deleteApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { AUTH_EMAIL_DOMAIN, auth, firebaseConfig } from '../firebase';

const SECONDARY_APP_NAME = 'user-provisioning-worker';

export function usernameToAuthEmail(username: string): string {
  const clean = username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  return `${clean}@${AUTH_EMAIL_DOMAIN}`;
}

export function deriveAuthPassword(rawPassword: string): string {
  // Firebase Auth requires at least 6 characters.
  // Deterministically pad shorter passwords (like default "admin") so they satisfy the policy.
  return rawPassword.length < 6 ? `${rawPassword}#qldv26` : rawPassword;
}

export function mapAuthErrorToVietnamese(code: string): string {
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Chưa bật đăng nhập "Email/Password" trong Firebase Console (Authentication → Sign-in method → Email/Password). Vui lòng bật tính năng này rồi thử lại.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Tài khoản hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.';
    case 'auth/too-many-requests':
      return 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
    case 'auth/network-request-failed':
      return 'Không thể kết nối máy chủ Firebase. Vui lòng kiểm tra mạng Internet.';
    case 'auth/email-already-in-use':
      return 'Tên đăng nhập này đã tồn tại trên hệ thống Firebase Auth.';
    case 'auth/weak-password':
      return 'Mật khẩu quá ngắn. Vui lòng dùng mật khẩu tối thiểu 6 ký tự.';
    case 'auth/requires-recent-login':
      return 'Vì lý do bảo mật, vui lòng đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.';
    default:
      return 'Không thể xác thực tài khoản lúc này. Vui lòng thử lại.';
  }
}

/**
 * Provision an officer account in Firebase Auth using a secondary Firebase App instance
 * so the currently logged-in Admin session is never interrupted or logged out.
 */
export async function provisionOfficerAuthAccount(
  username: string,
  rawPassword: string
): Promise<{ ok: true } | { ok: false; message: string; alreadyExists?: boolean }> {
  const email = usernameToAuthEmail(username);
  const password = deriveAuthPassword(rawPassword);

  const existing = getApps().find((a) => a.name === SECONDARY_APP_NAME);
  if (existing) {
    await deleteApp(existing).catch(() => {});
  }

  const secondaryApp = initializeApp(firebaseConfig, SECONDARY_APP_NAME);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    await createUserWithEmailAndPassword(secondaryAuth, email, password);
    await signOut(secondaryAuth).catch(() => {});
    return { ok: true };
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      return {
        ok: false,
        alreadyExists: true,
        message: mapAuthErrorToVietnamese(code),
      };
    }
    return {
      ok: false,
      message: mapAuthErrorToVietnamese(code),
    };
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}

/**
 * Update the password of the currently signed-in Firebase Auth user.
 */
export async function updateCurrentAuthPassword(
  rawNewPassword: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!auth.currentUser) {
    return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
  }
  try {
    await updatePassword(auth.currentUser, deriveAuthPassword(rawNewPassword));
    return { ok: true };
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    return {
      ok: false,
      message: mapAuthErrorToVietnamese(code),
    };
  }
}
