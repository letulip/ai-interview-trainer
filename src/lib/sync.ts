// Прогресс одной вкладки и его запись без потерь.
//
// Каждое изменение – операция: чистая функция «документ -> новый документ» (оценка, попытка, настройка, распад).
// Вкладка сразу применяет её к своему документу (экран не ждёт хранилища) и ставит в очередь. Запись условная
// (db.ts, writeProgress): документ ложится, только если в хранилище всё ещё та ревизия, от которой работала вкладка.
// Если другая вкладка успела записать своё, эта перечитывает прогресс и применяет свои незаписанные операции
// поверх – ничего не теряется ни там, ни здесь. Если записанная схема новее этой версии приложения или документ
// не понять – запись прекращается совсем (locked), прогресс новой версии не затирается.
// Не удалось записать (хранилище, квота) – операции остаются в очереди и пишутся при следующей возможности.

import { decayProgress, defaultProgress, migrate, needsMigration, ProgressSchemaError } from '../core';
import type { ProgressDoc } from '../core';
import { storedSchema, UNREADABLE_PROGRESS } from './db';
import type { Store, WriteResult } from './db';

export type ProgressOp = (doc: ProgressDoc) => ProgressDoc;

export interface SyncEvents {
  /** Документ заменён целиком: изменения из другой вкладки или свои правки поверх чужих. */
  change?(doc: ProgressDoc): void;
  /** Запись удалась: rev – новая ревизия (её стоит сообщить другим вкладкам). */
  saved?(rev: number): void;
  /** Запись не удалась; операции остались в очереди. */
  error?(message: string): void;
  /** В хранилище прогресс более новой схемы: эта версия больше не пишет. */
  locked?(message: string): void;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class ProgressSync {
  doc: ProgressDoc = defaultProgress();
  /** Ревизия хранилища, от которой посчитан doc без очереди ops. */
  rev = 0;
  locked = '';
  /** Применены к doc, но ещё не записаны. */
  private ops: ProgressOp[] = [];
  private running: Promise<void> | null = null;
  private paused = 0;
  private failed = false;

  constructor(
    private readonly store: Store,
    private readonly events: SyncEvents = {},
    private readonly now: () => number = Date.now,
  ) {}

  /** Есть изменения, которых нет в хранилище. */
  get dirty(): boolean {
    return this.ops.length > 0;
  }

  /**
   * Чтение при запуске: миграция (перед ней – снимок progress.bak), распад уровней, запись, если что-то изменилось.
   * backedUp – был сделан снимок: прогресс лежал в старом или испорченном виде.
   */
  async load(): Promise<{ backedUp: boolean }> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { raw, rev } = await this.store.readProgress();
      this.rev = rev;
      if (raw === undefined) {
        this.doc = defaultProgress();
        return { backedUp: false };
      }
      let doc: ProgressDoc;
      try {
        doc = migrate(raw);
      } catch (e) {
        if (!(e instanceof ProgressSchemaError)) throw e;
        this.doc = defaultProgress();
        this.lock(e.message);
        return { backedUp: false };
      }
      const migrated = needsMigration(raw);
      const decayed = decayProgress(doc, this.now());
      this.doc = decayed;
      if (!migrated && decayed === doc) return { backedUp: false };
      if (migrated) await this.store.putKv('progress.bak', raw);
      // Испорченный документ при запуске – единственный случай, когда непонятное заменяется: оно уже в progress.bak,
      // а ревизия в той же транзакции гарантирует, что заменяется именно прочитанный документ.
      const res = await this.store.writeProgress(decayed, rev, { replaceUnreadable: migrated });
      if (res.ok) {
        this.rev = res.rev;
        return { backedUp: migrated };
      }
      if ('newer' in res || 'unreadable' in res) {
        this.doc = defaultProgress();
        this.lock('newer' in res ? new ProgressSchemaError(res.newer).message : UNREADABLE_PROGRESS);
        return { backedUp: false };
      }
      // Между чтением и записью успела записать другая вкладка – читаем заново.
    }
    return { backedUp: false };
  }

  /** Изменение прогресса: сразу в документ, запись – следом. Возвращает новый документ. */
  apply(op: ProgressOp): ProgressDoc {
    this.doc = op(this.doc);
    if (!this.locked) {
      this.ops.push(op);
      this.kick(true);
    }
    return this.doc;
  }

  /**
   * Начать запись очереди, если она не идёт. Транзакция открывается синхронно – годится для pagehide.
   * retry – повторить и после неудачной записи (действие владельца, возвращение на вкладку).
   */
  kick(retry = false): void {
    if (this.running || this.paused || this.locked || !this.ops.length) return;
    if (this.failed && !retry) return;
    this.failed = false;
    this.running = this.drain().finally(() => {
      this.running = null;
      // Операция могла прийти, пока очередь заканчивалась: подхватить её, но не повторять неудачу по кругу.
      this.kick();
    });
  }

  /** Дождаться, пока очередь запишется (или запись не удастся). */
  async flushAndWait(): Promise<void> {
    this.kick(true);
    while (this.running) await this.running;
  }

  /** Другая вкладка записала прогресс: перечитать, если здесь нет своих незаписанных изменений. */
  async reload(): Promise<boolean> {
    if (this.ops.length || this.running || this.paused) return false;
    const { raw, rev } = await this.store.readProgress();
    if (rev === this.rev || this.ops.length || this.running || this.paused) return false;
    const base = this.baseFrom(raw);
    if (!base) return false;
    this.rev = rev;
    this.doc = base;
    this.events.change?.(base);
    return true;
  }

  /**
   * Загрузка архива: пока она идёт, очередь не пишется; после неё архив побеждает – операции, сделанные
   * за это время, отбрасываются. Не удалось – очередь пишется дальше, как будто загрузки не было.
   */
  async replace(doc: ProgressDoc, write: () => Promise<number>): Promise<void> {
    this.paused += 1;
    try {
      while (this.running) await this.running;
      const rev = await write();
      this.rev = rev;
      this.ops = [];
      this.failed = false;
      this.locked = '';
      this.doc = doc;
      this.events.change?.(doc);
      this.events.saved?.(rev);
    } finally {
      this.paused -= 1;
      this.kick(true);
    }
  }

  private async drain(): Promise<void> {
    while (this.ops.length && !this.paused && !this.locked) {
      const n = this.ops.length;
      const doc = this.doc;
      let res: WriteResult;
      try {
        res = await this.store.writeProgress(doc, this.rev);
      } catch (e) {
        this.failed = true;
        this.events.error?.(`Прогресс не сохранился: ${errorText(e)}. Изменения в памяти, запись повторится.`);
        return;
      }
      if (res.ok) {
        this.ops.splice(0, n);
        this.rev = res.rev;
        this.events.saved?.(res.rev);
        continue;
      }
      if ('newer' in res) {
        this.lock(new ProgressSchemaError(res.newer).message);
        return;
      }
      if ('unreadable' in res) {
        this.lock(UNREADABLE_PROGRESS);
        return;
      }
      // Конфликт: прогресс записала другая вкладка. Берём её версию и повторяем свои операции поверх.
      try {
        const { raw, rev } = await this.store.readProgress();
        const base = this.baseFrom(raw);
        if (!base) return;
        this.rev = rev;
        this.doc = this.ops.reduce((d, op) => op(d), base);
        this.events.change?.(this.doc);
      } catch (e) {
        this.failed = true;
        this.events.error?.(`Прогресс не сохранился: ${errorText(e)}. Изменения в памяти, запись повторится.`);
        return;
      }
    }
  }

  /** Документ из хранилища для работы: миграция и распад; схема новее или документ не понять – блокировка и null. */
  private baseFrom(raw: unknown): ProgressDoc | null {
    if (raw === undefined) return defaultProgress();
    if (storedSchema(raw) === 'unreadable') {
      this.lock(UNREADABLE_PROGRESS);
      return null;
    }
    try {
      return decayProgress(migrate(raw), this.now());
    } catch (e) {
      if (!(e instanceof ProgressSchemaError)) throw e;
      this.lock(e.message);
      return null;
    }
  }

  private lock(message: string): void {
    this.locked = message;
    this.events.locked?.(message);
  }
}
