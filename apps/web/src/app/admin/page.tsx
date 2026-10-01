"use client";

import type { Ack, AdminState, TableSettingsInput } from "@poker/protocol";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GameResults } from "@/components/GameResults";
import { Button, Field, Panel, TextInput } from "@/components/ui";
import { formatChips } from "@/lib/format";
import { type AdminCommandsApi, useTable } from "@/lib/use-table";

const DEFAULT_CHIPS = 2000;

const without = (record: Record<string, string>, key: string) =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

type Run = (command: () => Promise<Ack>, success?: string) => Promise<boolean>;

export default function AdminPage() {
  const { view, admin, adminCommands } = useTable();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const run: Run = async (command, success) => {
    const ack = await command();
    if (ack.ok) {
      if (success) setMessage({ ok: true, text: success });
    } else {
      setMessage({ ok: false, text: ack.error });
    }
    return ack.ok;
  };

  if (view && !view.viewer.isAdmin) {
    return <p className="m-auto font-slab text-2xl text-cream/80">Только для админа</p>;
  }
  if (!admin) return <p className="m-auto font-slab text-2xl text-cream/80">Загружаем…</p>;

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 p-4 sm:p-6">
      <header className="flex items-center gap-3">
        <Link href="/" className="btn-preset rounded px-3 py-1 text-sm">
          ← Лобби
        </Link>
        <h1 className="flex-1 font-slab text-3xl text-cream">Админка</h1>
        <Link href="/stats" className="btn-preset rounded px-3 py-1 text-sm">
          Статистика
        </Link>
        <Link href="/table" className="btn-preset rounded px-3 py-1 text-sm">
          К столу →
        </Link>
      </header>

      {message && (
        <div
          className={`fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-lg px-4 py-2 text-white shadow-lg ${
            message.ok ? "bg-emerald-800" : "bg-red-900"
          }`}
        >
          {message.text}
        </div>
      )}

      {admin.game ? (
        <>
          <TopUp admin={admin} commands={adminCommands} run={run} />
          <HandControl admin={admin} commands={adminCommands} run={run} />
          <GameControl admin={admin} commands={adminCommands} run={run} />
        </>
      ) : (
        <StartGame admin={admin} commands={adminCommands} run={run} />
      )}
      {admin.lastResults && !admin.game && (
        <Panel title="Итоги прошлой игры">
          <GameResults results={admin.lastResults} />
        </Panel>
      )}
      <TableSettingsForm settings={admin.settings} commands={adminCommands} run={run} />
      <Invites admin={admin} commands={adminCommands} run={run} />
      <Users admin={admin} commands={adminCommands} run={run} />
    </main>
  );
}

type SectionProps = { admin: AdminState; commands: AdminCommandsApi; run: Run };

const QUICK_TOP_UPS = [500, 1000, 2000];

