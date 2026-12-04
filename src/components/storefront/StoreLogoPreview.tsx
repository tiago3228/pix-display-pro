import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useState } from "react";
import { Store as StoreIcon } from "lucide-react";
import { stripEmoji } from "@/lib/format";

export function StoreLogoPreview({
  logo,
  storeName,
  primaryColor,
  accentColor,
  className,
}: {
  logo: string | null | undefined;
  storeName: string;
  primaryColor: string;
  accentColor: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const displayStoreName = stripEmoji(storeName);

  if (!logo) {
    return (
      <span className={className} style={{ borderColor: accentColor }} aria-hidden="true">
        <StoreIcon className="size-5" style={{ color: primaryColor }} />
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`${className ?? ""} cursor-zoom-in transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--store-links)] focus-visible:ring-offset-2`}
        style={{ borderColor: accentColor }}
        aria-label={`Ampliar logo de ${displayStoreName}`}
        onClick={() => setOpen(true)}
      >
        <img src={logo} alt={`Logo de ${displayStoreName}`} className="size-full object-contain" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl border-0 bg-transparent p-2 shadow-none sm:p-4">
          <DialogTitle className="sr-only">Logo de {displayStoreName}</DialogTitle>
          <div className="flex min-h-48 items-center justify-center rounded-2xl bg-background/95 p-6 shadow-2xl">
            <img
              src={logo}
              alt={`Logo ampliado de ${displayStoreName}`}
              className="max-h-[75vh] max-w-full object-contain"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
