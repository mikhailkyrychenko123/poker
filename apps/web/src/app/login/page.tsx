"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { AuthForm } from "@/components/AuthForm";
import { Button, TextInput } from "@/components/ui";
import { fetchStatus } from "@/lib/auth";

export default function LoginPage() {
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    fetchStatus().then((r) => {
      if (r.ok) setNeedsSetup(r.data.needsSetup);
      else setOffline(true);
    });
  }, []);

  if (offline) {
    return <p className="m-auto font-slab text-2xl text-cream/80">Сервер игры недоступен</p>;
  }
  if (needsSetup === null) return null;

  return needsSetup ? (
    <AuthForm
      mode="register"
      title="Создайте админа"
      intro="В салуне ещё никого нет. Первый аккаунт получает права администратора — это вы."
    />
  ) : (
    <AuthForm
      mode="login"
      title="Вход"
      intro="Нет аккаунта? Попросите у админа ссылку-приглашение."
      footer={<InviteEntry />}
    />
  );
}

/** Lets a friend paste an invite link (or just its code) if they ended up on the login page. */
function InviteEntry() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  // Accepts "https://…/join/CODE" or the bare code.
  const code = value.trim().split("/join/").pop()?.split(/[/?#s]/)[0] ?? "";

  const go = (e: FormEvent) => {
    e.preventDefault();
    if (code) router.push(`/join/${encodeURIComponent(code)}`);
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-4 w-full text-sm text-[#f0c65a] underline-offset-2 hover:underline">
        У меня есть приглашение
      </button>
    );
  }
  return (
    <form onSubmit={go} className="mt-4 space-y-2 border-t border-black/30 pt-4">
      <label className="block text-sm text-cream/80" htmlFor="invite">
        Вставьте ссылку-приглашение или её код
      </label>
      <TextInput id="invite" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://…/join/…" />
      <Button type="submit" variant="call" disabled={!code} className="h-11 w-full">
        Создать аккаунт по приглашению
      </Button>
    </form>
  );
}
