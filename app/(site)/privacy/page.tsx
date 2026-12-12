import { getPageBannerPhoto } from "@/lib/data/public";
import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage } from "@/components/content/policy-page";
export const metadata: Metadata = {
  title: "Privacy notice",
  description: "How the Nepal Police School, Garuda website handles personal information.",
  alternates: { canonical: "/privacy" },
};
export default async function PrivacyPage() {
  return (
    <PolicyPage
      image={await getPageBannerPhoto("/privacy")}
      eyebrow="Website policy"
      title="Privacy notice"
      description="How information is collected, used, protected, and managed when you use this website."
      updated="28 November 2026"
      sections={[
        {
          title: "Information we collect",
          body: (
            <>
              <p>
                We collect information you choose to provide through contact, admissions, newsletter, and
                event forms, and through forms created by school staff. This may include names, contact
                details, student information, enquiry content, and consent records.
              </p>
              <p>
                A school form records your email, answers, and a submission reference. New submissions also
                record when you agreed to share your answers, which form revision you saw, and which agreement
                you accepted. School administrators can review the responses.
              </p>
              <p>
                The student publishing portal processes an account name, email address, secure session
                information, and article drafts. Passwords are handled by the authentication service and are
                not stored in the school website&apos;s application tables.
              </p>
              <p>
                Basic technical and security information may be processed to operate the website, prevent
                abuse, and diagnose errors.
              </p>
            </>
          ),
        },
        {
          title: "How we use information",
          body: (
            <ul>
              <li>Respond to school and admissions enquiries</li>
              <li>Manage event interest and newsletter subscriptions</li>
              <li>Protect forms and systems from spam or misuse</li>
              <li>Maintain records required for school administration</li>
              <li>Review student article submissions and publish only approved contributions</li>
            </ul>
          ),
        },
        {
          title: "Service providers",
          body: (
            <>
              <p>
                The website uses configured infrastructure providers, including Convex for application data
                and background processing. Vercel hosts the site and Clerk handles staff sign-in. If the
                school enables email delivery, Resend processes the address and message needed for delivery.
                These providers process information under their own security and privacy controls.
              </p>
              <p>
                If you choose Record command, the school transcription service processes short audio clips in
                memory. Live previews also send audio clips. If you use your browser’s built-in speech
                recognition, your browser may use its own speech service. You can type a command instead.
              </p>
              <p>
                If you use the AI assistant, your question, recent conversation context, and relevant school
                information may be sent to Google&apos;s Gemini service to produce a response. The assistant
                uses a browser cookie to recognize your conversation. It saves chat messages so it can
                continue the conversation and authorized staff can review it. The school’s daily cleanup
                removes expired chats after 30 days of inactivity. Do not enter sensitive, confidential,
                financial, health, or identity information into the assistant.
              </p>
            </>
          ),
        },
        {
          title: "Retention and security",
          body: (
            <>
              <p>
                Information is retained only as long as reasonably needed for the stated purpose, legal
                obligations, security, or school administration. Access is restricted according to staff
                roles, but no online service can guarantee absolute security.
              </p>
              <p>
                School-form responses can remain available after a form closes. The school can set a time
                limit for automatic removal. Ask the school office about the period for your form or to
                request removal of your response.
              </p>
              <p>
                Drafts and private moderation notes are not displayed publicly. When an article is approved,
                its title, content, category, publication date, and author display name may appear on the
                public website.
              </p>
            </>
          ),
        },
        {
          title: "Your choices",
          body: (
            <>
              <p>
                You may ask the school to correct or review personal information, subject to applicable
                requirements and identity verification. Newsletter messages include an unsubscribe option.
              </p>
              <p>
                For a privacy request, use the <Link href="/contact">official contact form</Link> and select
                the most relevant topic.
              </p>
            </>
          ),
        },
        {
          title: "Children and guardians",
          body: (
            <p>
              A parent or authorised guardian should submit admissions information for a child where required.
              The website does not ask children to send sensitive documents through public forms. Student
              publishing accounts should be used only with school authorisation and appropriate guardian
              awareness where required.
            </p>
          ),
        },
      ]}
    />
  );
}
