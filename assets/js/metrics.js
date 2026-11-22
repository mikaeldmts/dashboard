// Métricas do painel admin: presença em tempo real e perguntas ao Overthinker.
import { getApps, initializeApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import {
  collection,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/10.7.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA0VoWMLTJIyI54Pj0P5T75gCH6KpgAcbk",
  authDomain: "mikaelfmts.firebaseapp.com",
  projectId: "mikaelfmts",
  storageBucket: "mikaelfmts.firebasestorage.app",
  messagingSenderId: "516762612351",
  appId: "1:516762612351:web:f8a0f229ffd5def8ec054a"
};

// Um visitante conta como online enquanto envia heartbeat dentro desta janela.
export const ONLINE_WINDOW_MS = 90_000;
export const ONLINE_WINDOW_LABEL = "ativos nos últimos 90s";

function getDb() {
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
  return getFirestore(app);
}

function toMs(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") {
    const ms = value.toDate().getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value.toMillis === "function") {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

export function subscribeOnlineUsers(onCount, onError) {
  try {
    const ref = collection(getDb(), "presence");
    return onSnapshot(
      ref,
      (snapshot) => {
        const now = Date.now();
        let online = 0;
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() || {};
          const lastSeenMs = toMs(data.ultimaAtividade);
          if (lastSeenMs !== null && now - lastSeenMs <= ONLINE_WINDOW_MS) {
            online += 1;
          }
        });
        onCount(online);
      },
      (error) => {
        if (typeof onError === "function") onError(error);
      }
    );
  } catch (error) {
    if (typeof onError === "function") onError(error);
    return () => {};
  }
}

export function subscribeOverthinkerQuestions(onQuestions, onError) {
  try {
    const ref = query(
      collection(getDb(), "overthinker_perguntas"),
      orderBy("criadoEm", "desc"),
      limit(50)
    );
    return onSnapshot(
      ref,
      (snapshot) => {
        const questions = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() || {};
          questions.push({
            id: docSnap.id,
            pergunta: String(data.pergunta || "").trim(),
            modo: data.modo === "world" ? "world" : "github",
            criadoEmMs: toMs(data.criadoEm)
          });
        });
        onQuestions(questions);
      },
      (error) => {
        if (typeof onError === "function") onError(error);
      }
    );
  } catch (error) {
    if (typeof onError === "function") onError(error);
    return () => {};
  }
}
