import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-[560px] flex-col justify-center px-6">
      <p className="display text-[96px]">404</p>
      <p className="mt-4 text-[18px] ink-56">nothing here. it may have faded.</p>
      <Link href="/" className="pressable mt-8 inline-flex h-10 w-fit items-center rounded-full bg-ink px-5 text-[13.5px] text-black">
        home
      </Link>
    </main>
  );
}