/** Add chips to the players sitting at the table, while the game goes on. */
function TopUp({ admin, commands, run }: SectionProps) {
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const seated = admin.game!.players.filter((p) => p.seat !== null).sort((a, b) => a.seat! - b.seat!);

  const add = async (userId: string, name: string, amount: number) => {
    const ok = await run(() => commands.addChips(userId, amount), `${name}: +${formatChips(amount)} фишек`);
    if (ok) setAmounts((a) => without(a, userId));
  };

  return (
    <Panel title="За столом сейчас">
      {seated.length === 0 ? (
        <p className="text-sm text-cream/70">За столом пока никого.</p>
      ) : (
        <ul className="divide-y divide-black/30">
          {seated.map((p) => (
            <li key={p.userId} className="flex flex-wrap items-center gap-2 py-2.5">
              <div className="min-w-[150px] flex-1">
                <div className="font-bold">
                  <span
                    className={`mr-1.5 inline-block size-2 rounded-full ${p.connected ? "bg-emerald-400" : "bg-stone-500"}`}
                    title={p.connected ? "В сети" : "Не в сети"}
                  />
                  {p.name} <span className="text-xs font-normal text-cream/50">· место {p.seat! + 1}</span>
                </div>
                <div className="text-sm">
                  <b className="text-[#f0c65a]">{formatChips(p.liveChips)}</b>
                  {p.pendingChips > 0 && (
                    <span className="text-emerald-300"> +{formatChips(p.pendingChips)} после раздачи</span>
                  )}
                  {p.inHand && p.pendingChips === 0 && <span className="text-cream/50"> · в раздаче</span>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_TOP_UPS.map((amount) => (
                  <Button key={amount} variant="plain" className="!px-2.5 !py-1.5 text-sm" onClick={() => add(p.userId, p.name, amount)}>
                    +{formatChips(amount)}
                  </Button>
                ))}
                <TextInput
                  inputMode="numeric"
                  placeholder="другое"
                  aria-label={`Сколько добавить ${p.name}`}
                  className="!w-24 !py-1 text-right"
                  value={amounts[p.userId] ?? ""}
                  onChange={(e) => setAmounts({ ...amounts, [p.userId]: e.target.value })}
                />
                <Button
                  variant="raise"
                  className="!px-3 !py-1.5 text-sm"
                  disabled={!(Number(amounts[p.userId]) > 0)}
                  onClick={() => add(p.userId, p.name, Number(amounts[p.userId]))}
                >
                  Добавить
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-cream/55">
        Фишки появляются у игрока сразу. Если он сейчас в раздаче — зачислятся, как только она закончится (по правилам
        докупаться посреди раздачи нельзя).
      </p>
    </Panel>
  );
}

/** Abort the current hand (refunding all bets) and choose who deals next. */
function HandControl({ admin, commands, run }: SectionProps) {
  const [dealer, setDealer] = useState<string>("auto");
  const seatName = (seat: number | null) =>
    seat === null ? "—" : (admin.seats.find((s) => s.seat === seat)?.name ?? `место ${seat + 1}`);

  const reset = async () => {
    const note = admin.hand.running ? "Текущая раздача будет прервана, все ставки вернутся игрокам. " : "";
    if (!confirm(`${note}Начать новую раздачу?`)) return;
    await run(() => commands.resetHand(dealer === "auto" ? null : Number(dealer)), "Раздача сброшена, фишки возвращены");
  };

  return (
    <Panel title="Раздача">
      <p className="text-sm text-cream/75">
        {admin.hand.running
          ? `Идёт раздача #${admin.hand.number}, дилер: ${seatName(admin.hand.dealerSeat)}.`
          : "Раздача сейчас не идёт."}{" "}
        Следующий дилер: {seatName(admin.hand.nextDealerSeat)}.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <Field label="Дилер после сброса">
          <select
            value={dealer}
            onChange={(e) => setDealer(e.target.value)}
            className="rounded border border-[#1a0c05] bg-[#f3e6c8] px-3 py-2 font-bold text-[#2a1608]"
          >
            <option value="auto">По очереди</option>
            {admin.seats.map((s) => (
              <option key={s.seat} value={s.seat}>
                {s.name} (место {s.seat + 1})
              </option>
            ))}
          </select>
        </Field>
        <Button variant="fold" onClick={reset}>
          Сброс игры
        </Button>
      </div>
      <p className="mt-2 text-xs text-cream/55">
        Все остаются на местах со своими фишками; фишки, поставленные в прерванной раздаче, возвращаются владельцам.
      </p>
    </Panel>
  );
}

function GameControl({ admin, commands, run }: SectionProps) {
  const game = admin.game!;
  const [chips, setChips] = useState<Record<string, string>>({});
  const [newPlayer, setNewPlayer] = useState({ userId: "", chips: String(DEFAULT_CHIPS) });
  const outsiders = admin.users.filter((u) => !game.players.some((p) => p.userId === u.id));

  const end = async () => {
    if (!confirm("Завершить большую игру? Раздача прервётся, стол очистится, фишки обнулятся, останутся итоги.")) return;
    await run(() => commands.endGame(), "Большая игра завершена");
  };

  return (
    <Panel title="Большая игра">
      <p className="mb-3 text-sm text-cream/70">Идёт с {new Date(game.startedAt).toLocaleString("ru-RU")}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-cream/60">
            <tr>
              <th className="py-1 font-normal">Игрок</th>
              <th className="py-1 font-normal">Место</th>
              <th className="py-1 text-right font-normal">Начал</th>
              <th className="py-1 text-right font-normal">Фишки</th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody>
            {game.players.map((p) => (
              <tr key={p.userId} className="border-t border-black/30">
                <td className="py-1.5">
                  <span
                    className={`mr-1.5 inline-block size-2 rounded-full ${p.connected ? "bg-emerald-400" : "bg-stone-500"}`}
                    title={p.connected ? "В сети" : "Не в сети"}
                  />
                  {p.name}
                </td>
                <td className="py-1.5">{p.seat === null ? "—" : p.seat + 1}</td>
                <td className="py-1.5 text-right">
                  {formatChips(p.startingChips)}
                  {p.addedChips ? <span className="text-cream/50"> {p.addedChips > 0 ? "+" : ""}{formatChips(p.addedChips)}</span> : null}
                </td>
                <td className="py-1.5 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <TextInput
                      inputMode="numeric"
                      aria-label={`Фишки ${p.name}`}
                      className="!w-28 !py-1 text-right"
                      value={chips[p.userId] ?? String(p.chips)}
                      onChange={(e) => setChips({ ...chips, [p.userId]: e.target.value })}
                    />
                    <Button
                      variant="plain"
                      className="!px-2 !py-1"
                      disabled={chips[p.userId] === undefined || Number(chips[p.userId]) === p.chips}
                      title={p.inHand ? "Игрок в раздаче — изменить можно после неё" : undefined}
                      onClick={async () => {
                        const ok = await run(() => commands.setChips(p.userId, Number(chips[p.userId])), "Фишки обновлены");
                        if (ok) setChips((c) => without(c, p.userId));
                      }}
                    >
                      ✓
                    </Button>
                  </div>
                </td>
                <td className="py-1.5 text-right">
                  {p.seat !== null && (
                    <Button variant="plain" className="!px-2 !py-1 text-xs" onClick={() => run(() => commands.kick(p.userId), "Игрок встал")}>
                      Поднять
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {outsiders.length > 0 && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Field label="Добавить в игру">
            <select
              value={newPlayer.userId}
              onChange={(e) => setNewPlayer({ ...newPlayer, userId: e.target.value })}
              className="rounded border border-[#1a0c05] bg-[#f3e6c8] px-3 py-2 font-bold text-[#2a1608]"
            >
              <option value="">— выберите —</option>
              {outsiders.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Фишки">
            <TextInput
              inputMode="numeric"
              className="!w-28"
              value={newPlayer.chips}
              onChange={(e) => setNewPlayer({ ...newPlayer, chips: e.target.value })}
            />
          </Field>
          <Button
            disabled={!newPlayer.userId}
            onClick={async () => {
              const ok = await run(() => commands.addPlayer(newPlayer.userId, Number(newPlayer.chips)), "Игрок добавлен");
              if (ok) setNewPlayer({ userId: "", chips: String(DEFAULT_CHIPS) });
            }}
          >
            Добавить
          </Button>
        </div>
      )}

      <div className="mt-5 border-t border-black/30 pt-4">
        <Button variant="fold" onClick={end}>
          Эта сессия игры завершена
        </Button>
      </div>
    </Panel>
  );
}

function StartGame({ admin, commands, run }: SectionProps) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const players = Object.entries(picked).map(([userId, chips]) => ({ userId, chips: Number(chips) }));

  return (
    <Panel title="Начать большую игру">
      <p className="mb-3 text-sm text-cream/70">Отметьте, кто играет, и сколько фишек у каждого на старте.</p>
      <ul className="space-y-2">
        {admin.users.map((u) => {
          const on = u.id in picked;
          return (
            <li key={u.id} className="flex items-center gap-3">
              <label className="flex flex-1 items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-[#c9a24a]"
                  checked={on}
                  onChange={() =>
                    setPicked((all) => (on ? without(all, u.id) : { ...all, [u.id]: String(DEFAULT_CHIPS) }))
                  }
                />
                {u.name}
              </label>
              {on && (
                <TextInput
                  inputMode="numeric"
                  aria-label={`Стартовые фишки ${u.name}`}
                  className="!w-32 text-right"
                  value={picked[u.id]}
                  onChange={(e) => setPicked({ ...picked, [u.id]: e.target.value })}
                />
              )}
            </li>
          );
        })}
      </ul>
      <Button
        variant="raise"
        className="mt-4 h-11"
        disabled={players.length === 0}
        onClick={() => run(() => commands.startGame(players), "Большая игра началась!")}
      >
        Начать большую игру
      </Button>
    </Panel>
  );
}

function TableSettingsForm({ settings, commands, run }: { settings: TableSettingsInput; commands: AdminCommandsApi; run: Run }) {
  const [form, setForm] = useState(() => toForm(settings));
  const field = (key: keyof TableSettingsInput, label: string) => (
    <Field label={label}>
      <TextInput inputMode="numeric" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  );

  return (
    <Panel title="Стол">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {field("smallBlind", "Малый блайнд")}
        {field("bigBlind", "Большой блайнд")}
        {field("ante", "Анте")}
        {field("turnTimeSec", "Время на ход, сек")}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          onClick={() =>
            run(
              () =>
                commands.settings({
                  smallBlind: Number(form.smallBlind),
                  bigBlind: Number(form.bigBlind),
                  ante: Number(form.ante),
                  turnTimeSec: Number(form.turnTimeSec),
                }),
              "Настройки сохранены",
            )
          }
        >
          Сохранить
        </Button>
        <span className="text-xs text-cream/55">Применяется со следующей раздачи.</span>
      </div>
    </Panel>
  );
}

const toForm = (s: TableSettingsInput) => ({
  smallBlind: String(s.smallBlind),
  bigBlind: String(s.bigBlind),
  ante: String(s.ante),
  turnTimeSec: String(s.turnTimeSec),
});

function Invites({ admin, commands, run }: SectionProps) {
  // Friends join from the internet, so links use the public address even when the admin is at home.
  const link = (code: string) => `${admin.publicUrl ?? location.origin}/join/${code}`;
  return (
    <Panel title="Приглашения">
      <p className="mb-3 text-sm text-cream/70">Ссылка одноразовая: по ней друг создаёт аккаунт.</p>
      <ul className="space-y-2">
        {admin.invites.map((i) => (
          <li key={i.code} className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-black/40 px-2 py-1 text-sm">{link(i.code)}</code>
            <Button
              variant="plain"
              className="!px-2 !py-1 text-sm"
              onClick={async () => {
                await navigator.clipboard?.writeText(link(i.code));
              }}
            >
              Копировать
            </Button>
            <Button variant="plain" className="!px-2 !py-1 text-sm" onClick={() => run(() => commands.deleteInvite(i.code))}>
              Удалить
            </Button>
          </li>
        ))}
      </ul>
      <Button className="mt-3" onClick={() => run(() => commands.createInvite(), "Приглашение создано")}>
        Создать приглашение
      </Button>
    </Panel>
  );
}

function Users({ admin, commands, run }: SectionProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  return (
    <Panel title="Игроки">
      <ul className="space-y-2">
        {admin.users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-2">
            <span className="flex-1">
              {u.name}
              {u.isAdmin && <span className="ml-2 rounded bg-brass/30 px-1.5 text-xs">админ</span>}
            </span>
            {editing === u.id ? (
              <>
                <TextInput
                  type="password"
                  autoComplete="new-password"
                  placeholder="Новый пароль"
                  className="!w-44 !py-1"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button
                  variant="plain"
                  className="!px-2 !py-1 text-sm"
                  onClick={async () => {
                    if (await run(() => commands.setPassword(u.id, password), "Пароль изменён")) {
                      setEditing(null);
                      setPassword("");
                    }
                  }}
                >
                  Сохранить
                </Button>
              </>
            ) : (
              <Button variant="plain" className="!px-2 !py-1 text-sm" onClick={() => setEditing(u.id)}>
                Сменить пароль
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
