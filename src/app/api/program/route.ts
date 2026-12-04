import { handle, readJson } from "@/lib/http";
import { getProgram, resetProgram, saveProgram } from "@/lib/store";

export async function GET() {
  return handle(() => getProgram());
}

export async function PUT(req: Request) {
  return handle(async () => saveProgram(await readJson(req)));
}

/** Excel'den gelen varsayılan programa döner. */
export async function DELETE() {
  return handle(() => resetProgram());
}
