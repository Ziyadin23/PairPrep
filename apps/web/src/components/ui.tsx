import type { ButtonHTMLAttributes, InputHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost';

const variants: Record<Variant, string> = {
  primary:
    'bg-marker-blue text-white hover:bg-marker-blue-dark disabled:bg-marker-blue/50 shadow-[0_1px_0_rgba(24,33,43,0.25)]',
  secondary:
    'bg-surface text-ink border border-board-edge hover:border-ink-faint disabled:text-ink-faint',
  ghost: 'text-ink-soft hover:text-ink hover:bg-board-edge/60',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function TextField({
  label,
  id,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; id: string }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-ink-soft">
        {label}
      </label>
      <input
        id={id}
        className="h-10 rounded-md border border-board-edge bg-surface px-3 text-[15px] text-ink placeholder:text-ink-faint focus:border-marker-blue focus:ring-2 focus:ring-marker-blue/25 focus-visible:outline-2 focus-visible:outline-transparent"
        {...props}
      />
    </div>
  );
}

export function ErrorText({ id, children }: { id?: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="text-sm text-marker-red">
      {children}
    </p>
  );
}
