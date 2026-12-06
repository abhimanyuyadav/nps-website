export function staffEmailPayload(subject: string, email: string, issuedAt: number) {
  return JSON.stringify(["nps.verified-staff-email.v1", subject, email, issuedAt]);
}
