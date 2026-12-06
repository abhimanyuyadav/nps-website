import { ConvexError, v } from "convex/values";
import {
  action,
  internalMutation,
  internalQuery,
  query,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { currentUser, delegatedStaffRoles, requireClerkStaffIdentity, requireRole } from "./lib/auth";
import { writeAudit } from "./lib/audit";
import { normalizedEmail, optionalPhone, plainText } from "./lib/input";
import { employeeRole } from "./schema";
import { emailProof, verifyStaffEmail } from "./lib/staffEmailProof";

type Context = QueryCtx | MutationCtx;
const MAX_ROSTER = 1000;
const DAY = 86400000;

async function employeeFor(ctx: Context, userId: Id<"users">) {
  return ctx.db
    .query("employees")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .unique();
}

// Department permissions come from the school roster on the primary deployment.
async function ownRecord(ctx: Context) {
  const identity = await requireClerkStaffIdentity(ctx);
  if (delegatedStaffRoles(identity) !== null) throw new ConvexError("Use your school sign-in.");
  const user = await currentUser(ctx);
  if (!user || user.status !== "active") throw new ConvexError("An active staff account is required.");
  if (user.roles.length && !user.roles.includes("admin"))
    throw new ConvexError("This account is assigned to school-wide website duties.");
  const employee = await employeeFor(ctx, user._id);
  if (!employee) throw new ConvexError("A verified staff record is required.");
  return { user, employee };
}

async function logChange(
  ctx: MutationCtx,
  actor: Doc<"users">,
  id: Id<"employees">,
  action: string,
  summary: string,
  metadata?: Record<string, string>,
) {
  await writeAudit(ctx, actor, { entityType: "employees", entityId: id, action, summary, metadata });
}

const createEmployeeArgs = {
  name: v.string(),
  email: v.string(),
  staffNumber: v.optional(v.string()),
  designation: v.string(),
  departmentId: v.id("departments"),
  role: employeeRole,
};
export const createEmployee = action({
  args: createEmployeeArgs,
  handler: (ctx, args): Promise<Id<"employees">> =>
    auditedAttempt(ctx, "createEmployee", () =>
      ctx.runMutation(internal.staffPermissions.applyCreateEmployee, args),
    ),
});
export const applyCreateEmployee = internalMutation({
  args: createEmployeeArgs,
  handler: async (ctx, args) => {
    const admin = await requireRole(ctx, ["admin"]);
    const email = normalizedEmail(args.email);
    const staffNumber = args.staffNumber?.trim()
      ? plainText(args.staffNumber, "Staff ID", 1, 60).toUpperCase()
      : undefined;
    if (!(await ctx.db.get("departments", args.departmentId)))
      throw new ConvexError("Choose an existing department.");
    if (
      (await ctx.db
        .query("employees")
        .withIndex("by_email", (q) => q.eq("email", email))
        .first()) ||
      (staffNumber &&
        (await ctx.db
          .query("employees")
          .withIndex("by_number", (q) => q.eq("staffNumber", staffNumber))
          .first()))
    )
      throw new ConvexError("A staff member already uses this email or staff ID.");
    const id = await ctx.db.insert("employees", {
      ...args,
      email,
      staffNumber,
      name: plainText(args.name, "Name", 1, 120),
      designation: plainText(args.designation, "Job title", 1, 100),
      verifiedBy: admin._id,
      verifiedAt: Date.now(),
    });
    await logChange(ctx, admin, id, "employee.verified", "Verified a staff member against school records.", {
      department: args.departmentId,
      role: args.role,
    });
    return id;
  },
});

// The administrator's browser creates a 256-bit secret. Only its SHA-256 digest is stored.
const invitationArgs = { id: v.id("employees"), digest: v.union(v.string(), v.null()) };
export const invitation = action({
  args: invitationArgs,
  handler: (ctx, args): Promise<null> =>
    auditedAttempt(ctx, "invitation", () => ctx.runMutation(internal.staffPermissions.applyInvitation, args)),
});
export const applyInvitation = internalMutation({
  args: invitationArgs,
  handler: async (ctx, { id, digest }) => {
    const admin = await requireRole(ctx, ["admin"]);
    const row = await ctx.db.get("employees", id);
    if (!row || row.userId || row.archivedAt !== undefined)
      throw new ConvexError("Choose a staff member who has not joined.");
    if (digest !== null && !/^[0-9a-f]{64}$/.test(digest)) throw new ConvexError("Invalid invitation.");
    if (
      digest &&
      (await ctx.db
        .query("employees")
        .withIndex("by_invitation", (q) => q.eq("invitationHash", digest))
        .first())
    )
      throw new ConvexError("Create a new invitation code.");
    await ctx.db.patch("employees", id, {
      invitationHash: digest ?? undefined,
      expiresAt: digest ? Date.now() + 7 * DAY : undefined,
    });
    await logChange(
      ctx,
      admin,
      id,
      digest ? "employee.invited" : "employee.invitation_revoked",
      digest ? "Created a seven-day invitation." : "Cancelled an invitation.",
    );
  },
});

const acceptArgs = { code: v.string(), emailProof };
export const accept = action({
  args: acceptArgs,
  handler: (ctx, args): Promise<null> =>
    auditedAttempt(ctx, "accept", () => ctx.runMutation(internal.staffPermissions.applyAccept, args)),
});
export const applyAccept = internalMutation({
  args: acceptArgs,
  handler: async (ctx, { code, emailProof }) => {
    const identity = await requireClerkStaffIdentity(ctx);
    const address = emailProof ? await verifyStaffEmail(identity, emailProof)
      : identity.emailVerified === true || identity.email_verified === true ? identity.email : undefined;
    if (delegatedStaffRoles(identity) !== null || !address)
      throw new ConvexError("Sign in with your verified school-approved email.");
    const user = await currentUser(ctx);
    if (!user || user.status === "suspended")
      throw new ConvexError("This account cannot accept an invitation.");
    if (!/^[0-9a-f]{64}$/.test(code)) throw new ConvexError("This invitation is unavailable.");
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)));
    const digest = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const employee = await ctx.db
      .query("employees")
      .withIndex("by_invitation", (q) => q.eq("invitationHash", digest))
      .unique();
    if (
      !employee ||
      employee.archivedAt !== undefined ||
      employee.userId ||
      !employee.expiresAt ||
      employee.expiresAt <= Date.now() ||
      employee.email !== normalizedEmail(address) ||
      (await employeeFor(ctx, user._id))
    )
      throw new ConvexError("This invitation is unavailable.");
    if (user.status === "active" && user.roles.length && !user.roles.includes("admin")) {
      throw new ConvexError(
        "Ask an administrator to review your existing website permissions before assigning a school role.",
      );
    }
    const sameEmail = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", employee.email))
      .take(2);
    if (sameEmail.length !== 1 || sameEmail[0]._id !== user._id)
      throw new ConvexError("Ask the school to review the account link.");
    await ctx.db.patch("employees", employee._id, {
      userId: user._id,
      invitationHash: undefined,
      expiresAt: undefined,
    });
    // A pending account may carry old staged privileges. Joining only activates the approved employee role.
    await ctx.db.patch("users", user._id, {
      status: "active",
      roles: user.status === "active" ? user.roles : [],
      updatedAt: Date.now(),
    });
    await logChange(ctx, user, employee._id, "employee.joined", "Accepted a staff invitation.", {
      department: employee.departmentId,
    });
  },
});

