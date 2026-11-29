import type { ComponentPropsWithRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import type { Role } from "@/lib/auth/session";

const ROLES = ["translator", "admin"] as const satisfies readonly Role[];
const ROLE_LABELS: Record<Role, string> = { admin: "Admin", translator: "Übersetzer" };

export function RoleBadge({ role }: { role: Role }) {
  return <Badge variant={role === "admin" ? "solid" : "info"}>{ROLE_LABELS[role]}</Badge>;
}

export function RoleSelect({
  value,
  onChange,
  ...props
}: Omit<ComponentPropsWithRef<"select">, "value" | "onChange"> & {
  value: Role;
  onChange: (role: Role) => void;
}) {
  return (
    <Select
      value={value}
      onChange={(e) => {
        const role = ROLES.find((r) => r === e.target.value);
        if (role) onChange(role);
      }}
      {...props}
    >
      {ROLES.map((role) => (
        <option key={role} value={role}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </Select>
  );
}
