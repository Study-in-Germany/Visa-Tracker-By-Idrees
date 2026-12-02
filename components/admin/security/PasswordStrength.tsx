"use client";

import Icon from "@/components/ui/Icon";
import { PASSWORD_RULES } from "@/lib/password";

/** Live checklist of the password rules (shared by settings, reset, first-login and add-administrator forms). */
export default function PasswordStrength({ password, email }: { password: string; email?: string }) {
  const passed = PASSWORD_RULES.filter((r) => r.test(password, email)).length;
  const pct = password ? (passed / PASSWORD_RULES.length) * 100 : 0;
  const tone = passed === PASSWORD_RULES.length ? "bg-green-500" : passed >= 4 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="space-y-2.5" aria-live="polite">
      <div className="h-1.5 overflow-hidden rounded-full bg-paper-sunk">
        <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(password, email);
          return (
            <li key={r.id} className={`flex items-center gap-1.5 text-xs ${ok ? "text-green-700" : "text-mute"}`}>
              <Icon name={ok ? "checkCircle" : "clock"} size={13} /> {r.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
