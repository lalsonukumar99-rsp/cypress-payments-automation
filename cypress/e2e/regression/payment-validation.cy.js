import paymentPage from '../../support/pages/PaymentPage';
import { isoDate, nextSaturday, addDays, nextWeekday } from '../../support/utils';

const PAYEE = 'City Power & Light (****6789)';

describe('Regression | Payment rules', { tags: ['@regression'] }, () => {
  beforeEach(() => {
    cy.resetDb();
    cy.loginByApi();
  });

  context('client-side validation', () => {
    beforeEach(() => {
      paymentPage.visit();
    });

    it('requires a payee and a positive amount before review', () => {
      paymentPage.review();
      paymentPage.fieldError('payeeId').should('have.text', 'Select a valid payee');
      paymentPage.fieldError('amount').should('have.text', 'Amount must be greater than 0');
      cy.getByCy('review-panel').should('not.be.visible');
    });

    it('review screen shows formatted amount, payee and date; edit goes back', () => {
      const date = nextWeekday(2);
      paymentPage.fillForm({ payee: PAYEE, amount: '1234.5', effectiveDate: date }).review();
      cy.getByCy('review-amount').should('have.text', '$1,234.50');
      cy.getByCy('review-payee').should('have.text', PAYEE);
      cy.getByCy('review-date').should('have.text', date);
      cy.getByCy('edit-payment').click();
      cy.getByCy('payment-form').should('be.visible');
      cy.getByCy('amount').should('have.value', '1234.5');
    });
  });

  context('server-side amount validation (data-driven)', () => {
    beforeEach(() => cy.fixture('payments').as('data'));

    it('rejects invalid amounts with the right message', function () {
      this.data.amountValidation.forEach(({ amount, error }) => {
        cy.apiToken().then((token) =>
          cy.api('POST', '/api/payments', { payeeId: 1, amount, effectiveDate: nextWeekday(1) }, { token })
            .then((res) => {
              expect(res.status, `amount ${amount}`).to.eq(422);
              expect(res.body.fields.amount).to.eq(error);
            }));
      });
    });

    it('accepts boundary amounts ($0.01, $9,999.99, $10,000.00)', function () {
      cy.apiToken().then((token) => {
        this.data.boundaryAmounts.forEach((amount, i) => {
          cy.api('POST', '/api/payments', { payeeId: 1, amount, effectiveDate: nextWeekday(1 + i) }, { token })
            .its('status').should('eq', 201);
        });
      });
    });
  });

  it('rejects a past effective date', () => {
    paymentPage.visit().fillForm({ payee: PAYEE, amount: '10', effectiveDate: isoDate(-1) }).review();
    paymentPage.confirm();
    paymentPage.fieldError('effectiveDate').should('have.text', 'Date cannot be in the past');
  });

  it('moves a weekend payment to the next business day (Monday)', () => {
    const saturday = nextSaturday();
    paymentPage.visit().makePayment({ payee: PAYEE, amount: '75', effectiveDate: saturday });
    cy.getByCy('settlement-date').should('have.text', addDays(saturday, 2));
  });

  it('warns about a possible duplicate and allows sending after a second confirmation', () => {
    const date = nextWeekday(3);
    cy.apiToken().then((token) => cy.createPaymentApi({ payeeId: 1, amount: '200', effectiveDate: date }, token));

    paymentPage.visit().fillForm({ payee: PAYEE, amount: '200', effectiveDate: date }).review();
    paymentPage.confirm().its('response.statusCode').should('eq', 409);
    paymentPage.alert().should('contain.text', 'same payee, amount and date');

    paymentPage.confirm().its('response.statusCode').should('eq', 201);
    cy.getByCy('confirmation').should('be.visible');
  });

  it('enforces the daily limit for a low-limit user', () => {
    cy.request('POST', '/api/auth/login', { username: 'low.limit', password: 'Passw0rd!' }).its('body.token').then((token) => {
      cy.createPayeeApi({ name: 'Small Biz', routingNumber: '021000021', accountNumber: '11112222' }, token).then((payee) => {
        const date = nextWeekday(1);
        cy.createPaymentApi({ payeeId: payee.id, amount: '400', effectiveDate: date }, token);
        cy.api('POST', '/api/payments', { payeeId: payee.id, amount: '150', effectiveDate: date }, { token }).then((res) => {
          expect(res.status).to.eq(422);
          expect(res.body.error).to.eq('DAILY_LIMIT_EXCEEDED');
          expect(res.body.message).to.contain('Remaining: $100.00');
        });
      });
    });
  });
});
