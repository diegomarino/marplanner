import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/i18n";
import { interpolate } from "@/i18n/interpolate";
import type { MessageKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";
import { EMOJI_CATEGORIES } from "./emoji-catalog";
import { NotoEmoji } from "./noto-emoji";

/** Message keys for the trigger and popover; the chore-icon wording is the default. */
export interface EmojiPickerLabels {
  select: MessageKey;
  /** Gets `{icon}` replaced with the current emoji. */
  change: MessageKey;
  title: MessageKey;
  clear: MessageKey;
}

const CHORE_ICON_LABELS: EmojiPickerLabels = {
  select: "routines.emojiPicker.select",
  change: "routines.emojiPicker.change",
  title: "routines.emojiPicker.title",
  clear: "routines.emojiPicker.clear",
};

interface EmojiPickerProps {
  value: string | null | undefined;
  onChange: (emoji: string | null) => void;
  className?: string;
  labels?: EmojiPickerLabels;
  /** Accessible names of the trigger when nothing is selected and of the popover (default to the
   * labels' wording); let a caller that only adds emojis, such as an image reminder, name it. */
  emptyLabel?: string;
  dialogLabel?: string;
}

export function EmojiPicker({
  value,
  onChange,
  className,
  labels = CHORE_ICON_LABELS,
  emptyLabel,
  dialogLabel,
}: EmojiPickerProps) {
  const { t, language } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const filteredCategories = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return EMOJI_CATEGORIES;
    return EMOJI_CATEGORIES.map((category) => ({
      ...category,
      items: category.items.filter((item) =>
        `${t(item.label)} ${item.keywords.join(" ")}`.toLowerCase().includes(normalized)
      ),
    })).filter((category) => category.items.length > 0);
  }, [search, language, t]);

  const choose = (emoji: string | null) => {
    onChange(emoji);
    setOpen(false);
    setSearch("");
  };

  return (
    <div className={cn("relative", className)}>
      <Button
        type="button"
        variant="outline"
        // eslint-disable-next-line ui-policy/sizing -- Decorative 24px glyph; this icon-only button retains its density-controlled touch target.
        className="size-[var(--control-height)] p-0 [font-size:1.5rem]"
        aria-label={
          value ? interpolate(t(labels.change), { icon: value }) : (emptyLabel ?? t(labels.select))
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((current) => !current)}
      >
        {value ? <NotoEmoji emoji={value} size={24} /> : <span aria-hidden="true">＋</span>}
      </Button>
      {open && (
        <div
          role="dialog"
          aria-label={dialogLabel ?? t(labels.title)}
          // Eight columns where they fit (8 × 44px + gaps + padding ≈ 26rem); on a narrow screen
          // the popover stops 5rem short of the viewport width, which leaves room for the dialog's
          // margin and padding to its left, and the grid drops columns instead of overflowing.
          className="bg-card absolute top-full left-0 z-50 mt-2 w-[min(26rem,calc(100vw-5rem))] rounded-2xl border p-3 shadow-xl"
        >
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label={t("routines.emojiPicker.search")}
            placeholder={t("routines.emojiPicker.search")}
            className="mb-2"
          />
          <div className="max-h-60 space-y-3 overflow-y-auto pr-1">
            {filteredCategories.map((category) => (
              <section key={category.id}>
                <h4 className="text-muted-foreground mb-1 text-xs font-semibold uppercase tracking-wide">
                  {t(category.name)}
                </h4>
                <div className="grid grid-cols-[repeat(auto-fill,var(--control-height))] gap-1">
                  {category.items.map((item) => (
                    <Button
                      key={`${category.id}-${item.emoji}`}
                      type="button"
                      variant={value === item.emoji ? "secondary" : "ghost"}
                      size="icon"
                      aria-label={`${t("routines.emojiPicker.choose")} ${t(item.label)}`}
                      aria-pressed={value === item.emoji}
                      title={t(item.label)}
                      onClick={() => choose(item.emoji)}
                    >
                      <NotoEmoji emoji={item.emoji} size={20} />
                    </Button>
                  ))}
                </div>
              </section>
            ))}
          </div>
          {filteredCategories.length === 0 && (
            <p className="text-muted-foreground mt-2 text-sm">
              {t("routines.emojiPicker.noResults")}
            </p>
          )}
          {value && (
            <Button
              type="button"
              variant="ghost"
              className="mt-2 w-full"
              onClick={() => choose(null)}
            >
              {t(labels.clear)}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
