import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  CalendarX,
  Database,
  KeyRound,
  Printer,
  RefreshCw,
  Wifi,
  type LucideIcon,
} from "lucide-react";

import { AdminPage } from "@/components/AdminPage";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n";
import { interpolate } from "@/i18n/interpolate";
import { appUrl } from "@/lib/base-path";
import { clientBuildInfo } from "@/lib/build-info";
import { authFetch } from "@/lib/credential";
import { formatInstant, formatRelative } from "@/lib/dates";
import { readPublicDefaultCredentials } from "@/lib/default-credentials";
import { householdZoneOrBrowser } from "@/lib/household-date";
import { useHouseholdSettings } from "@/lib/householdSettings";
import { cn } from "@/lib/utils";
import { usePluginActive } from "@/plugins/contributions";
import { usePrinterSession } from "@/printing/PrinterSession";
import type {
  BackupListResponse,
  ClientLogPage,
  ClientLogRow,
  ExternalSourcePublic,
  LiveCacheState,
  SystemStatus,
} from "../../shared";
import { navigateAdmin } from "./AdminRoutes";

const RECENT_LOG_ROWS = 20;

const UPTIME_UNITS: ["day" | "hour" | "minute", number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** Whole-second uptime as the two largest non-zero units ("2d 3h"), or seconds under a minute. */
export function formatUptime(totalSeconds: number, locale: string): string {
  const unit = (value: number, name: Intl.NumberFormatOptions["unit"]) =>
    // eslint-disable-next-line ui-policy/debt -- Intl option `style`, not a DOM style attribute
    new Intl.NumberFormat(locale, { style: "unit", unit: name, unitDisplay: "narrow" }).format(
      value
    );
  let remaining = Math.max(0, Math.floor(totalSeconds));
  if (remaining < 60) return unit(remaining, "second");
  const parts: string[] = [];
  for (const [name, size] of UPTIME_UNITS) {
    const value = Math.floor(remaining / size);
    remaining -= value * size;
    if (value > 0) parts.push(unit(value, name));
  }
  return parts.slice(0, 2).join(" ");
}

async function readJson<T>(url: string): Promise<T> {
  const response = await authFetch(url, { credentials: "include" });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
}

/** The newest page of one level, and whether the log holds more of it. */
async function readLevel(
  level: "warn" | "error"
): Promise<{ rows: ClientLogRow[]; more: boolean }> {
  const page = await readJson<Partial<ClientLogPage> | null>(
    `/api/telemetry/client-log?level=${level}`
  );
  return {
    rows: Array.isArray(page?.rows) ? page.rows : [],
    more: typeof page?.nextCursor === "string",
  };
}

/** Reads a fact for the overview; a failure leaves it unknown rather than blocking the page. */
function useFact<T>(read: (() => Promise<T>) | null, attempt: number): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    if (!read) {
      setValue(null);
      return;
    }
    let cancelled = false;
    read().then(
      (next) => {
        if (!cancelled) setValue(next);
      },
      () => {
        if (!cancelled) setValue(null);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [read, attempt]);
  return value;
}

// Each reader checks the shape it needs, so an unexpected answer leaves that fact unknown instead
// of breaking the page.
const readBackups = () =>
  readJson<BackupListResponse>("/api/backups").then((body) => {
    if (!Array.isArray(body?.backups)) throw new Error("backups: unexpected body");
    return body;
  });
const readSources = () =>
  readJson<ExternalSourcePublic[]>("/api/calendar/external-sources").then((body) => {
    if (!Array.isArray(body)) throw new Error("external-sources: unexpected body");
    return body;
  });
const readNetwork = () =>
  readJson<{ cacheState?: LiveCacheState }>("/api/network-devices").then((body) => {
    if (typeof body?.cacheState !== "string") throw new Error("network-devices: unexpected body");
    return body.cacheState;
  });

/** One thing that needs the adult, with the action that fixes it (pattern contract L-3). */
function AttentionItem({
  Icon,
  title,
  description,
  action,
  testId,
}: {
  Icon: LucideIcon;
  title: string;
  description: string;
  action: ReactNode;
  testId: string;
}) {
  return (
    <li
      data-testid={testId}
      className="bg-card flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border px-4 py-3"
    >
      <span
        aria-hidden="true"
        className="bg-warning/20 text-warning-foreground flex size-10 shrink-0 items-center justify-center rounded-xl"
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-control font-semibold">{title}</span>
        <span className="text-muted-foreground text-sm">{description}</span>
      </div>
      {action}
    </li>
  );
}

/** A link to another admin page, drawn as an outline button. */
function PageLink({ path, children }: { path: string; children: ReactNode }) {
  return (
    <Button asChild variant="outline">
      <a
        href={appUrl(path)}
        onClick={(event) => {
          event.preventDefault();
          navigateAdmin(path);
        }}
      >
        {children}
      </a>
    </Button>
  );
}

function Tile({
  label,
  children,
  testId,
}: {
  label: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div
      className="bg-card flex min-w-0 flex-col rounded-2xl border px-4 py-3"
      data-testid={testId}
    >
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="text-control m-0 min-w-0 font-semibold break-words">{children}</dd>
    </div>
  );
}

/** The admin landing page: what needs attention first, each with its fix; then how the
 * household's services are doing, which version runs, and the recent warnings and errors. */
export function AdminOverview({ onOpenTelemetry }: { onOpenTelemetry: () => void }) {
  const { t, language } = useTranslation();
  const timezone = householdZoneOrBrowser(useHouseholdSettings().timezone);
  const locale = language === "es" ? "es-ES" : "en-GB";
  const device = clientBuildInfo();
  const printer = usePrinterSession();
  const backupsActive = usePluginActive("backups");
  const networkActive = usePluginActive("network-devices");
  const [demoCredentials] = useState(() => Object.keys(readPublicDefaultCredentials()).length > 0);
  const [showCredentialSteps, setShowCredentialSteps] = useState(false);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [logs, setLogs] = useState<ClientLogRow[] | null>(null);
  // Counted from the error level on its own, not from the mixed excerpt shown below.
  const [errorCount, setErrorCount] = useState<{ count: number; more: boolean } | null>(null);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const backups = useFact(backupsActive ? readBackups : null, attempt);
  const sources = useFact(readSources, attempt);
  const networkCache = useFact(networkActive ? readNetwork : null, attempt);

  const check = useCallback(async () => {
    setChecking(true);
    setStatusError(null);
    try {
      const body = await readJson<Partial<SystemStatus> | null>("/api/telemetry/system-status");
      if (!body || typeof body.build !== "object" || body.build === null) {
        throw new Error("system-status: unexpected body");
      }
      setStatus(body as SystemStatus);
    } catch {
      setStatus(null);
      setStatusError(t("admin.overview.statusError"));
    } finally {
      setChecking(false);
    }
    try {
      const [warnings, errors] = await Promise.all([readLevel("warn"), readLevel("error")]);
      setErrorCount({ count: errors.rows.length, more: errors.more });
      setLogs(
        [...warnings.rows, ...errors.rows]
          .sort((a, b) => b.receivedAt - a.receivedAt)
          .slice(0, RECENT_LOG_ROWS)
      );
      setLogsError(null);
    } catch {
      setLogsError(t("admin.overview.logs.loadError"));
    }
  }, [t]);

  useEffect(() => {
    void check();
  }, [check]);

  const now = Date.now();
  const unknown = t("admin.overview.unknown");
  const built = (iso: string | null | undefined): string =>
    iso ? formatRelative(Date.parse(iso), now, language) : t("admin.overview.notBuilt");
  const serverSha = status?.build.sha ?? null;
  const sameBuild = device?.sha && serverSha ? device.sha === serverSha : null;

  const enabledSources = (sources ?? []).filter((source) => source.enabled);
  const failingSources = enabledSources.filter((source) => source.consecutiveFailures > 0);
  const printerNeedsPairing =
    printer?.active === true &&
    printer.displayState !== "paired" &&
    printer.displayState !== "printing";
  const latestBackup = backups?.backups[0] ?? null;

  const attention: ReactNode[] = [];
  if (sameBuild === false) {
    attention.push(
      <AttentionItem
        key="version"
        testId="admin-attention-version"
        Icon={RefreshCw}
        title={t("admin.overview.attention.versionTitle")}
        description={t("admin.overview.attention.versionDescription")}
        action={
          <Button type="button" variant="outline" onClick={() => window.location.reload()}>
            {t("admin.overview.attention.reload")}
          </Button>
        }
      />
    );
  }
  if (printerNeedsPairing) {
    attention.push(
      <AttentionItem
        key="printer"
        testId="admin-attention-printer"
        Icon={Printer}
        title={t("admin.overview.attention.printerTitle")}
        description={t("admin.overview.attention.printerDescription")}
        action={
          printer.canPair ? (
            <Button type="button" variant="outline" onClick={() => printer.pair()}>
              {t("admin.overview.attention.printerPair")}
            </Button>
          ) : (
            <PageLink path="/admin/printing">{t("admin.page.printing")}</PageLink>
          )
        }
      />
    );
  }
  if (demoCredentials) {
    attention.push(
      <AttentionItem
        key="credentials"
        testId="admin-attention-credentials"
        Icon={KeyRound}
        title={t("admin.overview.attention.credentialsTitle")}
        description={
          showCredentialSteps
            ? t("admin.overview.attention.credentialsSteps")
            : t("admin.overview.attention.credentialsDescription")
        }
        action={
          <Button
            type="button"
            variant="outline"
            aria-expanded={showCredentialSteps}
            onClick={() => setShowCredentialSteps((shown) => !shown)}
          >
            {t("admin.overview.attention.credentialsHow")}
          </Button>
        }
      />
    );
  }
  if (networkCache === "unconfigured") {
    attention.push(
      <AttentionItem
        key="network"
        testId="admin-attention-network"
        Icon={Wifi}
        title={t("admin.overview.attention.networkTitle")}
        description={t("admin.overview.attention.networkDescription")}
        action={<PageLink path="/admin/network-devices">{t("admin.page.networkDevices")}</PageLink>}
      />
    );
  }
  if (backups?.lastBackupError) {
    attention.push(
      <AttentionItem
        key="backup"
        testId="admin-attention-backup"
        Icon={Database}
        title={t("admin.overview.attention.backupTitle")}
        description={t("admin.overview.attention.backupDescription")}
        action={<PageLink path="/admin/backups">{t("admin.page.backups")}</PageLink>}
      />
    );
  }
  if (failingSources.length > 0) {
    attention.push(
      <AttentionItem
        key="calendars"
        testId="admin-attention-calendars"
        Icon={CalendarX}
        title={t("admin.overview.attention.calendarsTitle")}
        description={failingSources.map((source) => source.name).join(", ")}
        action={<PageLink path="/admin/calendar">{t("admin.page.calendar")}</PageLink>}
      />
    );
  }

  const calendarsText =
    sources === null
      ? "—"
      : enabledSources.length === 0
        ? t("admin.overview.calendarsNone")
        : interpolate(t("admin.overview.calendarsUpToDate"), {
            current: String(enabledSources.length - failingSources.length),
            total: String(enabledSources.length),
          });

  return (
    <AdminPage title={t("admin.page.overview")} className="gap-6" data-testid="admin-overview">
      {attention.length > 0 && (
        <section aria-label={t("admin.overview.attention.label")}>
          <ul className="m-0 flex list-none flex-col gap-3 p-0" data-testid="admin-attention">
            {attention}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="admin-overview-status">
        <h2 id="admin-overview-status" className="text-lg font-semibold">
          {t("admin.overview.status")}
        </h2>
        <ErrorNotice message={statusError} />
        <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile label={t("admin.overview.server")}>
            {status ? (
              <>
                {t("admin.overview.running")}
                {typeof status.uptimeSeconds === "number" && (
                  <>
                    {", "}
                    <span data-testid="admin-overview-uptime">
                      {formatUptime(status.uptimeSeconds, locale)}
                    </span>
                  </>
                )}
              </>
            ) : statusError ? (
              t("admin.overview.unreachable")
            ) : (
              "…"
            )}
          </Tile>
          {backupsActive && (
            <Tile label={t("admin.overview.lastBackup")} testId="admin-overview-backup">
              {backups === null
                ? "—"
                : latestBackup
                  ? formatRelative(latestBackup.createdAt, now, language)
                  : t("admin.overview.noBackup")}
            </Tile>
          )}
          <Tile label={t("admin.overview.calendars")} testId="admin-overview-calendars">
            {calendarsText}
          </Tile>
          <Tile label={t("admin.overview.logErrors")} testId="admin-overview-errors">
            {errorCount === null
              ? "—"
              : errorCount.count === 0
                ? t("admin.overview.logErrorsNone")
                : `${errorCount.count}${errorCount.more ? "+" : ""}`}
          </Tile>
        </dl>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="admin-overview-version">
        <div className="flex min-h-[var(--control-height)] items-center justify-between gap-2">
          <h2 id="admin-overview-version" className="text-lg font-semibold">
            {t("admin.overview.version")}
          </h2>
          <Button
            type="button"
            variant="outline"
            data-testid="admin-overview-check"
            disabled={checking}
            onClick={() => {
              void check();
              setAttempt((value) => value + 1);
            }}
          >
            <RefreshCw aria-hidden="true" />
            {t("admin.overview.checkNow")}
          </Button>
        </div>
        <dl className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Tile label={t("admin.overview.server")}>
            <span className="font-mono">{serverSha ?? unknown}</span>
            {status?.build.subject && (
              <span className="text-muted-foreground block text-sm font-normal">
                {status.build.subject}
              </span>
            )}
            {status && (
              <span className="text-muted-foreground block text-sm font-normal">
                {built(status.build.builtAt)}
              </span>
            )}
          </Tile>
          <Tile label={t("admin.page.screen")}>
            <span className="font-mono">{device?.sha ?? unknown}</span>
            {sameBuild !== null && (
              <span
                data-testid="admin-overview-build-match"
                aria-live="polite"
                className={cn("font-normal", sameBuild ? "text-success" : "text-destructive")}
              >
                {", "}
                {sameBuild ? t("admin.overview.matches") : t("admin.overview.differs")}
              </span>
            )}
            <span className="text-muted-foreground block text-sm font-normal">
              {built(device?.builtAt)}
            </span>
          </Tile>
        </dl>
      </section>

      <section className="flex min-w-0 flex-col gap-2" aria-labelledby="admin-overview-logs">
        <div className="flex min-h-[var(--control-height)] items-center justify-between gap-2">
          <h2 id="admin-overview-logs" className="text-lg font-semibold">
            {t("admin.overview.logs.title")}
          </h2>
          <Button type="button" variant="outline" onClick={onOpenTelemetry}>
            {t("admin.page.telemetry")}
          </Button>
        </div>
        <ErrorNotice message={logsError} />
        <div className="bg-card rounded-2xl border">
          {logs === null ? (
            !logsError && <p className="text-muted-foreground p-4">…</p>
          ) : logs.length === 0 ? (
            <p className="text-muted-foreground p-4">{t("admin.overview.logs.empty")}</p>
          ) : (
            <ul
              className="divide-border m-0 list-none divide-y p-0"
              data-testid="admin-overview-logs"
            >
              {logs.map((row) => (
                <li key={row.id} className="flex flex-col gap-1 px-4 py-3">
                  <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-semibold uppercase",
                        row.level === "error"
                          ? "bg-destructive text-primary-foreground"
                          : "bg-warning/25 text-warning-foreground"
                      )}
                    >
                      {row.level}
                    </span>
                    <span className="font-mono">{row.component}</span>
                    <time dateTime={new Date(row.receivedAt).toISOString()}>
                      {formatInstant(row.receivedAt, language, timezone, "dateTime")}
                    </time>
                  </div>
                  <p className="text-control break-words">{row.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </AdminPage>
  );
}
