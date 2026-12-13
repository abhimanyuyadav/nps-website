import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { staffEmailPayload } from "../lib/security/staff-email-proof";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { modules } from "./test.setup";

const permissions = api.staffPermissions;
const code = "a1".repeat(32);
async function digest(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
type Role = "hod" | "coordinator" | "teacher" | "staff";
async function fixture(role: Role = "teacher") {
  const t = convexTest(schema, modules);
  const login = (subject: string, verified = true) =>
    t.withIdentity({ subject, email: subject + "@example.test", name: subject, emailVerified: verified });
  const first = login("first-admin"),
    second = login("second-admin"),
    worker = login("employee");
  const firstId = await first.mutation(api.users.syncCurrent, {}),
    secondId = await second.mutation(api.users.syncCurrent, {});
  await t.run(async (ctx) => {
    for (const id of [firstId, secondId])
      await ctx.db.patch("users", id, { status: "active", roles: ["admin"] });
  });
  async function makeDepartment(slug: string) {
    return (await first.mutation(api.admin.upsertContent, {
      payload: {
        type: "departments",
        data: {
          slug,
          name: slug,
          description: "School department",
          responsibilities: ["Previous activity"],
          status: "draft",
        },
      },
    })) as Id<"departments">;
  }
  const dept = await makeDepartment("science"),
    other = await makeDepartment("english");
  const userId = await worker.mutation(api.users.syncCurrent, {});
  const record = {
    email: "employee@example.test",
    name: "Test Employee",
    staffNumber: "TEST01",
    departmentId: dept,
    designation: "School employee",
    role,
  };
  const id = await first.action(permissions.createEmployee, record);

  async function issue() {
    await first.action(permissions.invitation, { id, digest: await digest(code) });
  }
  async function join() {
    await issue();
    await worker.action(permissions.accept, { code });
  }
  const directory = { source: "staffPermissions:directory", params: {} };
  return {
    t,
    login,
    first,
    second,
    firstId,
    secondId,
    worker,
    dept,
    other,
    userId,
    record,
    id,
    issue,
    join,
    directory,
  };
}
describe("Staff & Permissions", () => {
  it("requires a separate confirmation to grant or restore Super Admin access", async () => {
    const f = await fixture();
    await f.join();
    const grant = {
      userId: f.userId,
      expectedAccess: { status: "active" as const, roles: [] },
      roles: ["admin" as const],
      confirmWebsiteAccess: true,
    };
    const update = api.admin.updateUser;
    await expect(f.first.mutation(update, grant)).rejects.toThrow("Super Admin");
    await expect(f.worker.mutation(update, { ...grant, confirmAdminAccess: true })).rejects.toThrow();
    await f.first.mutation(update, { ...grant, confirmAdminAccess: true });
    const admin = { userId: f.userId, expectedAccess: { status: "active" as const, roles: grant.roles } };
    await f.second.mutation(update, { ...admin, status: "suspended" });
    const restore = { userId: f.userId, expectedAccess: { status: "suspended" as const, roles: grant.roles },
      status: "active" as const };
    await expect(f.first.mutation(update, restore)).rejects.toThrow("Super Admin");
    await f.first.mutation(update, { ...restore, confirmAdminAccess: true });
    expect(await f.worker.query(api.users.current, {})).toMatchObject({ status: "active", roles: ["admin"] });
  });

  it("prevents an old editor from undoing a newer suspension or role change", async () => {
    const f = await fixture();
    await f.join();
    const update = api.admin.updateUser;
    const original = { userId: f.userId, expectedAccess: { status: "active" as const, roles: [] } };
    await f.first.mutation(update, { ...original, roles: [] });
    await f.first.mutation(update, { ...original, roles: ["editor"], confirmWebsiteAccess: true });
    await expect(f.second.mutation(update, { ...original, roles: [], status: "active" }))
      .rejects.toThrow("reopen");
    const editor = { userId: f.userId, expectedAccess: { status: "active" as const, roles: ["editor" as const] } };
    await f.first.mutation(update, { ...editor, status: "suspended" });
    await expect(f.second.mutation(update, { ...editor, roles: [], status: "active" }))
      .rejects.toThrow("reopen");
    expect(await f.t.run(ctx => ctx.db.get("users", f.userId))).toMatchObject({ roles: ["editor"], status: "suspended" });
    const logs = (await f.t.run(ctx => ctx.db.query("auditLogs").collect())).filter(row => row.action === "user.updated");
    expect(logs).toHaveLength(2);
    expect(JSON.stringify(logs)).not.toContain(f.record.email);
  });

  it("blocks accidental self-lockout even with two active admins", async () => {
    const f = await fixture();
    for (const [actor, userId] of [[f.first, f.firstId], [f.second, f.secondId]] as const) {
      const original = { userId, expectedAccess: { status: "active" as const, roles: ["admin" as const] } };
      for (const change of [{ status: "suspended" as const }, { roles: ["editor" as const] }]) {
        await expect(actor.mutation(api.admin.updateUser, { ...original, ...change })).rejects.toThrow("another administrator");
      }
      expect(await actor.query(api.users.current, {})).toMatchObject({ status: "active", roles: ["admin"] });
    }
  });

  it("requires a current, subject-bound email proof when Clerk omits email claims", async () => {
    const f = await fixture("staff");
    await f.issue();
    const secret = "s".repeat(48);
    vi.stubEnv("FORM_SERVICE_SECRET", secret);
    try {
      const employee = f.t.withIdentity({ subject: "employee", name: "" });
      const sign = (subject: string, issuedAt = Date.now()) => ({
        email: f.record.email, issuedAt,
        signature: createHmac("sha256", secret)
          .update(staffEmailPayload(subject, f.record.email, issuedAt)).digest("hex"),
      });
      for (const emailProof of [undefined, sign("other"), sign("employee", Date.now()-61_000),
        { ...sign("employee"), email: "other@example.test" }]) {
        await expect(employee.mutation(api.users.syncCurrent, { emailProof })).rejects.toThrow();
        await expect(employee.action(permissions.accept, { code, emailProof })).rejects.toThrow();
      }
      const emailProof = sign("employee");
      expect(await employee.mutation(api.users.syncCurrent, { emailProof })).toBe(f.userId);
      await employee.action(permissions.accept, { code, emailProof });
      expect(await employee.query(permissions.workspace, {})).toMatchObject({ role: "staff" });
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("preserves the original code and deadline on unchanged saves by either admin", async () => {
    const f = await fixture("staff");
    await f.issue();
    const employee = () => f.t.run(ctx => ctx.db.get("employees", f.id));
    const original = await employee();
    for (const admin of [f.first, f.second])
      await admin.action(permissions.assign, { id: f.id, role: "staff", departmentId: f.dept });
    expect(await employee()).toEqual(original);
    await f.worker.action(permissions.accept, { code });
    expect(await f.worker.query(permissions.workspace, {})).toMatchObject({ role: "staff" });
    const archive = { accounts: [f.userId], admins: [f.firstId, f.secondId], invitation: f.id };
    await expect(f.t.mutation(internal.staffPermissions.archiveInactiveRoster, archive)).rejects.toThrow();
    await f.first.mutation(api.admin.updateUser, { userId: f.userId, expectedAccess: { status: "active", roles: [] }, status: "suspended" });
    await f.t.mutation(internal.staffPermissions.archiveInactiveRoster, archive);
    expect(await employee()).toMatchObject({ userId: f.userId, archivedAt: expect.any(Number) });
    await expect(f.worker.query(permissions.workspace, {})).rejects.toThrow();
  });

  it.each(["role", "department"])("requires current confirmation to change %s with an open invitation", async change => {
    const f = await fixture();
    await f.issue();
    const expiresAt = (await f.t.run(ctx => ctx.db.get("employees", f.id)))!.expiresAt!;
    const args = { id: f.id, role: change === "role" ? "staff" as const : f.record.role,
      departmentId: change === "department" ? f.other : f.dept };
    for (const cancelInvitationExpiringAt of [undefined, expiresAt - 1])
      await expect(f.first.action(permissions.assign, { ...args, cancelInvitationExpiringAt })).rejects.toThrow();
    await f.first.action(permissions.assign, { ...args, cancelInvitationExpiringAt: expiresAt });
    await expect(f.worker.action(permissions.accept, { code })).rejects.toThrow();
  });
  it("archives inactive accounts once, preserves attribution and cancels unclaimed invitations", async () => {
    const f = await fixture();
    await f.issue();
    const args = { accounts: [f.userId], admins: [f.firstId, f.secondId], invitation: f.id };
    const archive = internal.staffPermissions.archiveInactiveRoster;
    await expect(f.t.mutation(archive, { ...args, accounts: [f.firstId] })).rejects.toThrow();
    await f.t.mutation(archive, args);
    await f.t.mutation(archive, args);
    expect(await f.worker.mutation(api.users.syncCurrent, {})).toBe(f.userId);
    expect(await f.worker.query(api.users.current, {})).toMatchObject({ status: "suspended" });
    await expect(f.worker.action(permissions.accept, { code })).rejects.toThrow();
    await expect(f.issue()).rejects.toThrow();
    await expect(f.first.mutation(api.admin.updateUser, { userId: f.userId, expectedAccess: { status: "suspended", roles: [] }, status: "pending" })).rejects.toThrow();
    for (const admin of [f.first, f.second]) {
      const result = await admin.mutation(api.recordAccess.read, f.directory);
      expect(result.rows.map((r: { id: string }) => r.id).sort()).toEqual([...args.admins].sort());
    }
    const actions = await f.t.run(ctx => ctx.db.query("auditLogs").collect());
    expect(actions.filter(a => a.action === "user.archived")).toHaveLength(1);
    expect(actions.filter(a => a.action === "employee.invitation_revoked")).toHaveLength(1);
    await f.t.mutation(internal.staffPermissions.reopenUnclaimedEmployee, { id: f.id });
    const reopened = await f.t.run(ctx => ctx.db.get("employees", f.id));
    expect(reopened?.archivedAt).toBeUndefined();
    expect(reopened?.invitationHash).toBeUndefined();
    expect(reopened?.userId).toBeUndefined();
  });
  it("distinguishes staff directory results from opening an individual account", async () => {
    const f = await fixture();
    await f.first.mutation(api.recordAccess.read, f.directory);
    const views = () => f.t.run(async (ctx) =>
      (await ctx.db.query("auditLogs").collect()).filter((entry) => entry.action === "record.viewed"),
    );
    const rows = await views();
    expect(rows).toHaveLength(4);
    for (const id of [f.firstId, f.secondId, f.userId, f.id]) {
      expect(rows).toContainEqual(expect.objectContaining({
        actorId: f.firstId,
        entityId: id,
        entityType: id === f.id ? "employees" : "users",
        summary: "Included in the staff directory.",
      }));
    }
    await f.second.mutation(api.recordAccess.read, {
      source: "admin:getStaffRecord",
      params: { id: f.firstId },
    });
    const details = (await views()).filter((entry) => entry.actorId === f.secondId);
    expect(details).toHaveLength(1);
    expect(details[0]).toMatchObject({
      entityId: f.firstId,
      entityType: "users",
      summary: "Opened record details.",
    });
  });
  it("both independent administrator sessions can open the existing audited list and new directory", async () => {
    const f = await fixture();
    for (const admin of [f.first, f.second]) {
      const list = await admin.mutation(api.recordAccess.read, {
        source: "admin:listUsers",
        params: { paginationOpts: { numItems: 20, cursor: null } },
      });
      expect(list.page).toHaveLength(3);
      const directory = await admin.mutation(api.recordAccess.read, f.directory);
      expect(directory.rows.filter((r: { roles: string[] }) => r.roles.includes("admin"))).toHaveLength(2);
      expect(JSON.stringify(directory)).not.toContain("invitationHash");
    }
    const logged = await f.t.run((ctx) => ctx.db.query("auditLogs").collect());
    expect(new Set(logged.filter((a) => a.action === "record.viewed").map((a) => a.actorId))).toEqual(
      new Set([f.firstId, f.secondId]),
    );
  });
  it.each(["hod", "coordinator", "teacher", "staff"] as const)(
    "%s receives only assigned functions",
    async (role) => {
      const f = await fixture(role);
      await f.join();
      expect(await f.worker.query(permissions.workspace, {})).toMatchObject({ role, department: "science" });
      await f.worker.action(permissions.savePhone, { phone: "+977 123456789" });
      await expect(f.worker.mutation(api.recordAccess.read, f.directory)).rejects.toThrow();
      await expect(
        f.worker.action(permissions.assign, { id: f.id, role: "hod", departmentId: f.other }),
      ).rejects.toThrow();
      await expect(
        f.worker.mutation(api.admin.updateUser, { userId: f.userId, expectedAccess: { status: "active", roles: [] }, roles: ["admin"] }),
      ).rejects.toThrow();
      if (role === "hod" || role === "coordinator") {
        await f.worker.action(permissions.saveDepartment, { activities: ["Science fair"] });
        expect((await f.t.run((ctx) => ctx.db.get("departments", f.other)))?.responsibilities).toEqual([
          "Previous activity",
        ]);
      } else
        await expect(
          f.worker.action(permissions.saveDepartment, { activities: ["School event"] }),
        ).rejects.toThrow();
      if (role === "hod") await f.worker.action(permissions.saveDepartment, { description: "Science team" });
      else
        await expect(
          f.worker.action(permissions.saveDepartment, { description: "New description" }),
        ).rejects.toThrow();
      expect((await f.t.run((ctx) => ctx.db.get("users", f.firstId)))?.phone).toBeUndefined();
      await f.first.mutation(api.admin.updateUser, { userId: f.userId, expectedAccess: { status: "active", roles: [] }, status: "suspended" });
      await expect(f.worker.query(permissions.workspace, {})).rejects.toThrow();
      await expect(f.worker.action(permissions.savePhone, { phone: "" })).rejects.toThrow();
    },
  );
  it("requires explicit school-wide approval, records a rejection and restores scoped access when revoked", async () => {
    const f = await fixture("hod");
    await f.join();
    await expect(
      f.first.mutation(api.admin.updateUser, { userId: f.userId, expectedAccess: { status: "active", roles: [] }, roles: ["editor"] }),
    ).rejects.toThrow("Confirm");
    await f.first.mutation(api.admin.updateUser, {
      userId: f.userId,
      roles: ["editor"],
      expectedAccess: { status: "active", roles: [] },
      confirmWebsiteAccess: true,
    });
    expect((await f.worker.query(api.users.current, {}))?.employeeRole).toBeUndefined();
    await expect(f.worker.action(permissions.saveDepartment, { activities: ["Event"] })).rejects.toThrow();
    const log = await f.t.run((ctx) => ctx.db.query("auditLogs").collect());
    expect(
      log.some(
        (row) =>
          row.actorId === f.userId &&
          row.action === "employee.change_failed" &&
          row.metadata?.operation === "saveDepartment",
      ),
    ).toBe(true);
    await f.first.mutation(api.admin.updateUser, { userId: f.userId, expectedAccess: { status: "active", roles: ["editor"] }, roles: [] });
    expect(await f.worker.query(permissions.workspace, {})).toMatchObject({ role: "hod" });
  });
  it.each(["hod", "coordinator", "teacher", "staff"] as const)(
    "limits programme edits for %s to an assigned department",
    async (role) => {
      const f = await fixture(role);
      await f.join();
      const id = (await f.first.mutation(api.admin.upsertContent, {
        payload: {
          type: "programs",
          data: {
            name: "Science club",
            slug: "science-club",
            description: "Activities and learning.",
            shortDescription: "Science programme",
            outcomes: [],
            status: "draft",
          },
        },
      })) as Id<"programs">;
      await f.first.action(permissions.assignProgram, { id, departmentId: f.other });
      await expect(
        f.worker.action(permissions.saveProgram, { id, summary: "Club activities" }),
      ).rejects.toThrow();
      await f.first.action(permissions.assignProgram, { id, departmentId: f.dept });
      if (role === "hod" || role === "coordinator") {
        await f.worker.action(permissions.saveProgram, { id, summary: "Updated science club activities" });
        expect((await f.worker.query(permissions.workspace, {})).programs).toEqual([
          { id, name: "Science club", summary: "Updated science club activities" },
        ]);
      } else
        await expect(
          f.worker.action(permissions.saveProgram, { id, summary: "Club activities" }),
        ).rejects.toThrow();
    },
  );
  it("applies reassignment on the next request and records previous and new values", async () => {
    const f = await fixture("hod");
    await f.join();
    await expect(
      f.first.mutation(api.admin.removeContent, { type: "departments", id: f.dept }),
    ).rejects.toThrow("Reassign");
    await f.first.action(permissions.assign, { id: f.id, role: "staff", departmentId: f.other });
    await expect(f.worker.action(permissions.saveDepartment, { description: "Change" })).rejects.toThrow();
    expect(await f.worker.query(permissions.workspace, {})).toMatchObject({
      role: "staff",
      department: "english",
    });
    const rows = await f.t.run((ctx) => ctx.db.query("auditLogs").collect());
    expect(rows.find((a) => a.action === "employee.assigned")?.metadata).toMatchObject({
      previousRole: "hod",
      role: "staff",
      department: f.other,
    });
  });
  it("requires verified email, rejects mismatches, revoked, expired and reused invitations", async () => {
    const f = await fixture();
    await f.issue();
    await expect(f.login("employee", false).action(permissions.accept, { code })).rejects.toThrow();
    await expect(f.second.action(permissions.accept, { code })).rejects.toThrow();
    await f.first.action(permissions.invitation, { id: f.id, digest: null });
    await expect(f.worker.action(permissions.accept, { code })).rejects.toThrow();
    await f.issue();
    await f.t.run((ctx) => ctx.db.patch("employees", f.id, { expiresAt: Date.now() - 1 }));
    await expect(f.worker.action(permissions.accept, { code })).rejects.toThrow();
    const fresh = "b2".repeat(32);
    await f.first.action(permissions.invitation, { id: f.id, digest: await digest(fresh) });
    await expect(f.worker.action(permissions.accept, { code })).rejects.toThrow();
    await f.worker.action(permissions.accept, { code: fresh });
    await expect(f.worker.action(permissions.accept, { code: fresh })).rejects.toThrow();
    expect((await f.t.run((ctx) => ctx.db.get("employees", f.id)))?.invitationHash).toBeUndefined();
  });
  it("requires verification before approval, prevents duplicate records and grants no staff access to strangers", async () => {
    const f = await fixture();
    await expect(f.first.action(permissions.createEmployee, f.record)).rejects.toThrow("already");
    await expect(
      f.first.mutation(api.admin.updateUser, { userId: f.userId, expectedAccess: { status: "pending", roles: [] }, status: "active", roles: ["editor"] }),
    ).rejects.toThrow("Verify");
    await expect(f.t.query(permissions.workspace, {})).rejects.toThrow();
    await expect(f.worker.query(permissions.workspace, {})).rejects.toThrow();
    await expect(f.worker.action(permissions.createEmployee, f.record)).rejects.toThrow();
  });
});
