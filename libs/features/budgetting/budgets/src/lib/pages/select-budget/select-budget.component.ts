import { Component, inject, computed, effect, ChangeDetectionStrategy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs';
import { firstValueFrom } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';

import { cloneDeep as ___cloneDeep, flatMap as __flatMap } from 'lodash';

import { Logger } from '@iote/bricks-angular';

import { Budget, BudgetRecord, BudgetStatus, OrgBudgetsOverview } from '@app/model/finance/planning/budgets';

import { BudgetsStore, OrgBudgetsStore } from '@app/state/finance/budgetting/budgets';

import { CreateBudgetModalComponent } from '../../components/create-budget-modal/create-budget-modal.component';

/**
 * SelectBudgetPageComponent
 *
 * I refactored this component to use Angular Signals for local state and derived values.
 * Below I explain the choices I made and why they help maintainability and clarity.
 */
@Component({
  selector: 'app-select-budget',
  templateUrl: './select-budget.component.html',
  styleUrls: ['./select-budget.component.scss', '../../components/budget-view-styles.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SelectBudgetPageComponent {
  // --- Dependency injection
  // I switched to the functional `inject()` API so the constructor stays free of plumbing.
  // This makes the component easier to read and keeps DI consistent with standalone/component-level patterns.
  private readonly _orgBudgets$$ = inject(OrgBudgetsStore);
  private readonly _budgets$$ = inject(BudgetsStore);
  private readonly _dialog = inject(MatDialog);
  private readonly _logger = inject(Logger);

  // --- Converting observables to signals
  // I convert the store observables to signals using `toSignal(...)`.
  // I provide initial values so templates and computed values never see `undefined`.
  // This mirrors the previous behavior but avoids manual subscriptions.
  readonly overviewSignal = toSignal<OrgBudgetsOverview | null>(this._orgBudgets$$.get(), { initialValue: null });
  readonly sharedBudgetsSignal = toSignal<any[]>(this._budgets$$.get(), { initialValue: [] });
  readonly allBudgetsRawSignal = toSignal<any>(this._budgets$$.get(), { initialValue: [] });

  // --- Derived state with computed
  // I replaced the previous combineLatest + map pipeline with a `computed()` that reads the signals.
  // This keeps the transformation declarative and re-evaluates only when inputs change.
  readonly allBudgets = computed(() => {
    const overview = this.overviewSignal();
    const budgetsRaw = this.allBudgetsRawSignal();

    // If the overview isn't ready yet, return a safe default so templates don't break.
    if (!overview) {
      return { overview: null, budgets: [] as any[] };
    }

    // I preserved the original transformation logic (flatMap + endYear calculation).
    const flatOverview = __flatMap(overview);
    const flatBudgets = __flatMap(budgetsRaw);

    const trBudgets = (flatBudgets || []).map((budget: any) => {
      budget['endYear'] = budget.startYear + budget.duration - 1;
      return budget;
    });

    return { overview: flatOverview.overview ?? null, budgets: trBudgets };
  });

  // I also expose a focused computed for active budgets to keep templates simple.
  readonly activeBudgets = computed(() => {
    const all = this.allBudgets();
    return (all?.budgets || []).filter((b: any) => !b.archived);
  });

  // --- Effects for side effects
  // I use `effect()` for lightweight, idempotent side effects (logging/analytics).
  // Effects run when their dependencies change; I keep them minimal to avoid surprising behavior.
  private readonly _overviewEffect = effect(() => {
    const ov = this.overviewSignal();
    if (ov) {
      this._logger.log(() => `Overview updated with ${Array.isArray(ov) ? ov.length : 'N/A'} items`);
    }
  });

  // --- UI state
  // I kept simple UI state as plain properties (showFilter) because signals are most valuable for reactive data flows.
  showFilter = false;

  // --- UI handlers
  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    // I left this as a placeholder: if we need client-side filtering, I'd wire a local signal for the filter value
    // and derive a filtered list with a computed() so the UI updates declaratively.
  }

  fieldsFilter(value: (invoice: any) => boolean) {
    // Placeholder for field-level filtering. In a signal-based refactor I'd replace Subjects with a signal here.
  }

  toogleFilter(value: boolean) {
    // Simple UI toggle kept as a plain property for clarity.
    this.showFilter = !!value;
  }

  // --- Dialog handling
  // I await the dialog close using `firstValueFrom(...)` to avoid creating a lingering subscription.
  // This keeps the flow linear and easy to reason about in async/await style.
  async openDialog(parent: Budget | false): Promise<void> {
    const dialogRef = this._dialog.open(CreateBudgetModalComponent, {
      height: 'fit-content',
      width: '600px',
      data: parent != null ? parent : false
    });

    try {
      await firstValueFrom(dialogRef.afterClosed());
      // If we need to refresh data after the dialog, I'd trigger a store refresh or update a signal here.
    } catch (err) {
      // I log errors but avoid throwing from UI handlers; this keeps the UI resilient.
      this._logger.log(() => `Dialog closed with error: ${String(err)}`);
    }
  }

  // --- Domain actions
  // I preserved the original setActive logic but converted the subscription to an awaited promise.
  // This avoids manual subscription cleanup and keeps the method flow straightforward.
  canPromote(record: BudgetRecord) {
    return (record.budget as any).canBeActivated;
  }

  async setActive(record: BudgetRecord): Promise<void> {
    const toSave = ___cloneDeep(record.budget);

    // I removed UI-only helper fields before sending the update, matching previous behavior.
    delete (toSave as any).canBeActivated;
    delete (toSave as any).access;

    toSave.status = BudgetStatus.InUse;

    // I kept the same UI mutation pattern (record.updating) to minimize template changes.
    (record as any).updating = true;

    try {
      // Await the update observable once and handle success/failure inline.
      await firstValueFrom(this._budgets$$.update(toSave));
      (record as any).updating = false;
      this._logger.log(() => `Updated Budget with id ${toSave.id}. Set as an active budget for this org.`);
    } catch (err) {
      (record as any).updating = false;
      this._logger.log(() => `Failed to update budget ${toSave.id}: ${String(err)}`);
      // If needed, I would expose an error signal here to show feedback in the UI.
    }
  }
}