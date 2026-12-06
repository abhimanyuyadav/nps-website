"use client";
import { AdminFeatureGate } from "./admin-gate";
import { ADMIN_ACCESS_ROLES } from "@/lib/admin/authorization";
import { StaffDirectory } from "./staff-directory";
import { useAuth } from "@clerk/nextjs";
function SessionDirectory() {
  const { sessionId } = useAuth();
  return <StaffDirectory key={sessionId} />;
}
export function UsersManager() {
  return (
    <AdminFeatureGate requiredRoles={ADMIN_ACCESS_ROLES.adminOnly}>
      <SessionDirectory />
    </AdminFeatureGate>
  );
}