const assignArgs = {
  id: v.id("employees"),
  role: employeeRole,
  departmentId: v.id("departments"),
  cancelInvitationExpiringAt: v.optional(v.number()),
};
export const assign = action({
  args: assignArgs,
  handler: (ctx, args): Promise<null> =>
    auditedAttempt(ctx, "assign", () => ctx.runMutation(internal.staffPermissions.applyAssign, args)),
});
export const applyAssign = internalMutation({
  args: assignArgs,
  handler: async (ctx, { id, role, departmentId, cancelInvitationExpiringAt }) => {
    const admin = await requireRole(ctx, ["admin"]);
    const employee = await ctx.db.get("employees", id);
    if (!employee || employee.archivedAt !== undefined || !(await ctx.db.get("departments", departmentId)))
      throw new ConvexError("Review the staff member and department.");
    if (employee.userId === admin._id)
      throw new ConvexError("Ask another administrator to change your assignment.");
    if (employee.role === role && employee.departmentId === departmentId) return;
    const pending = employee.invitationHash && (employee.expiresAt ?? 0) > Date.now();
    if ((pending || cancelInvitationExpiringAt !== undefined) &&
        employee.expiresAt !== cancelInvitationExpiringAt)
      throw new ConvexError("Review the latest invitation before changing this assignment.");
    await ctx.db.patch("employees", id, {
      role,
      departmentId,
      invitationHash: undefined,
      expiresAt: undefined,
    });
    await logChange(ctx, admin, id, "employee.assigned", "Changed a staff assignment.", {
      previousRole: employee.role,
      role,
      previousDepartment: employee.departmentId,
      department: departmentId,
    });
    if (pending)
      await logChange(ctx, admin, id, "employee.invitation_revoked", "Cancelled an invitation after changing the assignment.");
  },
});

