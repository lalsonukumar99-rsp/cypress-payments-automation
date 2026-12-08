import paymentPage from '../../support/pages/PaymentPage';
import payeesPage from '../../support/pages/PayeesPage';
import historyPage from '../../support/pages/HistoryPage';
import { nextWeekday } from '../../support/utils';

/**
 * Integration tests: act through the UI, then verify the API response
 * AND the rows persisted in the database (SQL validation).
 */
describe('Integration | UI → API → Database', { tags: ['@integration'] }, () => {
  beforeEach(() => {
    cy.resetDb();
    cy.loginByApi();
  });

  it('a UI payment is stored with the correct amount (in cents), status, trace and audit trail', () => {
    const date = nextWeekday(1);
    paymentPage.visit()
      .makePayment({ payee: 'Metro Water Utility (****4321)', amount: '310.45', effectiveDate: date, memo: 'Q4 water bill' })
      .then(({ response }) => {
        expect(response.statusCode).to.eq(201);
        const { id, traceNumber } = response.body;

        cy.queryDb(
          `SELECT p.amount_cents, p.status, p.effective_date, p.memo, p.trace_number, p.sec_code, y.name AS payee
           FROM payments p JOIN payees y ON y.id = p.payee_id WHERE p.id = ?`,
          [id],
        ).then(([row]) => {
          expect(row).to.deep.include({
            amount_cents: 31045,
            status: 'PENDING',
            effective_date: date,
            memo: 'Q4 water bill',
            trace_number: traceNumber,
            sec_code: 'PPD',
            payee: 'Metro Water Utility',
          });
        });

        cy.queryDb('SELECT from_status, to_status FROM audit_log WHERE payment_id = ? ORDER BY id', [id])
          .should('deep.equal', [{ from_status: null, to_status: 'PENDING' }]);
      });
  });

  it('full account numbers are never stored in plain text (security check)', () => {
    const accountNumber = '9876543210';
    payeesPage.visit().addPayee({ name: 'Secure Storage Check', routingNumber: '121000358', accountNumber });
    payeesPage.alert().should('contain.text', 'saved');

    cy.queryDb('SELECT * FROM payees WHERE name = ?', ['Secure Storage Check']).then(([row]) => {
      expect(row.account_last4).to.eq('3210');
      expect(row.account_hash).to.match(/^[a-f0-9]{64}$/);
      Object.values(row).forEach((value) => expect(String(value)).not.to.eq(accountNumber));
    });
    cy.api('GET', '/api/payees').then(({ status, body }) => {
      expect(status).to.eq(200);
      body.forEach((payee) => {
        expect(payee).not.to.have.property('accountNumber');
        expect(JSON.stringify(payee)).not.to.contain(accountNumber);
      });
    });
  });

  it('cancelling in the UI updates the DB status and writes an audit entry', () => {
    cy.apiToken().then((token) => cy.createPaymentApi({ payeeId: 1, amount: '99.99', effectiveDate: nextWeekday(2) }, token))
      .then((payment) => {
        historyPage.visit().cancel(payment.traceNumber);
        historyPage.rowByTrace(payment.traceNumber).find('[data-cy="row-status"]').should('have.text', 'CANCELLED');

        cy.queryDb('SELECT status FROM payments WHERE id = ?', [payment.id]).its('0.status').should('eq', 'CANCELLED');
        cy.queryDb('SELECT to_status FROM audit_log WHERE payment_id = ? ORDER BY id', [payment.id])
          .then((rows) => expect(rows.map((r) => r.to_status)).to.deep.eq(['PENDING', 'CANCELLED']));
      });
  });

  it('batch processing settles good payments and applies ACH return codes (R01, R03)', () => {
    cy.fixture('payees').then(({ returnScenarios }) => {
      cy.apiToken().then((token) => {
        const date = nextWeekday(1);
        cy.createPaymentApi({ payeeId: 1, amount: '20', effectiveDate: date }, token);
        returnScenarios.forEach((scenario) => {
          cy.createPayeeApi({ name: scenario.name, routingNumber: scenario.routingNumber, accountNumber: scenario.accountNumber }, token)
            .then((payee) => cy.createPaymentApi({ payeeId: payee.id, amount: '35', effectiveDate: date }, token));
        });

        cy.api('POST', '/api/payments/process-batch', null, { token }).its('body')
          .should('deep.equal', { processed: 3, completed: 1, returned: 2 });
      });

      historyPage.visit();
      returnScenarios.forEach(({ name, returnCode }) => {
        cy.contains('[data-cy="payment-row"]', name).within(() => {
          cy.getByCy('row-status').should('have.text', 'RETURNED');
          cy.getByCy('row-return-code').should('have.text', returnCode);
        });
      });
      cy.contains('[data-cy="payment-row"]', 'City Power & Light').find('[data-cy="row-status"]').should('have.text', 'COMPLETED');

      cy.queryDb("SELECT return_code, COUNT(*) AS n FROM payments WHERE status = 'RETURNED' GROUP BY return_code ORDER BY return_code")
        .should('deep.equal', [{ return_code: 'R01', n: 1 }, { return_code: 'R03', n: 1 }]);
    });
  });

  it('DB totals match the total shown in the UI', () => {
    cy.apiToken().then((token) => {
      ['10.10', '20.20', '30.30'].forEach((amount, i) => cy.createPaymentApi({ payeeId: 2, amount, effectiveDate: nextWeekday(1 + i) }, token));
    });
    historyPage.visit();
    cy.queryDb('SELECT SUM(amount_cents) AS cents FROM payments WHERE user_id = 1').its('0.cents').then((cents) => {
      historyPage.total().should('have.text', `$${(cents / 100).toFixed(2)}`);
    });
  });
});
