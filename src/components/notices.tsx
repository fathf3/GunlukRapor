import { CloudOff, RotateCcw } from "lucide-react";
import { Button } from "./primitives";

/** Veritabanı bağlı değilken ya da bir hata olduğunda gösterilen kart. */
export function ErrorNotice({
  message,
  code,
  onRetry,
}: {
  message: string;
  code?: string;
  onRetry?: () => void;
}) {
  const noDb = code === "NO_DB";
  return (
    <div role="alert" className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start gap-3">
        <CloudOff className="mt-0.5 size-5 shrink-0 text-bad" />
        <div className="min-w-0 space-y-2 text-sm">
          <p className="font-semibold text-ink">{noDb ? "Veritabanı bağlı değil" : "Bir sorun oluştu"}</p>
          <p className="text-ink-2">{message}</p>
          {noDb && (
            <ol className="list-decimal space-y-1 pl-5 text-ink-2">
              <li>Vercel&apos;de projeyi aç → <b>Storage</b> sekmesi → <b>Create Database</b> → <b>Neon</b>.</li>
              <li>Veritabanını bu projeye bağla (Connect Project). <code>DATABASE_URL</code> otomatik eklenir.</li>
              <li><b>Deployments</b> sekmesinden son deploy&apos;u <b>Redeploy</b> et.</li>
            </ol>
          )}
          {onRetry && (
            <Button size="sm" onClick={onRetry} className="mt-1">
              <RotateCcw className="size-3.5" /> Tekrar dene
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