// An action records a failed, authenticated attempt in its own transaction. A failed
// business mutation rolls back all writes, including any audit entry made inside it.
async function auditedAttempt<T>(ctx: ActionCtx, operation: string, perform: () => Promise<T>): Promise<T> {
  try {
    return await perform();
  } catch (error) {
    await ctx.runMutation(internal.staffPermissions.recordFailure, { operation });
    throw error;
  }
}
export const recordFailure = internalMutation({
  args: { operation: v.string() },
  handler: async (ctx, { operation }) => {
    const actor = await currentUser(ctx);
    if (actor)
      await writeAudit(ctx, actor, {
        action: "employee.change_failed",
        entityType: "employees",
        summary: "Staff permission request was unsuccessful.",
        metadata: { operation, outcome: "failed" },
      });
  },
});

// Return an unclaimed record to the invitation queue without restoring an old code.
export const reopenUnclaimedEmployee = internalMutation({
  args: { id: v.id("employees") },
  handler: async (ctx, { id }) => {
    const employee = await ctx.db.get("employees", id);
    if (!employee || employee.userId) throw new ConvexError("Review the linked account first.");
    if (employee.archivedAt === undefined) return;
    await ctx.db.patch("employees", id, {
      archivedAt: undefined, invitationHash: undefined, expiresAt: undefined,
    });
    await writeAudit(ctx, null, {
      entityType: "employees", entityId: id, action: "employee.reopened",
      summary: "Returned an unclaimed staff record to the invitation queue.",
    });
  },
});

// Owner-only roster maintenance. Explicit IDs keep new sign-ups out of the batch.
export const archiveInactiveRoster = internalMutation({
  args: {
    accounts: v.array(v.id("users")),
    admins: v.array(v.id("users")),
    invitation: v.id("employees"),
  },
  handler: async (ctx, { accounts, admins, invitation }) => {
    if (admins.length !== 2 || accounts.length > 100 ||
        new Set([...accounts, ...admins]).size !== accounts.length + admins.length)
      throw new ConvexError("Review the selected accounts.");
    for (const id of admins) {
      const admin = await ctx.db.get("users", id);
      if (admin?.status !== "active" || admin.archivedAt !== undefined || !admin.roles.includes("admin"))
        throw new ConvexError("Both administrators must remain active.");
    }
    const employee = await ctx.db.get("employees", invitation);
    if (!employee || (employee.userId && !accounts.includes(employee.userId)))
      throw new ConvexError("Review the staff member and linked account.");
    const now = Date.now();
    for (const id of accounts) {
      const user = await ctx.db.get("users", id);
      const linked = await employeeFor(ctx, id);
      if (!user || user.status === "active" || user.roles.length || (linked && linked._id !== invitation))
        throw new ConvexError("Suspend the account and review its assignments first.");
      if (user.archivedAt !== undefined) continue;
      await ctx.db.patch("users", id, { archivedAt: now, status: "suspended", updatedAt: now });
      await writeAudit(ctx, null, {
        entityType: "users", entityId: id, action: "user.archived",
        summary: "Archived an inactive account during school roster maintenance.",
        metadata: { previousStatus: user.status },
      });
    }
    if (employee.archivedAt === undefined) {
      await ctx.db.patch("employees", invitation, {
        archivedAt: now, invitationHash: undefined, expiresAt: undefined,
      });
      await writeAudit(ctx, null, {
        entityType: "employees", entityId: invitation,
        action: employee.userId ? "employee.archived" : "employee.invitation_revoked",
        summary: employee.userId ? "Archived a suspended staff record."
          : "Cancelled the invitation and archived the unclaimed staff record.",
      });
    }
  },
});

