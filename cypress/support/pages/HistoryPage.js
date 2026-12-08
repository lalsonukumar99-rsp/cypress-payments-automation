class HistoryPage {
  visit() {
    cy.intercept('GET', '/api/payments*').as('getPayments');
    cy.visit('/history.html');
    cy.wait('@getPayments');
    return this;
  }

  rows() {
    return cy.getByCy('payment-row');
  }

  rowByTrace(trace) {
    return cy.contains('[data-cy="payment-row"]', trace);
  }

  filterBy(status) {
    cy.getByCy('status-filter').select(status);
    cy.wait('@getPayments');
    return this;
  }

  cancel(trace) {
    this.rowByTrace(trace).find('[data-cy="cancel-payment"]').click();
    return this;
  }

  total() {
    return cy.getByCy('total-amount');
  }
}

export default new HistoryPage();
