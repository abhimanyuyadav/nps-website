// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getFunctionName } from "convex/server";
import { POST } from "@/app/admin/archive-access/route";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  primary: vi.fn(),
  read: vi.fn(),
  audit: vi.fn(),
  archivedMutation: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    query;
    mutation;
    constructor(url: string) {
      this.mutation = url.includes("primary") ? mocks.audit : mocks.archivedMutation;
      this.query = url.includes("primary") ? mocks.primary : mocks.read;
    }
    setAuth() {}
  },
}));
const office = "https://school.example";
const recordId = "00000000000000000000000000000001";
const request = (spec: unknown, origin = office, suffix = "") =>
  new Request(office + "/admin/archive-access" + suffix, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(spec),
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://primary.convex.cloud");
  vi.stubEnv("NEXT_PUBLIC_ARCHIVE_CONVEX_URL", "https://archive.convex.cloud");
  vi.stubEnv("FORM_SERVICE_SECRET", "archive-test-secret-".repeat(4));
  mocks.auth.mockResolvedValue({ userId: "staff", getToken: async () => "fixture" });
  mocks.primary.mockResolvedValue({ clerkUserId: "staff", roles: ["admin"], status: "active" });
  mocks.read.mockResolvedValue({ _id: recordId, name: "Demo registrant" });
  mocks.audit.mockResolvedValue(null);
});
afterEach(() => vi.unstubAllEnvs());
it("requires a same-origin request, active current role and an allowed source", async () => {
  const spec = { operation: "export", ids: [recordId] };
  expect((await POST(request(spec, "https://other.example"))).status).toBe(403);
  expect((await POST(request({ operation: "read", source: "admin:listUsers", params: {} }))).status).toBe(
    400,
  );
  mocks.primary.mockResolvedValue({ clerkUserId: "staff", roles: ["admissions"], status: "active" });
  expect((await POST(request(spec))).status).toBe(403);
  mocks.primary.mockResolvedValue({ clerkUserId: "staff", roles: ["admin"], status: "suspended" });
  expect((await POST(request(spec))).status).toBe(403);
  mocks.auth.mockResolvedValue({ userId: null });
  expect((await POST(request(spec))).status).toBe(401);
  expect(mocks.read).not.toHaveBeenCalled();
});
it("returns archived rows only after audit commit and excludes their contents from the receipt", async () => {
  const spec = { operation: "export", ids: [recordId] };
  mocks.audit.mockRejectedValueOnce(new Error("Fixture audit connection failure"));
  const denied = await POST(request(spec));
  expect(denied.status).toBe(503);
  expect(await denied.text()).not.toContain("Demo registrant");
  const accepted = await POST(request(spec));
  expect(await accepted.json()).toEqual([{ _id: recordId, name: "Demo registrant" }]);
  const [ref, args] = mocks.audit.mock.calls[1];
  expect(getFunctionName(ref)).toBe("archiveAccess:record");
  expect(args).toMatchObject({
    actor: "staff",
    kind: "eventRegistrations",
    operation: "export",
    ids: [recordId],
  });
  expect(JSON.stringify(args)).not.toContain("Demo registrant");
});
it("propagates historical database access denial without releasing data", async () => {
  mocks.read.mockRejectedValueOnce(new Error("denied"));
  expect(
    (
      await POST(
        request({
          operation: "read",
          source: "admin:getSubmission",
          params: { type: "admissions", id: recordId },
        }),
      )
    ).status,
  ).toBe(503);
  expect(mocks.audit).not.toHaveBeenCalled();
});

it("withholds a mismatched archive detail or export without recording the wrong identifier", async () => {
  mocks.read.mockResolvedValue({ _id: "00000000000000000000000000000002", name: "Synthetic" });
  for (const spec of [
    { operation: "export", ids: [recordId] },
    { operation: "read", source: "admin:getSubmission", params: { type: "admissions", id: recordId } },
  ]) {
    const response = await POST(request(spec));
    expect(response.status).toBe(409);
    expect(await response.json()).toBeNull();
  }
  expect(mocks.audit).not.toHaveBeenCalled();
});

it("uses the upgraded archive's logged read and export without a fallback to older queries", async () => {
  vi.stubEnv("ARCHIVE_RECORD_API", "audited");
  const row = { _id: recordId };
  mocks.archivedMutation
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce([row])
    .mockRejectedValueOnce(new Error("offline"));
  const read = {
    operation: "read",
    source: "admin:getSubmission",
    params: { type: "admissions", id: recordId },
  };
  expect((await POST(request(read))).status).toBe(200);
  expect((await POST(request({ operation: "export", ids: [recordId] }))).status).toBe(200);
  expect((await POST(request(read))).status).toBe(503);
  expect(mocks.archivedMutation.mock.calls.map(([ref]) => getFunctionName(ref))).toEqual([
    "recordAccess:read",
    "recordAccess:exportRegistrations",
    "recordAccess:read",
  ]);
  expect(mocks.audit).toHaveBeenCalledTimes(2);
  expect(mocks.read).not.toHaveBeenCalled();
});

