import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  HelpCircle,
  Network,
  Rocket,
  Search,
  ShieldAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ProcessInfo } from "../types";

type SortKey = "pid" | "name" | "cpu" | "mem" | "net";
type SortDir = "asc" | "desc";

interface Props {
  processes: ProcessInfo[];
  selectedPid?: number | null;
  loading?: boolean;
  isNew?: (pid: number) => boolean;
  onSelect: (pid: number) => void;
  onScan?: () => void;
}

type FilterKey = "all" | "unsigned" | "network" | "launchagent";

export default function ProcessTable({
  processes,
  selectedPid,
  loading,
  isNew,
  onSelect,
  onScan,
}: Props) {
  const { t } = useTranslation();
  const filterLabels: Record<FilterKey, string> = {
    all: t("processTable.filter.all"),
    unsigned: t("processTable.filter.unsigned"),
    network: t("processTable.filter.network"),
    launchagent: t("processTable.filter.launchagent"),
  };

  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: "cpu",
    dir: "desc",
  });

  const filtered = useMemo(() => {
    let list = processes.filter((p) => {
      if (filter === "unsigned") return p.is_signed === false;
      if (filter === "network") return p.connections.length > 0;
      if (filter === "launchagent") return p.launch_agent_path !== null;
      return true;
    });

    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.path.toLowerCase().includes(search.toLowerCase())
    );

    list.sort((a, b) => {
      let diff = 0;
      switch (sort.key) {
        case "pid":
          diff = a.pid - b.pid;
          break;
        case "name":
          diff = a.name.localeCompare(b.name);
          break;
        case "cpu":
          diff = a.cpu_percent - b.cpu_percent;
          break;
        case "mem":
          diff = Number(a.mem_mb) - Number(b.mem_mb);
          break;
        case "net":
          diff = a.connections.length - b.connections.length;
          break;
      }
      return sort.dir === "asc" ? diff : -diff;
    });

    return list;
  }, [processes, filter, search, sort]);

  const toggleSort = (key: SortKey) => {
    setSort((prev) => ({
      key,
      dir: prev.key === key && prev.dir === "desc" ? "asc" : "desc",
    }));
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("processTable.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filter} onValueChange={(v) => setFilter(v as FilterKey)}>
          <SelectTrigger className="w-full sm:w-56">
            <SelectValue placeholder="Filter" />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(filterLabels) as FilterKey[]).map((key) => (
              <SelectItem key={key} value={key}>
                {filterLabels[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="relative flex-1 overflow-hidden rounded-md border">
        {loading && (
          <div className="absolute top-0 right-0 z-10 flex items-center gap-2 bg-background/90 p-2 text-xs text-muted-foreground backdrop-blur">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
            {t("processTable.loading")}
          </div>
        )}
        <ScrollArea className="h-full">
          <Table>
            <TableHeader className="sticky top-0 bg-background">
              <TableRow>
                <SortHead label={t("processTable.columns.pid")} sortKey="pid" sort={sort} onSort={toggleSort} className="w-16" />
                <SortHead label={t("processTable.columns.name")} sortKey="name" sort={sort} onSort={toggleSort} className="w-40" />
                <TableHead className="w-auto">{t("processTable.columns.path")}</TableHead>
                <SortHead label={t("processTable.columns.cpu")} sortKey="cpu" sort={sort} onSort={toggleSort} className="w-20 text-right" />
                <SortHead label={t("processTable.columns.mem")} sortKey="mem" sort={sort} onSort={toggleSort} className="w-24 text-right" />
                <TableHead className="w-28">
                  <Tooltip>
                    <TooltipTrigger className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-4">
                      {t("processTable.columns.signature")}
                      <HelpCircle className="h-3 w-3" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      {t("processTable.signatureTooltip")}
                    </TooltipContent>
                  </Tooltip>
                </TableHead>
                <SortHead label={t("processTable.columns.net")} sortKey="net" sort={sort} onSort={toggleSort} className="w-16 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && processes.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-full" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-10" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-10" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-6" /></TableCell>
                  </TableRow>
                ))
              ) : (
                <>
                  {filtered.map((p) => (
                    <TableRow
                      key={p.pid}
                      onClick={() => {
                        console.log("[ProcessTable] selected pid:", p.pid);
                        onSelect(p.pid);
                      }}
                      data-state={selectedPid === p.pid ? "selected" : undefined}
                      className="cursor-pointer hover:bg-accent data-[state=selected]:!bg-accent"
                    >
                      <TableCell className="font-mono">{p.pid}</TableCell>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {p.name}
                          {isNew?.(p.pid) && (
                            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                              {t("processTable.newBadge")}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell
                        className="max-w-xs truncate text-muted-foreground"
                        title={p.path}
                      >
                        {p.path || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {p.cpu_percent.toFixed(1)}%
                      </TableCell>
                      <TableCell className="text-right">{p.mem_mb} MB</TableCell>
                      <TableCell>
                        <SignatureBadge isSigned={p.is_signed} t={t} />
                      </TableCell>
                      <TableCell className="text-right">
                        {p.connections.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-500">
                            <Network className="h-3.5 w-3.5" />
                            {p.connections.length}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtered.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center">
                        <EmptyState
                          processesLoaded={processes.length > 0}
                          onScan={onScan}
                        />
                      </TableCell>
                    </TableRow>
                  )}
                </>
              )}
            </TableBody>
          </Table>
        </ScrollArea>
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {t("processTable.showing", { filtered: filtered.length, total: processes.length })}
        </span>
        {loading && processes.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
            {t("processTable.refreshing")}
          </span>
        )}
      </div>
    </div>
  );
}

function SortHead({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  sort: { key: SortKey; dir: SortDir };
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === sortKey;
  return (
    <TableHead
      className={`cursor-pointer select-none ${className ?? ""}`}
      onClick={() => onSort(sortKey)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {active ? (
          sort.dir === "desc" ? (
            <ArrowDown className="h-3 w-3" />
          ) : (
            <ArrowUp className="h-3 w-3" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-30" />
        )}
      </span>
    </TableHead>
  );
}

function SignatureBadge({
  isSigned,
  t,
}: {
  isSigned: boolean | null;
  t: (key: string) => string;
}) {
  if (isSigned === true) {
    return (
      <Badge variant="outline" className="gap-1 border-green-700 text-green-400">
        {t("processTable.signature.signed")}
      </Badge>
    );
  }
  if (isSigned === false) {
    return (
      <Badge variant="outline" className="gap-1 border-red-800 text-red-400">
        <ShieldAlert className="h-3 w-3" />
        {t("processTable.signature.unsigned")}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 text-muted-foreground">
      <HelpCircle className="h-3 w-3" />
      {t("processTable.signature.unknown")}
    </Badge>
  );
}

function EmptyState({
  processesLoaded,
  onScan,
}: {
  processesLoaded: boolean;
  onScan?: () => void;
}) {
  const { t } = useTranslation();
  if (processesLoaded) {
    return (
      <div className="flex flex-col items-center gap-2 text-muted-foreground">
        <Search className="h-8 w-8 opacity-50" />
        <p>{t("processTable.empty.noMatch")}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 text-muted-foreground">
      <Rocket className="h-8 w-8 opacity-50" />
      <p
        className="max-w-xs text-sm"
        dangerouslySetInnerHTML={{ __html: t("processTable.empty.noProcesses") }}
      />
      {onScan && (
        <Button onClick={onScan} size="sm" className="gap-2">
          <AlertCircle className="h-4 w-4" />
          {t("actions.scanNow")}
        </Button>
      )}
    </div>
  );
}
