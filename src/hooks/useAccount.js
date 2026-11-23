import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, onAuthChange } from "../lib/authClient.js";

/**
 * Estado da conta do assinante: sessão Firebase + perfil/entitlement do backend.
 * authStatus: "loading" | "signedOut" | "ready" | "error"
 */
export function useAccount() {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [account, setAccount] = useState(null);
  const [authStatus, setAuthStatus] = useState("loading");
  const [accountError, setAccountError] = useState("");
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async (user, { forceToken = false } = {}) => {
    if (!user) return null;
    try {
      const token = await user.getIdToken(forceToken);
      const data = await apiRequest("/api/account?action=me", { token });
      if (!mountedRef.current) return null;
      setAccount(data);
      setAccountError("");
      setAuthStatus("ready");
      return data;
    } catch (error) {
      if (!mountedRef.current) return null;
      setAccountError(error?.message || "Não foi possível carregar sua conta.");
      setAuthStatus("error");
      return null;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthChange((user) => {
      if (!mountedRef.current) return;
      setFirebaseUser(user);
      if (!user) {
        setAccount(null);
        setAccountError("");
        setAuthStatus("signedOut");
        return;
      }
      load(user);
    });
    return () => unsubscribe();
  }, [load]);

  const refresh = useCallback(async () => {
    if (!firebaseUser) return null;
    return load(firebaseUser, { forceToken: true });
  }, [firebaseUser, load]);

  const isPremium = Boolean(account?.entitlement?.active);
  const isAdmin = Boolean(account?.isAdmin);

  return {
    firebaseUser,
    account,
    authStatus,
    accountError,
    isPremium,
    isAdmin,
    refresh
  };
}