export const directory = internalQuery({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["admin"]);
    const [users, employees, departments, programs] = await Promise.all([
      ctx.db.query("users").withIndex("by_archive", q => q.eq("archivedAt", undefined)).take(MAX_ROSTER + 1),
      ctx.db.query("employees").withIndex("by_archive", q => q.eq("archivedAt", undefined)).take(MAX_ROSTER + 1),
      ctx.db.query("departments").take(MAX_ROSTER + 1),
      ctx.db.query("programs").take(MAX_ROSTER + 1),
    ]);
    if (Math.max(users.length, employees.length, departments.length, programs.length) > MAX_ROSTER)
      throw new ConvexError("The directory exceeds the supported school size.");
    const byUser = new Map(employees.map((e) => [e.userId, e]));
    const publicEmployee = (e: Doc<"employees">) => ({
      id: e._id,
      name: e.name,
      departmentId: e.departmentId,
      staffNumber: e.staffNumber,
      designation: e.designation,
      role: e.role,
      expiresAt: e.expiresAt,
      verified: true,
    });
    const accounts = users.map((u) => ({
      id: u._id,
      userId: u._id,
      name: u.name,
      email: u.email,
      status: u.status,
      roles: u.roles,
      employee: byUser.get(u._id) ? publicEmployee(byUser.get(u._id)!) : null,
    }));
    const waiting = employees
      .filter((e) => !e.userId)
      .map((e) => ({
        id: e._id,
        userId: null,
        name: e.name,
        email: e.email,
        status: "pending" as const,
        roles: [],
        employee: publicEmployee(e),
      }));
    return {
      _id: "staff-directory",
      programs: programs.map((p) => ({ id: p._id, name: p.name, departmentId: p.departmentId })),
      rows: [...accounts, ...waiting],
      departments: departments.map((d) => ({ id: d._id, name: d.name })),
    };
  },
});

export const workspace = query({
  args: {},
  handler: async (ctx) => {
    const { user, employee } = await ownRecord(ctx);
    const department = await ctx.db.get("departments", employee.departmentId);
    const lead = employee.role === "hod" || employee.role === "coordinator";
    const programs = lead
      ? await ctx.db
          .query("programs")
          .withIndex("by_department", (q) => q.eq("departmentId", employee.departmentId))
          .take(MAX_ROSTER)
      : [];
    const teachers =
      employee.role === "hod"
        ? await ctx.db
            .query("teachers")
            .withIndex("by_department_status", (q) => q.eq("departmentId", employee.departmentId))
            .take(MAX_ROSTER)
        : [];
    return {
      name: employee.name,
      role: employee.role,
      designation: employee.designation,
      phone: user.phone ?? "",
      department: department?.name,
      description: lead ? department?.description : undefined,
      activities: lead ? department?.responsibilities : undefined,
      programs: programs.map((p) => ({ id: p._id, name: p.name, summary: p.shortDescription })),
      teachers: teachers.map((t) => t.name),
    };
  },
});

const savePhoneArgs = { phone: v.string() };
export const savePhone = action({
  args: savePhoneArgs,
  handler: (ctx, args): Promise<null> =>
    auditedAttempt(ctx, "savePhone", () => ctx.runMutation(internal.staffPermissions.applySavePhone, args)),
});
export const applySavePhone = internalMutation({
  args: savePhoneArgs,
  handler: async (ctx, { phone }) => {
    const { user, employee } = await ownRecord(ctx);
    await ctx.db.patch("users", user._id, { phone: optionalPhone(phone), updatedAt: Date.now() });
    await logChange(ctx, user, employee._id, "employee.profile_updated", "Updated own contact number.");
  },
});

