// setup-admin.mjs — tạo/duy trì tài khoản quản trị CỐ ĐỊNH trên Firebase.
// Chạy trên máy của chủ hệ thống. KHÔNG đưa file này, khóa dịch vụ hay mật khẩu lên web.
// Chạy lại bao nhiêu lần cũng được: tài khoản có rồi thì cập nhật, chưa có thì tạo.
//
//   npm i firebase-admin
//   export GOOGLE_APPLICATION_CREDENTIALS=/duong-dan/service-account.json
//   export ADMIN_EMAIL="email-quan-tri@..."
//   read -rsp "Mật khẩu admin: " ADMIN_PASSWORD; export ADMIN_PASSWORD   # không lưu vào lịch sử lệnh
//   node setup-admin.mjs
//
// Đổi email: đặt ADMIN_EMAIL mới và OLD_ADMIN_EMAIL=email cũ (quyền của email cũ sẽ bị thu hồi).
// Đổi mật khẩu: đặt ADMIN_PASSWORD mới rồi chạy lại (mọi phiên đăng nhập cũ bị đăng xuất).
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const fail = (m) => { console.error('✗ ' + m); process.exit(1); };
const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
const oldEmail = (process.env.OLD_ADMIN_EMAIL || '').trim().toLowerCase();
const appId = process.env.APP_ID || 'tdtu-cs-portal';

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Thiếu hoặc sai ADMIN_EMAIL.');
if (password.length < 6) fail('Thiếu ADMIN_PASSWORD (tối thiểu 6 ký tự).');
if (password.length < 12 && !process.argv.includes('--allow-weak')) {
  fail('Mật khẩu quản trị dưới 12 ký tự là quá yếu cho tài khoản có toàn quyền. Dùng mật khẩu dài hơn, hoặc chạy lại với --allow-weak nếu vẫn chấp nhận rủi ro.');
}

initializeApp({ credential: applicationDefault() });
const auth = getAuth();
const db = getFirestore();
const adminDoc = (uid) => db.doc(`artifacts/${appId}/public/data/admins/${uid}`);

let user;
try {
  user = await auth.getUserByEmail(email);
  await auth.updateUser(user.uid, { password, emailVerified: true, disabled: false });
  await auth.revokeRefreshTokens(user.uid);
  console.log('✓ Đã cập nhật tài khoản quản trị hiện có.');
} catch (e) {
  if (e.code !== 'auth/user-not-found') throw e;
  user = await auth.createUser({ email, password, emailVerified: true, displayName: 'Quản trị viên' });
  console.log('✓ Đã tạo tài khoản quản trị mới.');
}
await auth.setCustomUserClaims(user.uid, { admin: true });
await adminDoc(user.uid).set({ role: 'admin', updatedAt: Date.now() });
console.log('✓ Đã cấp quyền admin (UID kết thúc …' + user.uid.slice(-4) + ').');

if (oldEmail && oldEmail !== email) {
  try {
    const old = await auth.getUserByEmail(oldEmail);
    await auth.setCustomUserClaims(old.uid, null);
    await adminDoc(old.uid).delete();
    await auth.revokeRefreshTokens(old.uid);
    console.log('✓ Đã thu hồi quyền admin của email cũ.');
  } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
}
console.log('Xong. Mật khẩu không được in ra hay lưu ở đâu cả.');
