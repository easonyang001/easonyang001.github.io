import type { ReactNode } from "react";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";

const TONES = {
  error: { role: "alert", label: "錯誤", Icon: CircleAlert, className: "border-danger text-danger" },
  warning: { role: "status", label: "注意", Icon: TriangleAlert, className: "border-warning text-warning" },
  info: { role: "status", label: "提示", Icon: Info, className: "border-border-strong text-text-secondary" },
};

interface InlineAlertProps {
  tone?: keyof typeof TONES;
  title?: string;
  children?: ReactNode;
}

export default function InlineAlert({ tone = "error", title, children }: InlineAlertProps) {
  const { role, label, Icon, className } = TONES[tone];
  return (
    <div role={role} className={`flex items-start gap-3 rounded-md border bg-surface px-4 py-3 text-small ${className}`}>
      <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0 break-words">
        <p className="font-medium">{title ?? label}</p>
        {children && <div className="mt-1 text-text-primary">{children}</div>}
      </div>
    </div>
  );
}
