import paymentPage from '../../support/pages/PaymentPage';
import historyPage from '../../support/pages/HistoryPage';
import { nextWeekday } from '../../support/utils';

describe('Smoke | Make an ACH payment', { tags: ['@smoke', '@critical'] }, () => {
  beforeEach(() => {
    cy.resetDb();
    cy.loginByApi();
  });

  it('schedules a payment to a saved payee and shows it in history', () => {
    const date = nextWeekday(1);

    paymentPage.visit()
      .makePayment({ payee: 'City Power & Light (****6789)', amount: '125.50', effectiveDate: date, memo: 'Invoice 1001' })
      .its('response.statusCode').should('eq', 201);

    cy.getByCy('confirmation').should('be.visible');
    cy.getByCy('confirmation-status').should('have.text', 'PENDING');
    cy.getByCy('settlement-date').should('have.text', date);
    cy.getByCy('trace-number').invoke('text').should('match', /^\d{15}$/).then((trace) => {
      historyPage.visit();
      historyPage.rowByTrace(trace).within(() => {
        cy.getByCy('row-payee').should('have.text', 'City Power & Light');
        cy.getByCy('row-amount').should('have.text', '$125.50');
        cy.getByCy('row-status').should('have.text', 'PENDING');
      });
    });
  });
});
