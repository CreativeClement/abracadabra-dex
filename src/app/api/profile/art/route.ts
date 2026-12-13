import { maxBytes } from "@/lib/profile";
import { readBody, validateArt, ProfileError } from "@/lib/server/art";

export async function POST(request: Request) {
  const field = new URL(request.url).searchParams.get("field");
  if (field !== "logo" && field !== "banner") return Response.json({error:"Invalid field."},{status:400});
  try {
    const art = await validateArt(await readBody(request,maxBytes),field);
    return Response.json({art},{headers:{"Cache-Control":"no-store"}});
  } catch (error) {
    return Response.json({error:error instanceof ProfileError ? error.message : "Image check unavailable."},{status:422});
  }
}
