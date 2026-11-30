// 학교 Google 계정(mg학번@gvcs-mg.org) 로그인.
// 학년·반·이름·학번은 서버(Worker)가 로그인 토큰을 확인한 뒤 명단에서 찾아 줍니다. 여기서의 메일 검사는 안내용입니다.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const EMAIL_RE = /^mg\d{9}@gvcs-mg\.org$/i;

const auth = getAuth(initializeApp(firebaseConfig));
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ hd: "gvcs-mg.org", prompt: "select_account" });

const btn = document.getElementById("loginBtn");
const err = document.getElementById("lockMsg");

window.getIdToken = () => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(null));
window.logout = () => signOut(auth).then(() => location.reload());

onAuthStateChanged(auth, async (user) => {
  btn.disabled = false;
  if (!user) return;
  if (!EMAIL_RE.test(user.email || "")) {
    err.textContent =
      `학생 학교 계정(mg학번@gvcs-mg.org)으로 로그인해 주세요. (현재: ${user.email})\n` +
      `Please sign in with your student school account (mg…@gvcs-mg.org).`;
    await signOut(auth);
    return;
  }
  btn.disabled = true;
  // 명단에 없거나 확인에 실패하면 로그아웃해 두어, 다른 계정으로 다시 로그인할 수 있게 합니다.
  if (!(await window.onSignedIn())) {
    await signOut(auth);
    btn.disabled = false;
  }
});

btn.addEventListener("click", async () => {
  err.textContent = "";
  btn.disabled = true;
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    console.error(e);
    if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
      err.textContent =
        e.code === "auth/unauthorized-domain"
          ? "이 사이트 주소가 Firebase 로그인에 등록되지 않았습니다. 선생님께 알려 주세요.\nThis site is not authorized for sign-in yet."
          : e.code === "auth/popup-blocked"
          ? "로그인 창이 차단되었습니다. 팝업을 허용하거나, 카카오톡 등 앱 안 브라우저라면 Chrome·Safari에서 열어 주세요.\nThe sign-in popup was blocked. Allow popups, or open this page in Chrome or Safari."
          :"로그인에 실패했습니다. 다시 시도해 주세요.\nSign-in failed. Please try again.";
    }
    btn.disabled = false;
  }
});
