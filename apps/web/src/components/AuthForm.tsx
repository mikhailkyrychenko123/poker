"use client";

import { MAX_NAME_LENGTH, MIN_PASSWORD_LENGTH } from "@poker/protocol";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { login, register } from "@/lib/auth";
import { Button, ErrorNote, Field, Panel, TextInput } from "./ui";

type AuthFormProps = {
  mode: "login" | "register";
  title: string;
  intro?: ReactNode;
  /** Shown under the form (outside it), e.g. a way to enter an invite. */
  footer?: ReactNode;
  /** Invite code for registration (not needed for the very first admin). */
  invite?: string;
};

export function AuthForm({ mode, title, intro, footer, invite }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = mode === "login" ? await login(name, password) : await register(name, password, invite);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.replace("/");
  };

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 p-6">
      <p className="font-western text-[13px] tracking-[0.45em] text-brass">★ EST. 1878 ★</p>
      <h1 className="text-center font-slab text-4xl text-cream drop-shadow-[0_3px_6px_rgba(0,0,0,.7)] sm:text-5xl">
        Покер по Теремковски
      </h1>
      <Panel title={title} className="w-full max-w-sm">
        <form onSubmit={submit} className="space-y-3">
          {intro && <div className="text-sm text-cream/70">{intro}</div>}
          <Field label="Имя">
            <TextInput autoFocus maxLength={MAX_NAME_LENGTH} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={mode === "register" ? `Пароль (не короче ${MIN_PASSWORD_LENGTH} символов)` : "Пароль"}>
            <TextInput
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" variant="raise" disabled={busy || !name.trim() || !password} className="h-11 w-full">
            {mode === "login" ? "Войти" : "Создать аккаунт"}
          </Button>
        </form>
        {footer}
      </Panel>
    </main>
  );
}
