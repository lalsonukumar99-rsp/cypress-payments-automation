class PaymentPage {
  visit() {
    cy.intercept('GET', '/api/payees').as('getPayees');
    cy.visit('/pay.html');
    cy.wait('@getPayees');
    return this;
  }

  fillForm({ payee, amount, effectiveDate, memo }) {
    if (payee) cy.getByCy('payee-select').select(payee);
    if (amount !== undefined) { cy.getByCy('amount').clear(); cy.getByCy('amount').type(String(amount)); }
    if (effectiveDate) { cy.getByCy('effective-date').clear(); cy.getByCy('effective-date').type(effectiveDate); }
    if (memo) { cy.getByCy('memo').clear(); cy.getByCy('memo').type(memo); }
    return this;
  }

  review() {
    cy.getByCy('review-payment').click();
    return this;
  }

  confirm() {
    cy.intercept('POST', '/api/payments').as('createPayment');
    cy.getByCy('confirm-payment').click();
    return cy.wait('@createPayment');
  }

  /** Full happy path: fill → review → confirm. Yields the intercepted API call. */
  makePayment(data) {
    this.fillForm(data).review();
    return this.confirm();
  }

  fieldError(field) {
    return cy.getByCy(`error-${field}`);
  }

  alert() {
    return cy.getByCy('alert');
  }
}

export default new PaymentPage();
