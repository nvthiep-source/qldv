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
  return rawPassword.length < 6 ? `${rawPassword}#qldv26` : rawPassword;
}

export function mapAuthErrorToVietnamese(code: string): string {
  const currentHost =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Chưa bật đăng nhập "Email/Password" trên Firebase Console. Bạn có thể bấm "Đăng nhập bằng Google" phía dưới để vào ngay, hoặc bật Email/Password trong Firebase Console để dùng tài khoản admin / admin.';
    case 'auth/unauthorized-domain':
      return currentHost
        ? `Tên miền "${currentHost}" chưa được thêm vào Authorized domains trong Firebase Console (Authentication → Settings → Authorized domains).`
        : 'Tên miền hiện tại chưa được cấp phép trong Firebase Console (Authentication → Settings → Authorized domains).';
    case 'auth/popup-closed-by-user':
      return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đang chặn cửa sổ bật lên (pop-up). Vui lòng cho phép pop-up rồi bấm lại.';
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

export async function provisionOfficerAuthAccount(
  username: string,
  rawPassword: string
): Promise<
  | { ok: true }
  | { ok: false; message: string; alreadyExists?: boolean; code?: string }
> {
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
        code,
        message: mapAuthErrorToVietnamese(code),
      };
    }
    return {
      ok: false,
      code,
      message: mapAuthErrorToVietnamese(code),
    };
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}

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
