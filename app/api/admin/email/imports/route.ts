import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson } from "@/lib/broadcast/http";
import { audit } from "@/lib/broadcast/config";

export const dynamic = "force-dynamic";

const schema = z.object({ fileName: z.string().trim().min(1).max(160), fileType: z.string().max(30) });

/** Creates an empty import; rows arrive in chunks so large files never block the interface or exceed request limits. */
export async function POST(req: Request) {
  return run(async (session) => {
    const body = schema.parse(await readJson(req));
    const imp = await prisma.emailImport.create({ data: { fileName: body.fileName, fileType: body.fileType, createdBy: session.adminUserId } });
    await audit(session.adminUserId, "import.create", "import", imp.id, { fileType: body.fileType });
    return ok({ id: imp.id });
  });
}
