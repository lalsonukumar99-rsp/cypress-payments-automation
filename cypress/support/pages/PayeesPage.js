class PayeesPage {
  visit() {
    cy.visit('/payees.html');
    return this;
  }

  addPayee({ name, routingNumber, accountNumber, accountType = 'CHECKING' }) {
    if (name) { cy.getByCy('payee-name').clear(); cy.getByCy('payee-name').type(name); }
    if (routingNumber) { cy.getByCy('routing-number').clear(); cy.getByCy('routing-number').type(routingNumber); }
    if (accountNumber) { cy.getByCy('account-number').clear(); cy.getByCy('account-number').type(accountNumber); }
    cy.getByCy('account-type').select(accountType);
    cy.getByCy('payee-submit').click();
    return this;
  }

  rows() {
    return cy.getByCy('payee-row');
  }

  rowByName(name) {
    return cy.contains('[data-cy="payee-row"]', name);
  }

  deletePayee(name) {
    this.rowByName(name).find('[data-cy="payee-delete"]').click();
    return this;
  }

  fieldError(field) {
    return cy.getByCy(`error-${field}`);
  }

  alert() {
    return cy.getByCy('alert');
  }
}

export default new PayeesPage();
