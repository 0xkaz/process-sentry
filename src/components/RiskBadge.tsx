import { AlertTriangle, CheckCircle2, HelpCircle, Info, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Props {
  level: string;
  score?: number;
}

const config: Record<
  string,
  {
    variant: "default" | "secondary" | "destructive" | "outline";
    icon: React.ReactNode;
    className?: string;
  }
> = {
  critical: {
    variant: "destructive",
    icon: <ShieldAlert className="h-3 w-3" />,
  },
  high: {
    variant: "destructive",
    icon: <AlertTriangle className="h-3 w-3" />,
  },
  medium: {
    variant: "secondary",
    icon: <AlertTriangle className="h-3 w-3" />,
    className: "bg-amber-500/10 text-amber-500 hover:bg-amber-500/20",
  },
  low: {
    variant: "outline",
    icon: <Info className="h-3 w-3" />,
    className: "text-blue-400",
  },
  safe: {
    variant: "outline",
    icon: <CheckCircle2 className="h-3 w-3" />,
    className: "border-green-700 text-green-400 hover:bg-green-900/20",
  },
  unknown: {
    variant: "outline",
    icon: <HelpCircle className="h-3 w-3" />,
  },
};

export default function RiskBadge({ level, score }: Props) {
  const key = level.toLowerCase();
  const { variant, icon, className } = config[key] ?? config.unknown;
  return (
    <Badge variant={variant} className={`gap-1 capitalize ${className ?? ""}`}>
      {icon}
      {level}
      {score !== undefined && (
        <span className="ml-0.5 opacity-80">{Math.round(score * 100)}%</span>
      )}
    </Badge>
  );
}
