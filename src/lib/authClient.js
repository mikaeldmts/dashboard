// Autenticação dos assinantes no cliente. O painel admin continua usando o
// mesmo projeto Firebase (assets/js/auth.js); aqui usamos o SDK npm.
import { getApps, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile
} from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyA0VoWMLTJIyI54Pj0P5T75gCH6KpgAcbk",
  authDomain: "mikaelfmts.firebaseapp.com",
  projectId: "mikaelfmts",
  storageBucket: "mikaelfmts.appspot.com",
  messagingSenderId: "516762612351",
  appId: "1:516762612351:web:f8a0f229ffd5def8ec054a"
};

export const auth = getAuth(getApps().length ? getApps()[0] : initializeApp(firebaseConfig));

export function onAuthChange(handler) {
  return onIdTokenChanged(auth, handler);
}

export async function currentToken(forceRefresh = false) {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export async function signUpWithEmail(email, password, displayName) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  const name = String(displayName || "").trim();
  if (name) {
    try {
      await updateProfile(credential.user, { displayName: name.slice(0, 80) });
      await credential.user.getIdToken(true);
    } catch {
      // Nome é opcional: a conta já foi criada.
    }
  }
  return credential.user;
}

export function signInWithEmail(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function signOutUser() {
  return firebaseSignOut(auth);
}

export function sendPasswordReset(email) {
  return sendPasswordResetEmail(auth, email);
}

export async function apiRequest(path, { method = "GET", body, token } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const bearer = token === undefined ? await currentToken() : token;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error || `Falha na requisição (${response.status})`);
    error.status = response.status;
    error.code = data?.code || null;
    throw error;
  }
  return data;
}

const AUTH_MESSAGES = {
  "auth/invalid-email": "E-mail inválido.",
  "auth/missing-password": "Informe uma senha.",
  "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
  "auth/email-already-in-use": "Este e-mail já tem conta. Faça login.",
  "auth/user-not-found": "Não encontramos uma conta com este e-mail.",
  "auth/wrong-password": "Senha incorreta.",
  "auth/invalid-credential": "E-mail ou senha incorretos.",
  "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos.",
  "auth/user-disabled": "Esta conta foi desativada.",
  "auth/network-request-failed": "Sem conexão com o serviço de autenticação.",
  "auth/operation-not-allowed":
    "Login por e-mail ainda não está habilitado no Firebase. Fale com o administrador.",
  "auth/unauthorized-domain":
    "Este domínio ainda não está autorizado no Firebase Authentication.",
  "auth/popup-closed-by-user": "Operação cancelada."
};

export function authErrorMessage(error) {
  const code = String(error?.code || "");
  if (AUTH_MESSAGES[code]) return AUTH_MESSAGES[code];
  if (error?.message && !error.message.includes("Firebase")) return error.message;
  return "Não foi possível concluir a autenticação agora.";
}
