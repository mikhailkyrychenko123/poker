"use client";

import { useEffect, useState } from "react";
import { AuthForm } from "@/components/AuthForm";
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
    />
  );
}
