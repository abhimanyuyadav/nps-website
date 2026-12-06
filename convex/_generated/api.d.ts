/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as archiveAccess from "../archiveAccess.js";
import type * as articleAdmin from "../articleAdmin.js";
import type * as articleCoverDrafts from "../articleCoverDrafts.js";
import type * as articles from "../articles.js";
import type * as assistant from "../assistant.js";
import type * as assistantAdmin from "../assistantAdmin.js";
import type * as assistantData from "../assistantData.js";
import type * as auth from "../auth.js";
import type * as content from "../content.js";
import type * as copyMaintenance from "../copyMaintenance.js";
import type * as crons from "../crons.js";
import type * as formActions from "../formActions.js";
import type * as forms from "../forms.js";
import type * as history from "../history.js";
import type * as lib_historyFields from "../lib/historyFields.js";
import type * as http from "../http.js";
import type * as jobs from "../jobs.js";
import type * as lib_aiRetry from "../lib/aiRetry.js";
import type * as lib_articleValidators from "../lib/articleValidators.js";
import type * as lib_articles from "../lib/articles.js";
import type * as lib_assistantSignature from "../lib/assistantSignature.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_input from "../lib/input.js";
import type * as lib_jobs from "../lib/jobs.js";
import type * as lib_metrics from "../lib/metrics.js";
import type * as lib_newsletter from "../lib/newsletter.js";
import type * as lib_pendingArticleCover from "../lib/pendingArticleCover.js";
import type * as lib_rateLimit from "../lib/rateLimit.js";
import type * as lib_schoolContent from "../lib/schoolContent.js";
import type * as lib_schoolFormFields from "../lib/schoolFormFields.js";
import type * as lib_schoolRetention from "../lib/schoolRetention.js";
import type * as lib_secrets from "../lib/secrets.js";
import type * as lib_studentAuth from "../lib/studentAuth.js";
import type * as lib_validators from "../lib/validators.js";
import type * as media from "../media.js";
import type * as uploadGate from "../uploadGate.js";
import type * as uploadInspect from "../uploadInspect.js";
import type * as staffPermissions from "../staffPermissions.js";
import type * as recordAccess from "../recordAccess.js";
import type * as schoolForms from "../schoolForms.js";
import type * as seed from "../seed.js";
import type * as studentProfiles from "../studentProfiles.js";
import type * as users from "../users.js";
import type * as workflowEvents from "../workflowEvents.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  archiveAccess: typeof archiveAccess;
  articleAdmin: typeof articleAdmin;
  articleCoverDrafts: typeof articleCoverDrafts;
  articles: typeof articles;
  assistant: typeof assistant;
  assistantAdmin: typeof assistantAdmin;
  assistantData: typeof assistantData;
  auth: typeof auth;
  content: typeof content;
  copyMaintenance: typeof copyMaintenance;
  crons: typeof crons;
  formActions: typeof formActions;
  forms: typeof forms;
  history: typeof history;
  "lib/historyFields": typeof lib_historyFields;
  http: typeof http;
  jobs: typeof jobs;
  "lib/aiRetry": typeof lib_aiRetry;
  "lib/articleValidators": typeof lib_articleValidators;
  "lib/articles": typeof lib_articles;
  "lib/assistantSignature": typeof lib_assistantSignature;
  "lib/audit": typeof lib_audit;
  "lib/auth": typeof lib_auth;
  "lib/input": typeof lib_input;
  "lib/jobs": typeof lib_jobs;
  "lib/metrics": typeof lib_metrics;
  "lib/newsletter": typeof lib_newsletter;
  "lib/pendingArticleCover": typeof lib_pendingArticleCover;
  "lib/rateLimit": typeof lib_rateLimit;
  "lib/schoolContent": typeof lib_schoolContent;
  "lib/schoolFormFields": typeof lib_schoolFormFields;
  "lib/schoolRetention": typeof lib_schoolRetention;
  "lib/secrets": typeof lib_secrets;
  "lib/studentAuth": typeof lib_studentAuth;
  "lib/validators": typeof lib_validators;
  media: typeof media;
  uploadGate: typeof uploadGate;
  uploadInspect: typeof uploadInspect;
  staffPermissions: typeof staffPermissions;
  recordAccess: typeof recordAccess;
  schoolForms: typeof schoolForms;
  seed: typeof seed;
  studentProfiles: typeof studentProfiles;
  users: typeof users;
  workflowEvents: typeof workflowEvents;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  agent: import("@convex-dev/agent/_generated/component.js").ComponentApi<"agent">;
  betterAuth: import("../betterAuth/_generated/component.js").ComponentApi<"betterAuth">;
};
