import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { BudgetTableComponent } from './budget-table.component';

describe('BudgetTableComponent', () => {
  let component: BudgetTableComponent;
  let fixture: ComponentFixture<BudgetTableComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [BudgetTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(BudgetTableComponent);
    component = fixture.componentInstance;

    // I added a small signal payload here so the component's constructor/effect
    // has the expected input shape during the test run.
    component.budgets = signal({
      overview: [],
      budgets: []
    });

    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
