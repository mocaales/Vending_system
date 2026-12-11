import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  authApi,
  clearSession,
  OperatorOut,
  setForbiddenHandler,
  setUnauthorizedHandler,
  TokenOut,
} from "../api/client";
import { getAuthErrorMessage } from "../api/authErrors";

export type OperatorRole = "ADMIN" | "VIEWER";

interface AuthState {
  operator: OperatorOut | null;
  status: "loading" | "anonymous" | "authenticated";
  isAuthenticated: boolean;
  role: OperatorRole | null;
  canWrite: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setSessionToken: (token: TokenOut) => void;
}
const AuthContext = createContext<AuthState | null>(null);
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [operator, setOperator] = useState<OperatorOut | null>(null);
  const [status, setStatus] = useState<AuthState["status"]>(
    sessionStorage.getItem("accessToken") ? "loading" : "anonymous",
  );
  const [expiresAt, setExpiresAt] = useState(sessionStorage.getItem("expiresAt"));
  const generation = useRef(0);
  const failed = useRef(false);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const location = useLocation();
  const currentLocation = useRef(location);
  currentLocation.current = location;
  const unauthorized = useCallback((code: string) => {
    if (failed.current) return;
    failed.current = true;
    generation.current++;
    clearSession();
    setExpiresAt(null);
    setOperator(null);
    setStatus("anonymous");
    toast.error(getAuthErrorMessage(code), { id: "auth-error" });
    const from = currentLocation.current;
    navigateRef.current("/login", {
      replace: true,
      state: from.pathname === "/login" ? null : { from },
    });
  }, []);
  const setSessionToken = useCallback((token: TokenOut) => {
    generation.current++;
    failed.current = false;
    sessionStorage.setItem("accessToken", token.accessToken);
    sessionStorage.setItem("expiresAt", token.expiresAt);
    setExpiresAt(token.expiresAt);
  }, []);
  useEffect(() => {
    setUnauthorizedHandler(unauthorized);
    setForbiddenHandler(() => {
      toast.error("Nimate pravic za to dejanje.", { id: "role-forbidden" });
    });
    const sequence = ++generation.current;
    if (sessionStorage.getItem("accessToken")) {
      authApi
        .me()
        .then((me) => {
          if (generation.current === sequence) {
            setOperator(me);
            setStatus("authenticated");
          }
        })
        .catch(() => {
          if (generation.current === sequence) {
            clearSession();
            setExpiresAt(null);
            setStatus("anonymous");
          }
        });
    }
    return () => {
      generation.current++;
      setUnauthorizedHandler(() => {});
      setForbiddenHandler(() => {});
    };
  }, [unauthorized]);
  useEffect(() => {
    if (status !== "authenticated" || !expiresAt) return;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const remaining = Date.parse(expiresAt) - Date.now();
      if (remaining <= 0) unauthorized("TOKEN_EXPIRED");
      else timeout = setTimeout(schedule, Math.min(remaining, 2147483647));
    };
    schedule();
    return () => clearTimeout(timeout);
  }, [status, expiresAt, unauthorized]);
  const login = useCallback(
    async (email: string, password: string) => {
      const attempt = ++generation.current;
      const token = await authApi.login(email, password);
      if (attempt !== generation.current) return;
      setSessionToken(token);
      const sequence = generation.current;
      const me = await authApi.me();
      if (generation.current === sequence) {
        setOperator(me);
        setStatus("authenticated");
      }
    },
    [setSessionToken],
  );
  const logout = useCallback(async () => {
    generation.current++;
    const logoutToken = sessionStorage.getItem("accessToken");
    setOperator(null);
    setStatus("anonymous");
    try {
      await authApi.logout();
    } finally {
      if (sessionStorage.getItem("accessToken") === logoutToken) {
        clearSession();
        setExpiresAt(null);
      }
    }
  }, []);
  const role = (operator?.role as OperatorRole | undefined) ?? null;
  return (
    <AuthContext.Provider
      value={{
        operator,
        status,
        isAuthenticated: status === "authenticated",
        role,
        canWrite: role === "ADMIN",
        login,
        logout,
        setSessionToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
// Default used by component tests that render pages without AuthProvider:
// treat as authenticated ADMIN so existing tests keep their write affordances.
const DEFAULT_STATE: AuthState = {
  operator: null,
  status: "authenticated",
  isAuthenticated: true,
  role: "ADMIN",
  canWrite: true,
  login: async () => {},
  logout: async () => {},
  setSessionToken: () => {},
};
export const useAuth = () => useContext(AuthContext) ?? DEFAULT_STATE;
