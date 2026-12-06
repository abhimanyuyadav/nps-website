import { PageHeading } from "@/components/admin/page-heading";
import { UsersManager } from "@/components/admin/users-manager";
export default function UsersPage() {
  return (
    <>
      <PageHeading
        eyebrow="Staff accounts"
        title="Staff & Permissions"
        description="Manage school staff, departments, invitations and access."
      />
      <UsersManager />
    </>
  );
}
