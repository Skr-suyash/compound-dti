import { lensApi } from "@/server/lens/router";

async function handler(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  return lensApi(request, (await context.params).path);
}
export { handler as GET, handler as POST, handler as PUT, handler as PATCH };
