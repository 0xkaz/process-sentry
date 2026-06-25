import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface Props {
  open: boolean;
  name: string;
  pid: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function KillConfirmDialog({ open, name, pid, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("actions.killConfirmTitle")}</DialogTitle>
          <DialogDescription>
            {t("actions.killConfirmDescription", { name, pid })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onCancel}>
            {t("actions.close")}
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {t("actions.killProcess")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
