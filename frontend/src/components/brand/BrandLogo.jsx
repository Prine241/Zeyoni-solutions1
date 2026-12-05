export function BrandLogo({ inverse = false }) {
  return (
    <span className={`auth-brand${inverse ? " auth-brand-inverse" : ""}`}>
      <span className="auth-brand-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <path d="M11.5 12.5h17L11.5 27.5h17" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="auth-brand-wordmark">Zeyoni</span>
    </span>
  );
}
