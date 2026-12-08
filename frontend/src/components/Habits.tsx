import { useEffect, useId, useRef, useState } from "react";
import {
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Flame,
  Hash,
  History as HistoryIcon,
  MoreHorizontal,
  Pencil,
  Plus,
  Repeat,
  Smile,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Habit } from "@/lib/types";
import { useBackToClose } from "@/lib/backClose";
import {
  MAX_DAILY_TARGET,
  MAX_WEEKLY_TARGET,
  dailyFrequencyLabel,
  dailyTargetOf,
  dayProgress,
  doneOn,
  frequencyLabel,
  habitStreak,
  streakPhrase,
  weekMarks,
  weekStartOf,
  weekStatus,
  weeklyTargetOf,
  type WeekStatus,
} from "@/lib/habitWeek";
import { habitNamedLike } from "@/lib/habitName";
import { firstDoneOf, marksOn } from "@/lib/model";
import { DEFAULT_HABIT_ICON, DOW, addDays, fmtDate, parseD, uid } from "@/lib/util";
import { celebrate, deleteHabit, scrollToTop, setHabitDailyTarget, setHabitFrequency, toggleHabit, useStore } from "@/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Mascot } from "@/components/brand/Brand";
import { useToday } from "./common";
import { HabitStatistics } from "./HabitStatistics";
import { IconPicker } from "./IconPicker";

/** The choices of frequency, as Select / radio values: "daily", "1" … "6". */
const FREQUENCIES: (number | null)[] = [null, ...Array.from({ length: MAX_WEEKLY_TARGET }, (_, k) => k + 1)];
/** The choices of times per day: 1 … MAX_DAILY_TARGET. */
const DAILY_TARGETS = Array.from({ length: MAX_DAILY_TARGET }, (_, k) => k + 1);
const frequencyValue = (target: number | null) => (target === null ? "daily" : String(target));
const targetOfValue = (value: string) => (value === "daily" ? null : Number(value));

const clashMessage = (existing: Habit) => `Já existe um hábito chamado “${existing.name}”.`;

export function Habits() {
  const habits = useStore((s) => s.ws.habits);
  const T = useToday();
  const log = useStore((s) => s.ws.habitLog);
  // A weekly habit whose goal is already met this week counts as done today.
  const doneToday = dayProgress(habits, log, T).done;
  const mut = useStore((s) => s.mut);
  // A habit is only created once it has a name; the form can be cancelled.
  const [draft, setDraft] = useState<string | null>(null);
  const [draftTarget, setDraftTarget] = useState<number | null>(null);
  const [draftDaily, setDraftDaily] = useState(1);
  const [showStatistics, setShowStatistics] = useState(false);
  const statisticsButton = useRef<HTMLButtonElement>(null);
  const statisticsHeading = useRef<HTMLHeadingElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    scrollToTop();
    const target = showStatistics ? statisticsHeading.current : statisticsButton.current;
    target?.focus({ preventScroll: true });
  }, [showStatistics]);

  function changeView(statistics: boolean) {
    restoreFocus.current = true;
    setShowStatistics(statistics);
  }
  useBackToClose(showStatistics, () => changeView(false));

  const closeDraft = () => {
    setDraft(null);
    setDraftTarget(null);
    setDraftDaily(1);
  };

  const add = (name: string, target: number | null, dailyTarget: number) => {
    const clean = name.trim();
    if (!clean || habitNamedLike(habits, clean)) return;
    mut((w) => {
      w.habits.push({
        id: uid(),
        name: clean,
        icon: DEFAULT_HABIT_ICON,
        created: T,
        ...(target === null ? {} : { weeklyTarget: target }),
        ...(dailyTarget > 1 ? { dailyTarget } : {}),
      });
    });
    celebrate(`Hábito “${clean}” criado`, "Toque em Marcar hoje quando fizer.", "acena");
    closeDraft();
  };

  if (showStatistics) {
    return (
      <HabitStatistics
        habits={habits}
        today={T}
        headingRef={statisticsHeading}
        onBack={() => changeView(false)}
        onCreate={() => {
          setDraft((name) => name ?? "");
          setShowStatistics(false);
        }}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-6 pb-28 md:px-8 md:pt-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Hábitos</h1>
          <p className="text-base text-muted-foreground">
            {habits.length
              ? `Hoje: ${doneToday} de ${habits.length} feitos`
              : "Pequenas coisas que você quer fazer com frequência."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button ref={statisticsButton} variant="outline" className="rounded-full" onClick={() => changeView(true)}>
            <ChartNoAxesColumnIncreasing data-icon="inline-start" aria-hidden="true" className="text-primary-strong" />
            Estatísticas
          </Button>
          <Button onClick={() => setDraft("")} disabled={draft !== null}>
            <Plus data-icon="inline-start" />
            Novo hábito
          </Button>
        </div>
      </div>
      {draft !== null && (
        <NewHabit
          name={draft}
          onNameChange={setDraft}
          target={draftTarget}
          onTargetChange={setDraftTarget}
          dailyTarget={draftDaily}
          onDailyTargetChange={setDraftDaily}
          onAdd={add}
          onCancel={closeDraft}
        />
      )}
      {habits.length ? (
        <>
          <HabitLegend missed={habits.some((h) => weeklyTargetOf(h) === null)} />
          <Card className="py-2 shadow-card">
            <CardContent className="stagger flex flex-col divide-y px-4">
              {habits.map((h, i) => (
                <HabitRow key={h.id} h={h} T={T} i={i} />
              ))}
            </CardContent>
          </Card>
        </>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia>
              <Mascot pose="checklist" size={80} className="mascot-pop" />
            </EmptyMedia>
            <EmptyTitle>Nenhum hábito ainda</EmptyTitle>
            <EmptyDescription>Comece com algo pequeno, como ler 10 minutos por dia.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setDraft((name) => name ?? "")}>Criar hábito</Button>
          </EmptyContent>
        </Empty>
      )}
    </div>
  );
}

