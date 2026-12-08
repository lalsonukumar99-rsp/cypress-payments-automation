import historyPage from '../../support/pages/HistoryPage';
import { nextWeekday, formatUsd } from '../../support/utils';

describe('Regression | Payment history', { tags: ['@regression'] }, () => {
  const amounts = [100, 250.75, 49.25];

  beforeEach(() => {
    cy.resetDb();
    cy.loginByApi();
    // Arrange through the API (fast), assert through the UI
    cy.apiToken().then((token) => {
      amounts.forEach((amount, i) => cy.createPaymentApi({ payeeId: 1, amount, effectiveDate: nextWeekday(1 + i) }, token));
    });
    historyPage.visit();
  });

  it('lists payments newest first with the correct total', () => {
    historyPage.rows().should('have.length', amounts.length);
    historyPage.rows().first().find('[data-cy="row-amount"]').should('have.text', formatUsd(amounts[2]));
    historyPage.total().should('have.text', formatUsd(amounts.reduce((a, b) => a + b, 0)));
  });

  it('cancels a pending payment and removes the cancel action', () => {
    historyPage.rows().first().find('[data-cy="row-trace"]').invoke('text').then((trace) => {
      historyPage.cancel(trace);
      cy.getByCy('alert').should('have.text', `Payment ${trace} cancelled`);
      historyPage.rowByTrace(trace).within(() => {
        cy.getByCy('row-status').should('have.text', 'CANCELLED');
        cy.getByCy('cancel-payment').should('not.exist');
      });
    });
  });

  it('filters by status and shows an empty state when nothing matches', () => {
    historyPage.filterBy('PENDING');
    historyPage.rows().should('have.length', 3);
    historyPage.filterBy('COMPLETED');
    historyPage.rows().should('not.exist');
    cy.getByCy('empty-state').should('be.visible');
    historyPage.total().should('have.text', '$0.00');
  });

  it('renders the empty state from a stubbed API response (cy.intercept)', () => {
    cy.intercept('GET', '/api/payments*', { statusCode: 200, body: [] }).as('emptyList');
    cy.visit('/history.html');
    cy.wait('@emptyList');
    cy.getByCy('empty-state').should('be.visible');
  });
});
