import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { StudentRecovery } from "@/components/student/student-recovery";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student account help" };
export default async function AccountPage() {
  const ready = await fetchQuery(api.studentProfiles.emailServiceEnabled, {}).catch(() => false);
  return <StudentRecovery enabled={ready} />;
}
