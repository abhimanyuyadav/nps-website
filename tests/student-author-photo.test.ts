// @vitest-environment node
import { expect,it,vi } from "vitest";
import sharp from "sharp";
const mocks=vi.hoisted(()=>({query:vi.fn(),save:vi.fn()}));
vi.mock("@/lib/auth/student-server",()=>({fetchStudentAuthQuery:mocks.query,fetchStudentAuthAction:mocks.save}));
vi.mock("@/lib/server/form-configuration",()=>({getPublicFormConfiguration:()=>({formServiceSecret:"test-only"})}));
vi.mock("server-only",()=>({}));
import { POST,DELETE } from "@/app/api/student/profile/photo/route";
const endpoint="https://school.example/api/student/profile/photo";
function request(body:Uint8Array<ArrayBuffer>,type:string){return new Request(endpoint,{method:"POST",headers:{origin:"https://school.example","content-type":type},body});}
it("normalizes a photo for a signed-in author, rejects a mislabeled file and supports removal",async()=>{
  mocks.query.mockResolvedValue({id:"test-author"});
  const input=new Uint8Array(await sharp({create:{width:400,height:250,channels:3,background:"purple"}}).png().toBuffer());
  const valid=await POST(request(input,"image/png"));
  expect(valid.status).toBe(200);
  const {photo}=await valid.json();
  expect(await sharp(Buffer.from(photo,"base64")).metadata()).toMatchObject({format:"webp",width:160,height:160});
  expect(mocks.save.mock.calls[0][1]).toMatchObject({photo,profileId:"test-author"});
  expect((await POST(request(input,"image/jpeg"))).status).toBe(400);
  expect((await DELETE(new Request(endpoint,{method:"DELETE",headers:{origin:"https://school.example"}}))).status).toBe(200);
  expect(mocks.save.mock.calls.at(-1)![1].photo).toBe("");
  mocks.query.mockResolvedValue(null);
  expect((await POST(request(input,"image/png"))).status).toBe(401);
});
