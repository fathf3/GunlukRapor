import { handle, readJson } from "@/lib/http";
import { moveTasks, undoMove } from "@/lib/store";

type MoveBody = { from?: unknown; to?: unknown; taskIds?: unknown; addToSource?: unknown };
type UndoBody = { from?: unknown; taskId?: unknown };

/** Görevleri başka bir güne taşır (erteler). */
export async function POST(req: Request) {
  return handle(async () => {
    const body = (await readJson(req)) as MoveBody;
    const ids = Array.isArray(body.taskIds) ? body.taskIds.map(String) : [];
    const extra = Array.isArray(body.addToSource) ? body.addToSource : [];
    return moveTasks(String(body.from ?? ""), String(body.to ?? ""), ids, extra);
  });
}

/** Taşımayı geri alır. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const body = (await readJson(req)) as UndoBody;
    return undoMove(String(body.from ?? ""), String(body.taskId ?? ""));
  });
}
