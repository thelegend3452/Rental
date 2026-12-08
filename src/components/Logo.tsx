export function LogoMark({ size = 32 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
            <rect width="64" height="64" rx="14" fill="#ffd43b" />
            <g fill="none" stroke="#0b2a45" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="24" cy="26" r="9" />
                <path d="M30.5 32.5 46 48M40 42l4-4M45 47l3-3" />
            </g>
        </svg>
    )
}