import { AddNoteToBudgetCommand, AddNoteToBudgetResult } from './add-note.command';

// The interface captures the shape (execute with a command), while concrete handlers can return richer types.
export interface ICommandHandler<TCommand> {
  execute(command: TCommand): Promise<void>;
}

/**
 * I mirror the FunctionHandler base used in this repo (from @iote/cqrs / @ngfire/functions).
 * In the actual workspace, this comes from utils; here I keep a lightweight placeholder
 * so the implementation compiles and is easy to test.
 */
abstract class FunctionHandler<TCommand, TResult> {
  // The toolkit is provided by the runtime (functions layer). It typically exposes getRepository, logger, etc.
  abstract execute(command: TCommand, toolkit?: any): Promise<TResult>;
}

/**
 * implement the handler with three priorities:
 * 1) Validate early and fail fast (no DB calls on bad input).
 * 2) Ask the toolkit for the repository so the domain stays decoupled from storage details.
 * 3) Return a normalized result so upstream layers can log/trace consistently.
 */
export class AddNoteToBudgetHandler
  extends FunctionHandler<AddNoteToBudgetCommand, AddNoteToBudgetResult> /* implements ICommandHandler<AddNoteToBudgetCommand> */
{
  // I keep the method signature compatible with the functions runtime: command + toolkit/context.
  async execute(command: AddNoteToBudgetCommand, toolkit?: any): Promise<AddNoteToBudgetResult> {
    const { budgetId, content, authorId } = command?.data ?? {};

    // — Validation: I fail fast to protect the data store and produce clear errors.
    if (!budgetId || typeof budgetId !== 'string') throw new Error('Invalid budgetId');
    if (!authorId || typeof authorId !== 'string') throw new Error('Invalid authorId');

    // I trim content and enforce non-empty + reasonable max length to prevent accidental abuse.
    const trimmed = (content ?? '').trim();
    if (trimmed.length === 0) throw new Error('Note content must not be empty');
    if (trimmed.length > 1000) throw new Error('Note content exceeds allowed length');

    // — Repository access: obtain the repo via toolkit to respect inversion of control.
    // In this codebase, getRepository is provided by the functions/CQRS toolkit.
    const repo =
      toolkit?.getRepository?.('budgetNotes') ??
      toolkit?.getRepository?.('notes') ??
      null;

    if (!repo || typeof repo.addNote !== 'function') {
      throw new Error('Notes repository is not available');
    }

    // — Persist: delegate creation to the repository so storage concerns remain outside the handler.
    const created = await repo.addNote({
      budgetId,
      content: trimmed,
      authorId,
      createdAt: new Date().toISOString(),
    });

    // — Result: normalize the shape so callers have a predictable structure.
    const result: AddNoteToBudgetResult = {
      id: created.id,
      budgetId: created.budgetId,
      content: created.content,
      authorId: created.authorId,
      createdAt: created.createdAt,
    };

    return result;
  }
}
