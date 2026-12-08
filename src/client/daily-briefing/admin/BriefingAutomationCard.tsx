import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n";
import { authFetch } from "@/lib/credential";
import { LocalizedApiError, responseMessage } from "@/lib/api-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckboxField } from "@/components/CheckboxField";
import { ErrorNotice } from "@/components/ErrorNotice";
import { SaveBar } from "@/components/SaveBar";
import { AUTO_PRINT_CHANGED_EVENT } from "@/printing/printerStatus";
import { saveBarLabel } from "@/admin/saveBarLabel";
import { DraftNotice, useUnsavedChanges } from "@/admin/unsavedChanges";

export interface AutomationSettings {
  generationTime: string;
  autoPrintBound: boolean;
}

/** Household-wide automatic generation (spec D10). The save bar appears only while the draft
 * differs from the stored values (pattern contract S-2). The trigger is sent as a BINDING
 * ("morning_complete" | null). */
export function BriefingAutomationCard({
  stored,
  onSaved,
}: {
  stored: AutomationSettings;
  onSaved: (next: AutomationSettings) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState(stored);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Adopt new stored values (after a save) — never on mount, where a late passive effect could
  // wipe an edit made right after the card appeared.
  const shown = useRef(stored);
  useEffect(() => {
    if (
      shown.current.generationTime === stored.generationTime &&
      shown.current.autoPrintBound === stored.autoPrintBound
    ) {
      return;
    }
    shown.current = stored;
    setDraft(stored);
  }, [stored.generationTime, stored.autoPrintBound]);

  const changes =
    (draft.generationTime !== stored.generationTime ? 1 : 0) +
    (draft.autoPrintBound !== stored.autoPrintBound ? 1 : 0);

  function discard() {
    setDraft(stored);
    setError(null);
  }

  const { draft: kept, clearDraft } = useUnsavedChanges({
    changes,
    discard,
    draftKey: "daily-briefing-schedule",
    draftValue: draft,
  });

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const response = await authFetch("/api/daily-briefing/settings", {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          generationTime: draft.generationTime,
          autoPrintTrigger: draft.autoPrintBound ? "morning_complete" : null,
        }),
      });
      if (!response.ok) {
        throw new LocalizedApiError(
          await responseMessage(response, t("dailyBriefing.admin.settingsSaveError"))
        );
      }
      const snapshot = (await response.json()) as {
        generationTime: string;
        autoPrintTrigger: "morning_complete" | null;
      };
      onSaved({
        generationTime: snapshot.generationTime,
        autoPrintBound: snapshot.autoPrintTrigger === "morning_complete",
      });
      // The top bar's printer slot depends on auto-print; it stays mounted across admin.
      window.dispatchEvent(new Event(AUTO_PRINT_CHANGED_EVENT));
    } catch (cause) {
      setError(
        cause instanceof LocalizedApiError
          ? cause.message
          : t("dailyBriefing.admin.settingsSaveError")
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="daily-briefing-admin-settings">
      <CardHeader>
        <CardTitle>{t("dailyBriefing.admin.automationTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {kept && (
          <DraftNotice
            onRestore={() => {
              setDraft(kept);
              clearDraft();
            }}
            onDiscard={clearDraft}
          />
        )}
        <ErrorNotice message={error} data-testid="daily-briefing-admin-settings-error" />
        <Label className="flex flex-col items-start gap-1">
          {t("dailyBriefing.admin.generationTimeLabel")}
          <Input
            type="time"
            data-testid="daily-briefing-admin-generation-time"
            value={draft.generationTime}
            disabled={saving}
            onChange={(event) => setDraft({ ...draft, generationTime: event.target.value })}
            className="w-32"
          />
        </Label>
        <CheckboxField
          data-testid="daily-briefing-admin-trigger-binding"
          checked={draft.autoPrintBound}
          disabled={saving}
          onChange={(checked) => setDraft({ ...draft, autoPrintBound: checked })}
          label={t("dailyBriefing.admin.autoPrintLabel")}
        />
        <p className="text-sm text-muted-foreground">{t("dailyBriefing.admin.automationHint")}</p>
        <p className="text-sm text-muted-foreground">{t("dailyBriefing.admin.autoPrintHint")}</p>
        <SaveBar
          changes={changes}
          saving={saving}
          onSave={() => void save()}
          onDiscard={discard}
          saveLabel={saveBarLabel(t, changes, saving)}
          discardLabel={t("admin.save.discard")}
          saveTestId="daily-briefing-admin-settings-save"
        />
      </CardContent>
    </Card>
  );
}
