import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import type { Metadata } from "next";
import { StudentAuthForm } from "@/components/student/student-auth-form";

export const metadata: Metadata = {
  title: "Student login",
  description: "Sign in to the Nepal Police School student article workspace.",
};

export default async function StudentLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string | string[] }>;
}) {
  const registered = (await searchParams).registered;
  const verificationRequired = registered === "1" && await fetchQuery(api.studentProfiles.emailServiceEnabled,{}).catch(()=>true);
  return <StudentAuthForm mode="login" registrationComplete={registered === "1"} verificationRequired={verificationRequired} />;
}
