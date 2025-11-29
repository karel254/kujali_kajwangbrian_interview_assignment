import {
  Component,
  EventEmitter,
  Input,
  Output,
  ViewChild,
  AfterViewInit,
  inject,
  effect,
  ChangeDetectionStrategy,
  Signal
} from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { MatDialog } from '@angular/material/dialog';
import { MatSort } from '@angular/material/sort';
import { Router } from '@angular/router';

import { Budget, BudgetRecord } from '@app/model/finance/planning/budgets';

import { ShareBudgetModalComponent } from '../share-budget-modal/share-budget-modal.component';
import { CreateBudgetModalComponent } from '../create-budget-modal/create-budget-modal.component';
import { ChildBudgetsModalComponent } from '../../modals/child-budgets-modal/child-budgets-modal.component';

/**
 * BudgetTableComponent
 *
 * I refactored this component to accept a Signal from the parent instead of an Observable.
 * - I removed SubSink and manual subscriptions.
 * - I use an effect() to react to the incoming signal and update the MatTableDataSource.
 * - I kept the public API (inputs/outputs) and table behavior unchanged so the UI remains identical.
 */
@Component({
  selector: 'app-budget-table',
  templateUrl: './budget-table.component.html',
  styleUrls: ['./budget-table.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BudgetTableComponent implements AfterViewInit {
  // --- Inputs / Outputs
  // I expect the parent to pass a Signal with the same shape previously emitted by budgets$.
  @Input() budgets!: Signal<{ overview: BudgetRecord[]; budgets: any[] } | null>;
  @Input() canPromote = false;

  @Output() doPromote = new EventEmitter<void>();

  // --- Table state
  dataSource = new MatTableDataSource<any>();
  displayedColumns: string[] = ['name', 'status', 'startYear', 'duration', 'actions'];

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild('sort', { static: true }) sort!: MatSort;

  // Local copy of overview for operations like opening child dialogs.
  overviewBudgets: BudgetRecord[] = [];

  // DI via inject() to keep constructor empty and the component easier to read.
  private readonly _router$$ = inject(Router);
  private readonly _dialog = inject(MatDialog);

  constructor() {
    // I use an effect to update the table whenever the parent-provided signal changes.
    // This replaces the previous `this.budgets$.pipe(tap(...)).subscribe()` pattern.
    effect(() => {
      const payload = this.budgets ? this.budgets() : null;

      if (!payload) {
        // No data yet: clear table and overview to keep UI consistent.
        this.overviewBudgets = [];
        this.dataSource.data = [];
        return;
      }

      // Preserve the same assignment semantics as before.
      this.overviewBudgets = payload.overview || [];
      this.dataSource.data = payload.budgets || [];
      // paginator and sort are attached in ngAfterViewInit; MatTableDataSource will use them when present.
    });
  }

  ngAfterViewInit(): void {
    // Attach paginator and sort after view init as before.
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  // --- Access control helper (kept as-is)
  access(requested: any) {
    switch (requested) {
      case 'view':
      case 'clone':
        return true;
      case 'edit':
        return true;
    }
    return false;
  }

  // --- UI helpers
  filterAccountRecords(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();

    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  promote() {
    if (this.canPromote) {
      this.doPromote.emit();
    }
  }

  // --- Dialogs and navigation (behavior unchanged)
  openShareBudgetDialog(parent: Budget | false): void {
    this._dialog.open(ShareBudgetModalComponent, {
      panelClass: 'no-pad-dialog',
      width: '600px',
      data: parent != null ? parent : false
    });
  }

  openCloneBudgetDialog(parent: Budget | false): void {
    this._dialog.open(CreateBudgetModalComponent, {
      height: 'fit-content',
      width: '600px',
      data: parent != null ? parent : false
    });
  }

  openChildBudgetDialog(parent: Budget): void {
    const found = this.overviewBudgets.find((budget) => budget.budget.id === parent.id);
    let children: any = found?.children ?? [];
    children = children?.map((child) => child.budget);
    this._dialog.open(ChildBudgetsModalComponent, {
      height: 'fit-content',
      minWidth: '600px',
      data: { parent: parent, budgets: children }
    });
  }

  goToDetail(budgetId: string, action: string) {
    this._router$$.navigate(['budgets', budgetId, action]).then(() => this._dialog.closeAll());
  }

  deleteBudget(budget: Budget) {
    // intentionally left blank (same as original)
  }

  translateStatus(status: number) {
    switch (status) {
      case 1:
        return 'BUDGET.STATUS.ACTIVE';
      case 0:
        return 'BUDGET.STATUS.DESIGN';
      case 9:
        return 'BUDGET.STATUS.NO-USE';
      case -1:
        return 'BUDGET.STATUS.DELETED';
      default:
        return '';
    }
  }
}
