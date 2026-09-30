import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

// Small saloon-styled building blocks shared by the lobby, login and admin pages.

export function Panel({ title, children, className = "" }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`plate-wood rounded-xl p-5 text-cream ${className}`}>
      {title && <h2 className="mb-3 font-slab text-2xl">{title}</h2>}
      {children}
    </section>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded border border-[#1a0c05] bg-[#f3e6c8] px-3 py-2 text-[16px] font-bold text-[#2a1608] outline-none focus:ring-2 focus:ring-brass disabled:opacity-60 ${props.className ?? ""}`}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm text-cream/80">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "raise" | "call" | "fold" | "plain" };

export function Button({ variant = "call", className = "", ...props }: ButtonProps) {
  const look = variant === "plain" ? "btn-preset rounded" : `btn-western btn-${variant}`;
  return <button type="button" {...props} className={`${look} px-4 py-2 disabled:opacity-50 ${className}`} />;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return children ? <p className="rounded bg-red-900/60 px-3 py-1.5 text-sm text-white">{children}</p> : null;
}
