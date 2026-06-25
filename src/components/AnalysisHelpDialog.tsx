import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { HelpCircle, ShieldAlert, Search, BrainCircuit } from "lucide-react";

export default function AnalysisHelpDialog() {
  const { t } = useTranslation();
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline" size="icon" aria-label={t("help.title")}>
            <HelpCircle className="h-4 w-4" />
          </Button>
        }
      />
      <DialogContent className="max-h-[80vh] max-w-2xl overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5" />
            {t("help.title")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5 overflow-y-auto pr-2 text-sm">
          <p className="text-muted-foreground">{t("help.intro")}</p>

          <div className="grid gap-4 rounded-lg border p-4">
            <Step
              icon={<Search className="h-4 w-4" />}
              title={t("help.step1.title")}
              description={t("help.step1.description")}
            />
            <Step
              icon={<ShieldAlert className="h-4 w-4" />}
              title={t("help.step2.title")}
              description={t("help.step2.description")}
            />
            <Step
              icon={<BrainCircuit className="h-4 w-4" />}
              title={t("help.step3.title")}
              description={t("help.step3.description")}
            />
          </div>

          <div>
            <h4 className="mb-2 font-medium">{t("help.rules.title")}</h4>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li className="rounded-md bg-muted p-2">{t("help.rules.suspiciousPath")}</li>
              <li className="rounded-md bg-muted p-2">{t("help.rules.unsigned")}</li>
              <li className="rounded-md bg-muted p-2">{t("help.rules.masquerading")}</li>
              <li className="rounded-md bg-muted p-2">{t("help.rules.resources")}</li>
              <li className="rounded-md bg-muted p-2">{t("help.rules.suspiciousPort")}</li>
              <li className="rounded-md bg-muted p-2">{t("help.rules.launchAgent")}</li>
              <li className="rounded-md bg-muted p-2">{t("help.rules.ioc")}</li>
            </ul>
          </div>

          <div className="rounded-md border-l-4 border-amber-500 bg-amber-500/10 p-3 text-xs text-amber-700">
            {t("help.disclaimer")}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Step({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}
