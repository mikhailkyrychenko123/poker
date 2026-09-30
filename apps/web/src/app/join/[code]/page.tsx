"use client";

import { useParams } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";

export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  return (
    <AuthForm
      mode="register"
      title="Приглашение в салун"
      intro="Придумайте имя, под которым вас увидят за столом, и пароль."
      invite={code}
    />
  );
}
