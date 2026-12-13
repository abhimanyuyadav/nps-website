import sharp from "sharp";
import { api } from "@/convex/_generated/api";
import { fetchStudentAuthAction, fetchStudentAuthQuery } from "@/lib/auth/student-server";
import { coverJson, sameOrigin } from "@/lib/server/article-covers";
import { readBoundedBody } from "@/lib/server/request-body";
import { getPublicFormConfiguration } from "@/lib/server/form-configuration";
import { signPublicFormPayload } from "@/lib/server/public-forms";

export async function GET() {
  const photo = await fetchStudentAuthQuery(api.studentProfiles.myAuthorPhoto, {});
  const status = await fetchStudentAuthQuery(api.studentProfiles.myPhotoStatus, {});
  return coverJson({ photo, status });
}
async function update(request: Request, remove: boolean) {
  if (!sameOrigin(request)) return coverJson({ error: "Invalid request origin." }, 403);
  const student = await fetchStudentAuthQuery(api.articles.currentStudent, {});
  if (!student) return coverJson({ error: "Please sign in as a student." }, 401);
  const config = getPublicFormConfiguration();
  if (!config) return coverJson({ error: "Photo uploads are temporarily unavailable." }, 503);
  let photo = "";
  if (!remove) {
    try {
      const bytes = await readBoundedBody(request, 4_000_000);
      if (!bytes) throw Error();
      const input = sharp(Buffer.from(bytes), { limitInputPixels: 24000000, failOn: "error" });
      const { format } = await input.metadata();
      if (
        !["jpeg", "webp", "png"].includes(format) ||
        request.headers.get("content-type") !== "image/" + format
      )
        throw Error();
      const output = await input.rotate().resize(160, 160, { fit: "cover" }).webp({ quality: 76 }).toBuffer();
      photo = output.toString("base64");
      if (photo.length > 60000) throw Error();
    } catch {
      return coverJson({ error: "Choose a JPG, PNG or WebP photo under 4 MB." }, 400);
    }
  }
  const payload = { profileId: student.id, photo };
  await fetchStudentAuthAction(api.formActions.saveAuthorPhoto, {
    ...payload,
    ...signPublicFormPayload(config.formServiceSecret, { form: "student-author-photo", ...payload }),
  });
  return coverJson({ photo: photo || null });
}
export const POST = (request: Request) => update(request, false);
export const DELETE = (request: Request) => update(request, true);
