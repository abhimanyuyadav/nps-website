import { AdminFeatureGate } from "@/components/admin/admin-gate";
import { EmployeeWorkspace } from "@/components/admin/employee-workspace";
import { PageHeading } from "@/components/admin/page-heading";
export default function MyWork() {
  return (
    <>
      <PageHeading
        eyebrow="School staff"
        title="My staff workspace"
        description="Manage your own details and assigned work."
      />
      <AdminFeatureGate allowPending>
        <EmployeeWorkspace />
      </AdminFeatureGate>
    </>
  );
}
