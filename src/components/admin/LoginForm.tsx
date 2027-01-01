import { useEffect, useRef, useState } from "react";
import { AdminApiError } from "../../lib/admin/apiClient.ts";
import Button from "./ui/Button.tsx";
import Field from "./ui/Field.tsx";
import InlineAlert from "./ui/InlineAlert.tsx";
import TextInput from "./ui/TextInput.tsx";

function errorMessage(error: Error): string {
  if (error instanceof AdminApiError && error.status === 429 && error.retryAfterSeconds) {
    const seconds = error.retryAfterSeconds;
    const wait = seconds < 60 ? `${seconds} 秒` : `${Math.ceil(seconds / 60)} 分鐘`;
    return `嘗試次數過多，請 ${wait}後再試`;
  }
  return error.message;
}

interface LoginFormProps {
  error: Error | null;
  /** Settles when the attempt is over; a failure arrives through `error`. */
  onLogin: (username: string, password: string) => Promise<void>;
}

/** Shared by the login page and the re-login dialog. */
export default function LoginForm({ error, onLogin }: LoginFormProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showMissing, setShowMissing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  // Disabling the submit button drops its focus, so put focus back where the
  // next step is once a failed attempt has finished.
  useEffect(() => {
    if (submitting || !error) return;
    const wrongCredentials = error instanceof AdminApiError && error.isUnauthorized;
    (wrongCredentials ? passwordRef : submitRef).current?.focus();
  }, [submitting, error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!username || !password) {
      setShowMissing(true);
      (username ? passwordRef : usernameRef).current?.focus();
      return;
    }
    setShowMissing(false);
    setSubmitting(true);
    await onLogin(username, password);
    setSubmitting(false);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {error && <InlineAlert title={errorMessage(error)} />}
      <Field label="帳號" error={showMissing && !username && "請輸入帳號"}>
        <TextInput
          ref={usernameRef}
          name="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
        />
      </Field>
      <Field label="密碼" error={showMissing && !password && "請輸入密碼"}>
        <div className="flex gap-2">
          <TextInput
            ref={passwordRef}
            name="password"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            autoCapitalize="none"
            spellCheck={false}
            className="min-w-0"
          />
          <Button
            variant="secondary"
            className="shrink-0"
            aria-label={showPassword ? "隱藏密碼" : "顯示密碼"}
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? "隱藏" : "顯示"}
          </Button>
        </div>
      </Field>
      {/* The busy label has to stay readable, unlike other disabled buttons. */}
      <Button
        ref={submitRef}
        type="submit"
        busy={submitting}
        busyLabel="登入中…"
        className="w-full aria-busy:opacity-100 md:min-h-11"
      >
        登入
      </Button>
    </form>
  );
}
