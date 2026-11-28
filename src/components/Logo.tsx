import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight text-campo-900">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-campo-600 text-white">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 21V9" strokeLinecap="round" />
          <path d="M12 13c-3 0-5-2-5-5 3 0 5 2 5 5Z" fill="currentColor" />
          <path d="M12 10c3 0 5-2 5-5-3 0-5 2-5 5Z" fill="currentColor" />
          <path d="M12 17c-2.5 0-4.5-1.7-4.5-4.2 2.5 0 4.5 1.7 4.5 4.2Z" fill="currentColor" />
          <path d="M12 15c2.5 0 4.5-1.7 4.5-4.2-2.5 0-4.5 1.7-4.5 4.2Z" fill="currentColor" />
        </svg>
      </span>
      <span className="text-lg">
        Agro<span className="text-campo-600">Score</span>
      </span>
    </Link>
  );
}