const saveDepartmentArgs = {
  description: v.optional(v.string()),
  activities: v.optional(v.array(v.string())),
};
export const saveDepartment = action({
  args: saveDepartmentArgs,
  handler: (ctx, args): Promise<null> =>
    auditedAttempt(ctx, "saveDepartment", () =>
      ctx.runMutation(internal.staffPermissions.applySaveDepartment, args),
    ),
});
export const applySaveDepartment = internalMutation({
  args: saveDepartmentArgs,
  handler: async (ctx, { description, activities }) => {
    const { user, employee } = await ownRecord(ctx);
    if (
      !["hod", "coordinator"].includes(employee.role) ||
      (description !== undefined && employee.role !== "hod")
    )
      throw new ConvexError("You cannot edit these department details.");
    if (activities && activities.length > 30) throw new ConvexError("Use 30 activities or fewer.");
    if (!(await ctx.db.get("departments", employee.departmentId)))
      throw new ConvexError("Department unavailable.");
    await ctx.db.patch("departments", employee.departmentId, {
      updatedBy: user._id,
      ...(description === undefined ? {} : { description: plainText(description, "Description", 1, 3000) }),
      ...(activities === undefined
        ? {}
        : { responsibilities: activities.map((a) => plainText(a, "Activity", 1, 200)) }),
      updatedAt: Date.now(),
    });
    await logChange(
      ctx,
      user,
      employee._id,
      "employee.department_updated",
      "Updated assigned department information.",
      { department: employee.departmentId },
    );
  },
});

const assignProgramArgs = { id: v.id("programs"), departmentId: v.union(v.id("departments"), v.null()) };
export const assignProgram = action({
  args: assignProgramArgs,
  handler: (ctx, args): Promise<null> =>
    auditedAttempt(ctx, "assignProgram", () =>
      ctx.runMutation(internal.staffPermissions.applyProgramAssignment, args),
    ),
});
export const applyProgramAssignment = internalMutation({
  args: assignProgramArgs,
  handler: async (ctx, { id, departmentId }) => {
    const admin = await requireRole(ctx, ["admin"]);
    const program = await ctx.db.get("programs", id);
    if (!program || (departmentId && !(await ctx.db.get("departments", departmentId))))
      throw new ConvexError("Choose an existing programme and department.");
    await ctx.db.patch("programs", id, {
      departmentId: departmentId ?? undefined,
      updatedBy: admin._id,
      updatedAt: Date.now(),
    });
    await writeAudit(ctx, admin, {
      action: "program.assigned",
      entityType: "programs",
      entityId: id,
      summary: "Changed the department responsible for a programme.",
      metadata: { previousDepartment: program.departmentId ?? "", department: departmentId ?? "" },
    });
  },
});
const programSummaryArgs = { id: v.id("programs"), summary: v.string() };
export const saveProgram = action({
  args: programSummaryArgs,
  handler: (ctx, args): Promise<null> =>
    auditedAttempt(ctx, "saveProgram", () =>
      ctx.runMutation(internal.staffPermissions.applyProgramSummary, args),
    ),
});
export const applyProgramSummary = internalMutation({
  args: programSummaryArgs,
  handler: async (ctx, { id, summary }) => {
    const { user, employee } = await ownRecord(ctx);
    const program = await ctx.db.get("programs", id);
    if (
      !(employee.role === "hod" || employee.role === "coordinator") ||
      program?.departmentId !== employee.departmentId
    )
      throw new ConvexError("You can edit only programmes assigned to your department.");
    await ctx.db.patch("programs", id, {
      shortDescription: plainText(summary, "Programme summary", 1, 500),
      updatedAt: Date.now(),
      updatedBy: user._id,
    });
    await writeAudit(ctx, user, {
      action: "program.summary_updated",
      entityType: "programs",
      entityId: id,
      summary: "Updated the summary of an assigned programme.",
      metadata: { department: employee.departmentId },
    });
  },
});
