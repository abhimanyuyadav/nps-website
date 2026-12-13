"use client";
import { scrollToLinkedEditor } from "@/lib/admin/editor-anchor";

import { useAction, useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { useClerk, useUser } from "@clerk/nextjs";
import { LoaderCircle, Save, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ADMIN_ACCESS_ROLES } from "@/lib/admin/authorization";
import { api } from "@/convex/_generated/api";
import { AdminFeatureGate } from "./admin-gate";
import { adminApi, mediaApi } from "./convex-api";
import { Feedback, LoadingPanel, inputClass, primaryButtonClass } from "./ui";

type SettingsForm = {
  schoolName: string;
  shortName: string;
  tagline: string;
  description: string;
  logoId: string;
  logoUrl: string;
  faviconId: string;
  faviconUrl: string;
  academicYear: string;
  timezone: string;
  address: string;
  city: string;
  country: string;
  phone: string;
  secondaryPhone: string;
  email: string;
  mapUrl: string;
  officeHours: string;
  facebook: string;
  instagram: string;
  youtube: string;
  linkedin: string;
  x: string;
  seoTitle: string;
  seoDescription: string;
  seoImageUrl: string;
  noIndex: boolean;
  admissionsOpen: boolean;
  assistantEnabled: boolean;
  maintenanceMode: boolean;
};

const empty: SettingsForm = {
  schoolName: "Nepal Police School",
  shortName: "NPS",
  tagline: "",
  description: "",
  logoId: "",
  logoUrl: "",
  faviconId: "",
  faviconUrl: "",
  academicYear: "",
  timezone: "Asia/Kathmandu",
  address: "",
  city: "Garuda",
  country: "Nepal",
  phone: "",
  secondaryPhone: "",
  email: "",
  mapUrl: "",
  officeHours: "",
  facebook: "",
  instagram: "",
  youtube: "",
  linkedin: "",
  x: "",
  seoTitle: "",
  seoDescription: "",
  seoImageUrl: "",
  noIndex: false,
  admissionsOpen: false,
  assistantEnabled: false,
  maintenanceMode: false,
};

export function SettingsManager() {
  return (
    <AdminFeatureGate requiredRoles={ADMIN_ACCESS_ROLES.adminOnly}>
      <SettingsData />
      <AdminSignInSecurity />
      <SecurityInbox />
      <SecurityInbox secondary />
    </AdminFeatureGate>
  );
}

function AdminSignInSecurity() {
  const { isLoaded, user } = useUser();
  const { openUserProfile } = useClerk();
  return (
    <div className="mt-6">
      <SettingsSection
        id="security"
        title="Your sign-in security"
        description="Each administrator sets up their own authenticator app. Open your account settings and choose Security."
      >
        <p className="self-center text-sm" aria-live="polite">
          {!isLoaded || !user
            ? "Checking your account…"
            : user.totpEnabled
              ? "Authenticator app enabled for your account."
              : "Authenticator app has not been set up for your account."}
        </p>
        <div>
          <button
            type="button"
            className={primaryButtonClass}
            disabled={!isLoaded || !user}
            onClick={() => openUserProfile()}
          >
            Open my account settings
          </button>
        </div>
      </SettingsSection>
    </div>
  );
}

function SecurityInbox({ secondary = false }: { secondary?: boolean }) {
  const selector = secondary ? { secondary: true as const } : {};
  const saved = useQuery(api.admin.getSecurityInbox, selector);
  const status=useQuery(api.admin.securityMailStatus,selector);
  const send=useAction(api.admin.testSecurityInbox);
  const confirm=useMutation(api.admin.confirmSecurityInbox);
  const save = useMutation(api.admin.setSecurityInbox);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [code,setCode]=useState("");
  const [expired, setExpired] = useState<number | null>(null);
  const expiresAt = status?.expiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setTimeout(() => {
      setExpired(expiresAt);
      setCode("");
      setFeedback({ kind: "error", text: "This code expired. Send a new test email." });
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expiresAt]);
  async function test(check:boolean){
    if (busy || draft !== null) return;
    if (check && !/^[a-f0-9]{12}$/.test(code)) {
      setFeedback({ kind: "error", text: "Enter all 12 characters from the latest email for this inbox. Use 0–9 and A–F." });
      return;
    }
    setBusy(true);setFeedback(null);
    try{
      const ok=check?await confirm({...selector,code}):await send(selector);
      if(ok || !check)setCode("");
      setFeedback({kind:ok?"success":"error",text:check
        ? ok?"Security inbox confirmed.":"This code is incorrect or expired. Use the latest email for this address."
        : ok?"Check the latest email for this address. Enter the 12 characters here within 15 minutes.":"Delivery could not be confirmed. Check School email settings and request a new code."});
    }catch{
      setFeedback({kind:"error", text:check
        ? "Confirmation was not saved. Check your connection and try again later."
        : "No new code was confirmed. Check your connection. The school can request three tests per hour."});
    }
    finally{setBusy(false);}
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (draft === null || busy) return;
    setBusy(true);
    try {
      await save({ ...selector, email: draft.trim() });
      setCode("");
      setDraft(null);
      setFeedback({
        kind: "success",
        text: draft.trim() ? "Security contact saved." : "Security contact cleared.",
      });
    } catch (error) {
      setFeedback({ kind: "error", text: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="mt-6">
      <SettingsSection
        id={secondary ? "second-alerts" : "alerts"}
        title={secondary ? "Second security inbox" : "Security alerts"}
        description={secondary
          ? "Optional. Confirm a different address here to receive the same staff access alerts."
          : "Confirm the school inbox to get alerts about staff invitations and access changes. These alerts are separate from hosting alerts."}
      >
        <label className="block text-sm font-bold">
          {secondary ? "Second security email (optional)" : "School security email (optional)"}
          <input
            className={inputClass}
            type="email"
            placeholder="security@your-school.example"
            value={draft ?? saved ?? ""}
            disabled={saved === undefined || busy}
            onChange={(event) => {
              setDraft(event.target.value);
              setFeedback(null);
            }}
          />
        </label>
        <div className="self-end">
          <button className={primaryButtonClass} disabled={draft === null || busy || saved === undefined}>
            {secondary ? "Save second contact" : "Save security contact"}
          </button>
        </div>
        <p className="text-sm sm:col-span-2" aria-live="polite">
          {!status ? "Checking email settings…" : status.verified && status.connected
            ? "Inbox confirmed. Staff access alerts are set up."
            : secondary ? "Alerts to the second inbox are off." : "Staff access alerts are off."}
          {status && !status.connected && <> Check <Link className="underline" href="/admin/forms">Forms → School email settings</Link> and the email service connection.</>}
        </p>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="button" className={primaryButtonClass} disabled={busy||!saved||draft!==null||!status?.connected} onClick={()=>test(false)}>{secondary ? "Test second inbox" : "Send test email"}</button>
          {status?.connected && status.awaiting && expiresAt !== expired && draft === null && <>
            <input aria-label={secondary ? "Second inbox confirmation code" : "Email confirmation code"} className={inputClass} placeholder="Code from email" autoComplete="off" value={code} disabled={busy} autoCapitalize="none" spellCheck={false}
              onChange={e => {
                setCode(e.target.value.replace(/\s/g, "").toLowerCase());
                setFeedback(null);
              }}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void test(true);
                }
              }}/>
            <button type="button" className={primaryButtonClass} disabled={busy||draft!==null} onClick={()=>test(true)}>{secondary ? "Confirm second inbox" : "Confirm inbox"}</button>
          </>}
        </div>
        {feedback && <Feedback kind={feedback.kind}>{feedback.text}</Feedback>}
      </SettingsSection>
    </form>
  );
}

function SettingsData() {
  const settings = useQuery(adminApi.getSiteSettings, {});
  if (settings === undefined) return <LoadingPanel label="Loading site settings" />;
  return <SettingsEditor settings={settings} />;
}

function SettingsEditor({ settings }: { settings: Record<string, unknown> | null }) {
  const update = useMutation(adminApi.updateSiteSettings);
  const [form, setForm] = useState(() => fromSettings(settings));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      if (!form.schoolName.trim()) throw new Error("School name is required.");
      await update({ settings: toSettings(form) });
      setFeedback({
        kind: "success",
        text: "Settings saved. You can see the change in the activity log.",
      });
    } catch (caught) {
      setFeedback({ kind: "error", text: errorMessage(caught) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-6">
      {feedback && <Feedback kind={feedback.kind}>{feedback.text}</Feedback>}
      <SettingsSection
        id="details"
        title="School details"
        description="Set the school name, description, and academic year used on the website."
      >
        <Field
          label="School name"
          value={form.schoolName}
          set={(value) => set("schoolName", value)}
          required
        />
        <Field label="Short name" value={form.shortName} set={(value) => set("shortName", value)} required />
        <Field
          label="School motto or short phrase"
          value={form.tagline}
          set={(value) => set("tagline", value)}
          required
        />
        <Field
          label="Academic year"
          value={form.academicYear}
          set={(value) => set("academicYear", value)}
          required
        />
        <Field label="Time zone" value={form.timezone} set={(value) => set("timezone", value)} required />
        <TextArea
          label="School description"
          value={form.description}
          set={(value) => set("description", value)}
          required
        />
        <BrandMediaFields form={form} set={set} />
      </SettingsSection>
      <SettingsSection
        id="contact"
        title="Contact information"
        description="Use the school’s official contact details. You can leave phone and email blank."
      >
        <Field label="Street address" value={form.address} set={(value) => set("address", value)} required />
        <Field label="City" value={form.city} set={(value) => set("city", value)} required />
        <Field label="Country" value={form.country} set={(value) => set("country", value)} required />
        <Field label="Primary phone (optional)" value={form.phone} set={(value) => set("phone", value)} />
        <Field
          label="Secondary phone"
          value={form.secondaryPhone}
          set={(value) => set("secondaryPhone", value)}
        />
        <Field
          label="Public email (optional)"
          value={form.email}
          set={(value) => set("email", value)}
          type="email"
        />
        <Field label="Office hours" value={form.officeHours} set={(value) => set("officeHours", value)} />
        <Field label="Map link" value={form.mapUrl} set={(value) => set("mapUrl", value)} type="url" />
      </SettingsSection>
      <SettingsSection
        id="social"
        title="Social media links"
        description="Add only official accounts that school staff check regularly."
      >
        <Field label="Facebook" value={form.facebook} set={(value) => set("facebook", value)} type="url" />
        <Field label="Instagram" value={form.instagram} set={(value) => set("instagram", value)} type="url" />
        <Field label="YouTube" value={form.youtube} set={(value) => set("youtube", value)} type="url" />
        <Field label="LinkedIn" value={form.linkedin} set={(value) => set("linkedin", value)} type="url" />
        <Field label="X / Twitter" value={form.x} set={(value) => set("x", value)} type="url" />
      </SettingsSection>
      <SettingsSection
        id="seo"
        title="Search and sharing"
        description="Pages use these details in search results unless they have their own."
      >
        <Field
          label="Default title for search results"
          value={form.seoTitle}
          set={(value) => set("seoTitle", value)}
        />
        <Field
          label="Link to the photo for shared pages"
          value={form.seoImageUrl}
          set={(value) => set("seoImageUrl", value)}
          inputMode="url"
        />
        <TextArea
          label="Default description for search results"
          value={form.seoDescription}
          set={(value) => set("seoDescription", value)}
        />
        <Toggle
          label="Ask search engines to hide the school website"
          description="Use this for a private test site. Leave it off on the live school website."
          checked={form.noIndex}
          set={(value) => set("noIndex", value)}
        />
      </SettingsSection>
      <SettingsSection
        id="features"
        title="Website features"
        description="These settings affect what visitors can see and do."
      >
        <Toggle
          label="Admissions are open"
          description="Shows families how to apply on the admissions pages."
          checked={form.admissionsOpen}
          set={(value) => set("admissionsOpen", value)}
        />
        <Toggle
          label="AI assistant enabled"
          description="Lets visitors ask questions when the AI service is set up."
          checked={form.assistantEnabled}
          set={(value) => set("assistantEnabled", value)}
        />
        <Toggle
          label="Maintenance mode"
          description="Turn this on during planned website maintenance."
          checked={form.maintenanceMode}
          set={(value) => set("maintenanceMode", value)}
        />
      </SettingsSection>
      {form.maintenanceMode && (
        <Feedback kind="info">
          <span className="flex gap-2">
            <ShieldAlert className="shrink-0" size={17} /> Maintenance mode is on. Check what visitors will
            see before you save.
          </span>
        </Feedback>
      )}
      <div className="sticky bottom-2 flex justify-end rounded-2xl border border-slate-200 bg-white/95 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] shadow-xl backdrop-blur sm:bottom-4 sm:p-4">
        <button disabled={busy} className={`${primaryButtonClass} w-full sm:w-auto`}>
          {busy ? <LoaderCircle className="animate-spin" size={17} /> : <Save size={17} />}
          {busy ? "Saving settings…" : "Save site settings"}
        </button>
      </div>
    </form>
  );
}

function BrandMediaFields({
  form,
  set,
}: {
  form: SettingsForm;
  set: <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) => void;
}) {
  const { results, status, loadMore } = usePaginatedQuery(mediaApi.listMedia, {}, { initialNumItems: 100 });
  const images = results.filter((item) => String(item.mimeType ?? "").startsWith("image/"));
  return (
    <div className="grid gap-5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2 sm:grid-cols-2">
      <MediaField
        id="school-logo"
        label="Logo at the top of the website"
        value={form.logoId}
        url={form.logoUrl}
        items={images}
        setValue={(value) => set("logoId", value)}
        setUrl={(value) => set("logoUrl", value)}
      />
      <MediaField
        id="site-favicon"
        label="Small icon in the browser tab"
        value={form.faviconId}
        url={form.faviconUrl}
        items={images}
        setValue={(value) => set("faviconId", value)}
        setUrl={(value) => set("faviconUrl", value)}
      />
      <div className="flex flex-wrap items-center gap-3 text-xs sm:col-span-2">
        <Link href="/admin/media" className="font-bold text-sky-800 underline underline-offset-4">
          Upload a new image in Media
        </Link>
        {status === "CanLoadMore" && (
          <button type="button" onClick={() => loadMore(100)} className="font-bold text-sky-800">
            Load more media
          </button>
        )}
      </div>
    </div>
  );
}

function MediaField({
  id,
  label,
  value,
  url,
  items,
  setValue,
  setUrl,
}: {
  id: string;
  label: string;
  value: string;
  url: string;
  items: Array<Record<string, unknown>>;
  setValue: (value: string) => void;
  setUrl: (value: string) => void;
}) {
  return (
    <div ref={scrollToLinkedEditor} id={id} className="scroll-mt-24">
      <label className="block text-sm font-bold">
        {label} from Media
        <select value={value} onChange={(event) => setValue(event.target.value)} className={inputClass}>
          <option value="">No uploaded image selected</option>
          {value && !items.some((item) => item.storageId === value) && (
            <option value={value}>Current uploaded image</option>
          )}
          {items.map((item) => (
            <option key={String(item._id)} value={String(item.storageId)}>
              {String(item.fileName ?? "Uploaded image")}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 block text-xs font-bold text-slate-600">
        Or enter a link to the image
        <input
          type="text"
          inputMode="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          className={inputClass}
          placeholder="/media/image.png or https://….convex.cloud/…"
        />
      </label>
      <p className="mt-2 text-xs leading-5 text-slate-500">
        Use a school image path starting with / or a secure Convex image link. An uploaded image takes
        priority.
      </p>
    </div>
  );
}

function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (window.location.hash === "#" + id) document.getElementById(id)?.scrollIntoView();
  }, [id]);
  return (
    <section
      ref={scrollToLinkedEditor}
      id={id}
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-lg font-black">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}
function Field({
  label,
  value,
  set,
  required,
  type = "text",
  inputMode,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  required?: boolean;
  type?: "text" | "email" | "url";
  inputMode?: "url";
}) {
  return (
    <label className="block text-sm font-bold">
      {label}
      <input
        className={inputClass}
        value={value}
        onChange={(event) => set(event.target.value)}
        required={required}
        type={type}
        inputMode={inputMode}
      />
    </label>
  );
}
function TextArea({
  label,
  value,
  set,
  required,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-bold sm:col-span-2">
      {label}
      <textarea
        className={inputClass}
        value={value}
        onChange={(event) => set(event.target.value)}
        required={required}
        rows={4}
      />
    </label>
  );
}
function Toggle({
  label,
  description,
  checked,
  set,
}: {
  label: string;
  description: string;
  checked: boolean;
  set: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => set(event.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-500"
      />
      <span className="min-w-0">
        <b className="block text-sm">{label}</b>
        <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
      </span>
    </label>
  );
}
function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function fromSettings(value: Record<string, unknown> | null): SettingsForm {
  const source = value ?? {};
  const contact = object(source.contact);
  const social = object(source.social);
  const seo = object(source.seo);
  const string = (item: unknown, fallback = "") => (typeof item === "string" ? item : fallback);
  return {
    schoolName: string(source.schoolName, empty.schoolName),
    shortName: string(source.shortName, empty.shortName),
    tagline: string(source.tagline),
    description: string(source.description),
    logoId: string(source.logoId),
    logoUrl: string(source.logoUrl),
    faviconId: string(source.faviconId),
    faviconUrl: string(source.faviconUrl),
    academicYear: string(source.academicYear),
    timezone: string(source.timezone, empty.timezone),
    address: string(contact.address),
    city: string(contact.city, empty.city),
    country: string(contact.country, empty.country),
    phone: string(contact.phone),
    secondaryPhone: string(contact.secondaryPhone),
    email: string(contact.email),
    mapUrl: string(contact.mapUrl),
    officeHours: string(contact.officeHours),
    facebook: string(social.facebook),
    instagram: string(social.instagram),
    youtube: string(social.youtube),
    linkedin: string(social.linkedin),
    x: string(social.x),
    seoTitle: string(seo.title),
    seoDescription: string(seo.description),
    seoImageUrl: string(seo.imageUrl),
    noIndex: Boolean(seo.noIndex),
    admissionsOpen: Boolean(source.admissionsOpen),
    assistantEnabled: Boolean(source.assistantEnabled),
    maintenanceMode: Boolean(source.maintenanceMode),
  };
}
function optional(value: string) {
  return value.trim() || undefined;
}
function toSettings(form: SettingsForm): Record<string, unknown> {
  return {
    schoolName: form.schoolName.trim(),
    shortName: form.shortName.trim(),
    tagline: form.tagline.trim(),
    description: form.description.trim(),
    logoId: optional(form.logoId),
    logoUrl: optional(form.logoUrl),
    faviconId: optional(form.faviconId),
    faviconUrl: optional(form.faviconUrl),
    contact: {
      address: form.address.trim(),
      city: form.city.trim(),
      country: form.country.trim(),
      phone: form.phone.trim(),
      secondaryPhone: optional(form.secondaryPhone),
      email: form.email.trim(),
      mapUrl: optional(form.mapUrl),
      officeHours: optional(form.officeHours),
    },
    social: {
      facebook: optional(form.facebook),
      instagram: optional(form.instagram),
      youtube: optional(form.youtube),
      linkedin: optional(form.linkedin),
      x: optional(form.x),
    },
    seo: {
      title: optional(form.seoTitle),
      description: optional(form.seoDescription),
      imageUrl: optional(form.seoImageUrl),
      noIndex: form.noIndex,
    },
    academicYear: form.academicYear.trim(),
    timezone: form.timezone.trim(),
    admissionsOpen: form.admissionsOpen,
    assistantEnabled: form.assistantEnabled,
    maintenanceMode: form.maintenanceMode,
  };
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Settings could not be saved. Try again.";
}