function HabitRow({ h, T, i }: { h: Habit; T: string; i: number }) {
  const log = useStore((s) => s.ws.habitLog);
  const habits = useStore((s) => s.ws.habits);
  const mut = useStore((s) => s.mut);
  const [name, setName] = useState(h.name);
  const [history, setHistory] = useState(() => readOpen(h.id));
  const [iconOpen, setIconOpen] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const afterMenu = useRef<(() => void) | null>(null);
  const D = dailyTargetOf(h);
  const isOn = (d: string) => doneOn(log, h.id, d, D);
  const marksOf = (d: string) => marksOn(log, h.id, d);
  const target = weeklyTargetOf(h);
  // Red only for past days after the first mark: before it the habit hadn't started (gray); today still has time.
  // A weekly habit has no "missed" day: any day of the week may be the one.
  const first = firstDoneOf(log, h.id);
  const missed = (d: string) => target === null && !!first && d >= first && d < T && !isOn(d);
  // Oldest on the left, today last.
  const week = Array.from({ length: 7 }, (_, k) => addDays(T, k - 6));
  const streak = habitStreak(h, log, T);
  const weekDone = target === null ? 0 : weekMarks(log, h.id, T, T, D);
  const edit = (fn: (x: Habit) => void) => mut((w) => fn(w.habits.find((x) => x.id === h.id)!));
  const on = isOn(T);
  const todayMarks = marksOf(T);
  const partial = D > 1 && todayMarks > 0 && !on;
  const todayPhrase = `${todayMarks} de ${D} hoje`;
  const toggleHistory = () => {
    setHistory(!history);
    saveOpen(h.id, !history);
  };
  return (
    <div
      data-del={"habit:" + h.id}
      className="group/habit flex flex-col gap-3 py-5"
      style={{ "--i": Math.min(i, 12) } as React.CSSProperties}
    >
      <div className="flex items-center gap-3 max-sm:flex-wrap">
        <IconPicker
          value={h.icon}
          label={`Trocar ícone de ${h.name}`}
          open={iconOpen}
          onOpenChange={setIconOpen}
          onChange={(icon) =>
            edit((x) => {
              x.icon = icon;
            })
          }
        />
        <div className="flex min-w-0 flex-1 flex-col max-sm:min-w-[calc(100%-3.75rem)]">
          <input
            ref={nameRef}
            data-habit-name
            aria-label="Nome do hábito"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              const clash = habitNamedLike(habits, name, h.id);
              if (clash) {
                setName(h.name);
                celebrate(clashMessage(clash), "", "acena");
                return;
              }
              edit((x) => {
                x.name = name.trim() || x.name;
              });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            className="min-w-0 rounded-md bg-transparent px-1 py-0.5 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span className="px-1 text-sm text-muted-foreground">
            {streak ? (
              <>
                <Flame className="inline size-4 -translate-y-px text-warning" aria-hidden="true" />{" "}
                <b key={streak} className="streak-bump inline-block font-semibold text-foreground tabular-nums">
                  {streak}
                </b>{" "}
                {streakPhrase(streak, target !== null)}
                {target !== null && " · "}
              </>
            ) : target === null && !first && !partial ? (
              "Comece hoje"
            ) : null}
            {target !== null && (
              <>
                {Math.min(weekDone, target)} de {target} nesta semana
                {weekDone >= target && " · meta cumprida"}
              </>
            )}
            {partial && (streak || target !== null ? ` · ${todayPhrase}` : todayPhrase)}
          </span>
        </div>
        {/* Phones: on a line of their own under the name, so the name keeps the width. */}
        <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-between max-sm:pl-14">
          {/* The main action: clearly clickable before (teal outline), clearly done after (green). */}
          <Button
            variant={on ? "default" : "outline"}
            aria-pressed={on}
            aria-label={partial ? `Marcar hoje, ${todayMarks} de ${D}` : undefined}
            data-tour="habit-today"
            size="lg"
            className={cn(
              "h-11 min-w-24 shrink-0 text-base sm:min-w-36",
              on
                ? "pop bg-success text-white hover:bg-success/90 dark:text-background"
                : "border-primary-strong/45 text-primary-strong hover:border-primary-strong hover:bg-primary/8 hover:text-primary-strong",
            )}
            onClick={() => toggleHabit(h.id, T)}
          >
            {on ? <Check data-icon="inline-start" /> : <Circle data-icon="inline-start" />}
            <span className="sm:hidden">{on ? "Feito" : partial ? `${todayMarks}/${D}` : "Hoje"}</span>
            <span className="max-sm:hidden">{on ? "Feito hoje" : partial ? todayPhrase : "Marcar hoje"}</span>
          </Button>
          {/* Always visible (touch and mouse): everything else about this habit. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Opções de ${h.name}`}
                title="Opções"
                className="shrink-0 text-muted-foreground"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              // Renomear / Trocar ícone run once the menu has closed, instead of the focus going back to "⋯".
              onCloseAutoFocus={(e) => {
                const run = afterMenu.current;
                afterMenu.current = null;
                if (run) {
                  e.preventDefault();
                  run();
                }
              }}
            >
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onSelect={() => {
                    afterMenu.current = () => {
                      nameRef.current?.focus();
                      nameRef.current?.select();
                    };
                  }}
                >
                  <Pencil />
                  Renomear
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => (afterMenu.current = () => setIconOpen(true))}>
                  <Smile />
                  Trocar ícone
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Repeat />
                    Frequência
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={frequencyValue(target)}
                      onValueChange={(v) => setHabitFrequency(h.id, targetOfValue(v))}
                    >
                      {FREQUENCIES.map((f) => (
                        <DropdownMenuRadioItem key={frequencyValue(f)} value={frequencyValue(f)}>
                          {frequencyLabel(f)}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Hash />
                    Vezes por dia
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={String(D)} onValueChange={(v) => setHabitDailyTarget(h.id, Number(v))}>
                      {DAILY_TARGETS.map((n) => (
                        <DropdownMenuRadioItem key={n} value={String(n)}>
                          {dailyFrequencyLabel(n)}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuItem onSelect={toggleHistory}>
                  <HistoryIcon />
                  {history ? "Esconder histórico" : "Ver histórico"}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem variant="destructive" onSelect={() => deleteHabit(h.id)}>
                  <Trash2 />
                  Excluir hábito
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:pl-14">
        <div className="flex gap-1.5" role="group" aria-label="Últimos dias">
          {week.map((d) => (
            // The weekday above each day, so "27" reads as "segunda, 27".
            <div key={d} className="flex flex-col items-center gap-1">
              <span
                aria-hidden="true"
                className={cn("text-[11px] leading-none text-muted-foreground", d === T && "font-semibold text-primary-strong")}
              >
                {DOW[parseD(d).getDay()]}
              </span>
              <DayDot
                day={d}
                on={isOn(d)}
                marks={marksOf(d)}
                target={D}
                today={d === T}
                missed={missed(d)}
                onClick={() => toggleHabit(h.id, d)}
              />
            </div>
          ))}
        </div>
        <button
          className="touch-hit ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-expanded={history}
          onClick={toggleHistory}
        >
          {history ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
          {history ? "Esconder histórico" : "Ver histórico"}
        </button>
      </div>
      {history && (
        <History
          T={T}
          isOn={isOn}
          marksOf={marksOf}
          target={D}
          missed={missed}
          onToggle={(d) => toggleHabit(h.id, d)}
          week={
            target === null
              ? undefined
              : {
                  status: (monday) => weekStatus(log, h.id, target, monday, T, first, D),
                  count: (monday) => weekMarks(log, h.id, monday, T, D),
                  target,
                }
          }
        />
      )}
    </div>
  );
}

function DayDot({
  day,
  on,
  marks = on ? 1 : 0,
  target = 1,
  today: isToday,
  missed,
  onClick,
}: {
  day: string;
  on: boolean;
  marks?: number;
  target?: number;
  today?: boolean;
  missed?: boolean;
  onClick: () => void;
}) {
  // Some marks, but not all of them: a ring of `target` segments, `marks` filled, and the count in the corner.
  const partial = !on && marks > 0 && marks < target;
  const state = on ? ", feito" : partial ? `${missed ? ", não feito" : ""}, ${marks} de ${target}` : missed ? ", não feito" : "";
  const dayName = isToday ? "Hoje" : fmtDate(day);
  return (
    <button
      aria-pressed={on}
      aria-label={`${dayName}${state}`}
      title={partial ? `${dayName}, ${marks} de ${target}` : dayName}
      onClick={onClick}
      // Each state has its own shape, not only its own color: done = solid with a ✓ badge,
      // not done = dashed outline, no record = plain gray.
      className={cn(
        "relative flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-9",
        on
          ? "pop bg-success text-white dark:text-background"
          : partial
            ? missed
              ? "border-2 border-dashed border-(--tag-red-fg)/70 text-(--tag-red-fg) hover:bg-(--tag-red-bg)/60"
              : "bg-muted text-foreground hover:bg-accent"
            : missed
              ? "border-2 border-dashed border-(--tag-red-fg)/70 text-(--tag-red-fg) hover:bg-(--tag-red-bg)/60"
              : "bg-muted text-muted-foreground hover:bg-accent",
        isToday && "ring-2 ring-primary-strong ring-offset-2 ring-offset-card",
      )}
    >
      {partial && <DotRing marks={marks} target={target} missed={!!missed} />}
      <span className="relative">{parseD(day).getDate()}</span>
      {partial && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-card text-[10px] leading-none font-semibold text-foreground ring-1 ring-border"
        >
          {marks}
        </span>
      )}
      {on && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-card text-success ring-1 ring-success/40"
        >
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

/** `target` arc segments around the dot, the first `marks` of them filled. Sits inside the dot's own size. */
function DotRing({ marks, target, missed }: { marks: number; target: number; missed: boolean }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const gap = Math.min(3, c / target / 3);
  const seg = c / target - gap;
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className="absolute inset-0 size-full -rotate-90 fill-none">
      {Array.from({ length: target }, (_, k) => (
        <circle
          key={k}
          cx="18"
          cy="18"
          r={r}
          strokeWidth="3"
          strokeDasharray={`${seg} ${c - seg}`}
          strokeDashoffset={-(k * c) / target}
          className={k < marks ? (missed ? "stroke-(--tag-red-fg)" : "stroke-success") : "stroke-border"}
        />
      ))}
    </svg>
  );
}

function NewHabit({
  name,
  onNameChange,
  target,
  onTargetChange,
  dailyTarget,
  onDailyTargetChange,
  onAdd,
  onCancel,
}: {
  name: string;
  onNameChange: (name: string) => void;
  target: number | null;
  onTargetChange: (target: number | null) => void;
  dailyTarget: number;
  onDailyTargetChange: (n: number) => void;
  onAdd: (name: string, target: number | null, dailyTarget: number) => void;
  onCancel: () => void;
}) {
  const clash = habitNamedLike(
    useStore((s) => s.ws.habits),
    name,
  );
  const clashId = useId();
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-primary-strong/40 bg-card p-4 shadow-card sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!clash) onAdd(name, target, dailyTarget);
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Nome do novo hábito
          <Input
            autoFocus
            autoComplete="off"
            placeholder="Ex.: Ler 10 minutos, Beber água"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onCancel()}
            aria-invalid={clash ? true : undefined}
            aria-describedby={clash ? clashId : undefined}
          />
        </label>
        {clash && (
          <p id={clashId} role="status" className="text-sm text-destructive">
            {clashMessage(clash)}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="new-habit-frequency" className="text-sm font-medium">
          Frequência
        </label>
        <Select value={frequencyValue(target)} onValueChange={(v) => onTargetChange(targetOfValue(v))}>
          <SelectTrigger id="new-habit-frequency" className="w-full sm:w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {FREQUENCIES.map((f) => (
                <SelectItem key={frequencyValue(f)} value={frequencyValue(f)}>
                  {frequencyLabel(f)}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="new-habit-daily" className="text-sm font-medium">
          Vezes por dia
        </label>
        <Select value={String(dailyTarget)} onValueChange={(v) => onDailyTargetChange(Number(v))}>
          <SelectTrigger id="new-habit-daily" className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {DAILY_TARGETS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {dailyFrequencyLabel(n)}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!name.trim() || !!clash}>
          Criar hábito
        </Button>
      </div>
    </form>
  );
}

/** What the day circles mean, in the same shapes. */
function HabitLegend({ missed }: { missed: boolean }) {
  const item = (dot: React.ReactNode, label: string) => (
    <span className="flex items-center gap-1.5">
      {dot}
      {label}
    </span>
  );
  return (
    <p className="-mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-label="Legenda">
      {item(
        <span className="relative size-3.5 rounded-full bg-success">
          <Check
            className="absolute inset-0 m-auto size-2.5 text-white dark:text-background"
            strokeWidth={3.5}
            aria-hidden="true"
          />
        </span>,
        "Feito",
      )}
      {missed && item(<span className="size-3.5 rounded-full border-2 border-dashed border-(--tag-red-fg)/70" />, "Não feito")}
      {item(<span className="size-3.5 rounded-full bg-muted ring-1 ring-border" />, "Sem registro")}
    </p>
  );
}

const WEEK_SHAPE: Record<WeekStatus, string> = {
  met: "bg-success text-white dark:text-background",
  missed: "border-2 border-dashed border-(--tag-red-fg)/70 text-(--tag-red-fg)",
  open: "bg-muted text-muted-foreground",
};
const WEEK_WORDS: Record<WeekStatus, string> = {
  met: "meta cumprida",
  missed: "meta não cumprida",
  open: "em andamento",
};

/** The goal column of a weekly habit's history: how many marks the week starting `monday` got. */
function WeekCell({
  monday,
  status,
  count,
  target,
}: {
  monday: string;
  status: WeekStatus | null;
  count: number;
  target: number;
}) {
  return (
    <span data-week={monday} className="flex h-8 items-center justify-center self-center">
      {status && (
        <span
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full text-[10px] tabular-nums sm:w-9 sm:text-[11px]",
            WEEK_SHAPE[status],
          )}
        >
          <span aria-hidden="true">
            {count}/{target}
          </span>
          <span className="sr-only">
            Semana de {monday.slice(8, 10)}/{monday.slice(5, 7)}: {count} de {target}, {WEEK_WORDS[status]}
          </span>
        </span>
      )}
    </span>
  );
}

