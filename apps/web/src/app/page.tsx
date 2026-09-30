import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center">
      <p className="font-western text-[13px] tracking-[0.45em] text-brass">★ EST. 1878 ★</p>
      <h1 className="font-slab text-5xl text-cream drop-shadow-[0_3px_6px_rgba(0,0,0,.7)]">Покер по Теремковски</h1>
      <p className="max-w-xl text-cream/70">
        Закрытый покер в ковбойском стиле. Если админ выигрывает, то это не означает, что он допилил скрипт, что
        может видеть ваши карты. В админа и пианиста стрелять строго запрещено, как, впрочем, и бить.
      </p>
      <Link href="/table" className="btn-western btn-raise mt-2 px-10 py-3 text-lg">
        За стол
      </Link>
    </main>
  );
}