it("checks the conversation of each archived message before release", async () => {
  const spec = { operation: "read", source: "admin:getAiConversation", params: { conversationId: recordId } };
  const valid = { conversation: { _id: recordId }, messages: [{ conversationId: recordId }] };
  mocks.read
    .mockResolvedValueOnce({ ...valid, messages: [{ conversationId: "other" }] })
    .mockResolvedValueOnce(valid);
  expect((await POST(request(spec))).status).toBe(409);
  expect(mocks.audit).not.toHaveBeenCalled();
  expect(await (await POST(request(spec))).json()).toEqual(valid);
});
it("requires a current administrator and attributes filtered job views to jobs", async () => {
  const spec = {
    operation: "read",
    source: "admin:listJobs",
    params: { type: "admissions", paginationOpts: { cursor: null, numItems: 10 } },
  };
  mocks.primary.mockResolvedValueOnce({ clerkUserId: "staff", roles: ["admissions"], status: "active" });
  expect((await POST(request(spec))).status).toBe(403);
  expect(mocks.read).not.toHaveBeenCalled();
  mocks.read.mockResolvedValueOnce({
    page: [{ _id: recordId, payload: { recipient: "private@example.test" } }],
    isDone: true,
    continueCursor: "",
  });
  const response = await POST(request(spec));
  expect(response.status).toBe(200);
  expect((await response.json()).page).toEqual([{ _id: recordId }]);
  expect(mocks.audit.mock.calls[0][1]).toMatchObject({ kind: "jobs", ids: [recordId] });
});

const writes = [
  ["admin:retryJob", { jobId: recordId }],
  ["admin:updateSubmission", { id: recordId, type: "admissions", status: "screening" }],
  ["admin:closeAiConversation", { conversationId: recordId }],
  ["admin:updateSubscriber", { subscriberId: recordId, status: "bounced" }],
  ["admin:cancelNewsletterCampaign", { campaignId: recordId }],
  ["admin:scheduleNewsletterCampaign", { campaignId: recordId }],
  [
    "admin:upsertNewsletterCampaign",
    { campaign: { title: "Title", subject: "Test", body: "School fixture." } },
  ],
  ["assistantAdmin:setEnabled", { enabled: false }],
  [
    "assistantAdmin:upsertContext",
    {
      context: {
        title: "Title",
        category: "News",
        content: "Fixture for school",
        keywords: [],
        priority: 1,
        status: "draft",
      },
    },
  ],
  ["assistantAdmin:removeContext", { id: recordId }],
] as const;
function sendWrite(source: string, params: object, origin = office) {
  return POST(request({ operation: "write", source, params }, origin, "?operation=write"));
}
it.each(writes)("requires current staff approval on every %s command", async (source, params) => {
  mocks.archivedMutation.mockResolvedValue({ ok: true });
  expect((await sendWrite(source, params)).status).toBe(200);
  for (const staff of [
    null,
    { clerkUserId: "other", roles: ["admin"], status: "active" },
    { clerkUserId: "staff", roles: ["admin"], status: "suspended" },
    { clerkUserId: "staff", roles: [], status: "pending" },
    { clerkUserId: "staff", roles: ["editor"], status: "active" },
  ]) {
    mocks.primary.mockResolvedValue(staff);
    expect((await sendWrite(source, params)).status).toBe(403);
  }
  expect(mocks.archivedMutation).toHaveBeenCalledTimes(1);
  expect(getFunctionName(mocks.archivedMutation.mock.calls[0][0])).toBe(source);
  expect(mocks.archivedMutation.mock.calls[0][1]).toEqual(params);
});
it("limits admissions staff to admissions updates and rejects unknown commands, extra fields and unsigned requests", async () => {
  mocks.primary.mockResolvedValue({ clerkUserId: "staff", roles: ["admissions"], status: "active" });
  mocks.archivedMutation.mockResolvedValue({ ok: true });
  const args = { type: "admissions", id: recordId, status: "screening" };
  expect((await sendWrite("admin:updateSubmission", args)).status).toBe(200);
  for (const type of ["contacts", "eventRegistrations"]) {
    expect((await sendWrite("admin:updateSubmission", { ...args, type })).status).toBe(403);
  }
  expect((await sendWrite("admin:retryJob", { jobId: recordId, type: "admissions" })).status).toBe(400);
  expect((await sendWrite("admin:retryJob", { jobId: recordId })).status).toBe(403);
  expect((await sendWrite("admin:manageUser", {})).status).toBe(400);
  expect((await sendWrite("admin:updateSubmission", args, "https://other.example")).status).toBe(403);
  mocks.auth.mockResolvedValue({ userId: null });
  expect((await sendWrite("admin:updateSubmission", args)).status).toBe(401);
  expect(mocks.archivedMutation).toHaveBeenCalledTimes(1);
});
it("fails closed when either staff lookup or the archive fails", async () => {
  mocks.primary.mockRejectedValueOnce(new Error("unavailable"));
  const args = { jobId: recordId };
  expect((await sendWrite("admin:retryJob", args)).status).toBe(503);
  expect(mocks.archivedMutation).not.toHaveBeenCalled();
  mocks.archivedMutation.mockRejectedValueOnce(new Error("private fixture"));
  const response = await sendWrite("admin:retryJob", args);
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private fixture");
  expect(mocks.archivedMutation).toHaveBeenCalledTimes(1);
});
