import payeesPage from '../../support/pages/PayeesPage';
import { uniqueAccount } from '../../support/utils';

describe('Regression | Payee management', { tags: ['@regression'] }, () => {
  beforeEach(() => {
    cy.resetDb();
    cy.loginByApi();
    payeesPage.visit();
  });

  it('adds a payee and shows only the last 4 digits of the account', function () {
    cy.fixture('payees').then(({ valid }) => {
      const payee = valid[0];
      payeesPage.addPayee(payee);
      payeesPage.alert().should('contain.text', `Payee "${payee.name}" saved`);
      payeesPage.rowByName(payee.name).within(() => {
        cy.getByCy('payee-row-account').should('have.text', `****${payee.accountNumber.slice(-4)}`);
      });
      cy.get('body').should('not.contain.text', payee.accountNumber);
    });
  });

  context('routing number validation (ABA checksum)', () => {
    beforeEach(() => cy.fixture('payees').as('data'));

    it('rejects every invalid routing number from the data set', function () {
      this.data.invalidRouting.forEach(({ routingNumber, reason }) => {
        cy.log(`Routing ${routingNumber}: ${reason}`);
        payeesPage.addPayee({ name: 'Bad Routing', routingNumber, accountNumber: uniqueAccount() });
        payeesPage.fieldError('routingNumber').should('have.text', 'Invalid routing number');
      });
      payeesPage.rows().should('have.length', 2);
    });
  });

  context('account number validation', () => {
    beforeEach(() => cy.fixture('payees').as('data'));

    it('rejects account numbers outside 4-17 digits', function () {
      this.data.invalidAccount.forEach(({ accountNumber, reason }) => {
        cy.log(`Account ${accountNumber}: ${reason}`);
        payeesPage.addPayee({ name: 'Bad Account', routingNumber: '021000021', accountNumber });
        payeesPage.fieldError('accountNumber').should('have.text', 'Account number must be 4-17 digits');
      });
    });
  });

  it('shows all field errors when the form is submitted empty', () => {
    cy.getByCy('payee-submit').click();
    payeesPage.fieldError('name').should('not.be.empty');
    payeesPage.fieldError('routingNumber').should('have.text', 'Invalid routing number');
    payeesPage.fieldError('accountNumber').should('have.text', 'Account number must be 4-17 digits');
  });

  it('blocks saving the same bank account twice', () => {
    payeesPage.addPayee({ name: 'Duplicate Power', routingNumber: '021000021', accountNumber: '123456789' });
    payeesPage.alert().should('have.text', 'This bank account is already saved');
  });

  it('cannot delete a payee that has a pending payment', () => {
    cy.apiToken().then((token) => {
      cy.createPaymentApi({ payeeId: 1, amount: 50 }, token);
    });
    payeesPage.deletePayee('City Power & Light');
    payeesPage.alert().should('have.text', 'Cancel pending payments first');
    payeesPage.rows().should('have.length', 2);
  });

  it('deletes a payee with no pending payments', () => {
    payeesPage.deletePayee('Metro Water Utility');
    payeesPage.alert().should('have.text', 'Payee deleted');
    payeesPage.rows().should('have.length', 1);
  });
});