/** A month calendar of the habit, Monday first: look back month by month and fix a missed mark.
 *  A weekly habit (`week`) gets an extra column with each week's marks against its goal. */
function History({
  T,
  isOn,
  marksOf,
  target,
  missed,
  onToggle,
  week,
}: {
  T: string;
  isOn: (d: string) => boolean;
  marksOf: (d: string) => number;
  target: number;
  missed: (d: string) => boolean;
  onToggle: (d: string) => void;
  week?: { status: (monday: string) => WeekStatus | null; count: (monday: string) => number; target: number };
}) {
  const thisMonth = T.slice(0, 7) + "-01";
  const [month, setMonth] = useState(thisMonth);
  const shift = (k: number) => {
    const d = parseD(month);
    d.setMonth(d.getMonth() + k);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
  };
  const first = parseD(month);
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const days = Array.from({ length }, (_, k) => addDays(month, k));
  const lead = (first.getDay() + 6) % 7;
  const past = days.filter((d) => d <= T);
  const done = past.filter(isOn).length;
  const label = first.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const title = label.charAt(0).toUpperCase() + label.slice(1);
  const blank = (key: string) => <span key={key} className="size-8 sm:size-9" />;
  const dayCell = (d: string) =>
    d > T ? (
      <span
        key={d}
        className="flex size-8 items-center justify-center rounded-full text-xs text-muted-foreground/50 tabular-nums sm:size-9"
      >
        {parseD(d).getDate()}
      </span>
    ) : (
      <DayDot
        key={d}
        day={d}
        on={isOn(d)}
        marks={marksOf(d)}
        target={target}
        today={d === T}
        missed={missed(d)}
        onClick={() => onToggle(d)}
      />
    );
  let cells: React.ReactNode[] = [...Array.from({ length: lead }, (_, k) => blank("x" + k)), ...days.map(dayCell)];
  if (week) {
    // Rows of 7 (padded at the end too), each followed by the goal cell of its week.
    const rows = Math.ceil(cells.length / 7);
    const firstMonday = weekStartOf(month);
    cells = Array.from({ length: rows }, (_, r) => {
      const monday = addDays(firstMonday, 7 * r);
      const row = cells.slice(7 * r, 7 * r + 7);
      while (row.length < 7) row.push(blank("y" + row.length));
      return [
        ...row,
        <WeekCell
          key={"w" + monday}
          monday={monday}
          status={week.status(monday)}
          count={week.count(monday)}
          target={week.target}
        />,
      ];
    }).flat();
  }
  return (
    <div className={cn("flex w-max flex-col gap-2 rounded-xl bg-muted/40 sm:ml-14 sm:p-3", week ? "p-2" : "p-3")}>
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon-sm" aria-label="Mês anterior" onClick={() => shift(-1)}>
          <ChevronLeft />
        </Button>
        <span className="text-sm font-semibold" aria-live="polite">
          {title}
        </span>
        <Button variant="ghost" size="icon-sm" aria-label="Próximo mês" disabled={month >= thisMonth} onClick={() => shift(1)}>
          <ChevronRight />
        </Button>
      </div>
      <div
        key={month}
        className={cn(
          "cal-enter grid w-max text-center text-xs text-muted-foreground",
          week
            ? "grid-cols-[repeat(8,2rem)] gap-x-0.5 gap-y-1.5 sm:grid-cols-[repeat(8,2.25rem)] sm:gap-1.5"
            : "grid-cols-7 gap-1.5",
        )}
      >
        {["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((d) => (
          <span key={d} className="w-8 sm:w-9">
            {d}
          </span>
        ))}
        {week && <span className="w-8 sm:w-9">meta</span>}
        {cells}
      </div>
      <p className="text-center text-sm text-muted-foreground">
        {past.length ? (
          week ? (
            <>
              <span className="font-semibold text-foreground tabular-nums">{done}</span>{" "}
              {done === 1 ? "dia marcado" : "dias marcados"} {month === thisMonth ? "neste mês" : "no mês"}
            </>
          ) : (
            <>
              <span className="font-semibold text-foreground tabular-nums">{done}</span> de {past.length}{" "}
              {past.length === 1 ? "dia" : "dias"} {month === thisMonth ? "neste mês" : "no mês"}
            </>
          )
        ) : (
          "Este mês ainda não começou."
        )}
      </p>
    </div>
  );
}

const histKey = (id: string) => "habit-history-" + id;
function readOpen(id: string) {
  try {
    return localStorage.getItem(histKey(id)) === "1";
  } catch {
    return false;
  }
}
function saveOpen(id: string, open: boolean) {
  try {
    if (open) localStorage.setItem(histKey(id), "1");
    else localStorage.removeItem(histKey(id));
  } catch {
    /* private mode: just don't remember */
  }
}
