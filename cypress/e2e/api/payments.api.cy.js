import Ajv from 'ajv';
import { nextWeekday } from '../../support/utils';

const ajv = new Ajv({ allErrors: true });

describe('API | Payees & Payments', { tags: ['@api', '@regression'] }, () => {
  let token;

  beforeEach(() => {
    cy.resetDb();
    cy.apiToken().then((t) => { token = t; });
    cy.fixture('schemas').as('schemas');
  });

  it('GET /api/payees matches the contract and masks account numbers', function () {
    const validate = ajv.compile(this.schemas.payee);
    cy.api('GET', '/api/payees', null, { token }).then(({ status, body }) => {
      expect(status).to.eq(200);
      expect(body).to.have.length(2);
      body.forEach((payee) => expect(validate(payee), ajv.errorsText(validate.errors)).to.be.true);
    });
  });

  it('POST /api/payees returns 422 with per-field errors', () => {
    cy.api('POST', '/api/payees', { name: 'X', routingNumber: '123456789', accountNumber: '12', accountType: 'CREDIT' }, { token })
      .then(({ status, body }) => {
        expect(status).to.eq(422);
        expect(body.fields).to.have.all.keys('name', 'routingNumber', 'accountNumber', 'accountType');
      });
  });

  it('POST /api/payments creates a PENDING payment matching the schema', function () {
    const validate = ajv.compile(this.schemas.payment);
    cy.api('POST', '/api/payments', { payeeId: 1, amount: '42.10', effectiveDate: nextWeekday(1), memo: 'api' }, { token })
      .then(({ status, body }) => {
        expect(status).to.eq(201);
        expect(validate(body), ajv.errorsText(validate.errors)).to.be.true;
        expect(body).to.deep.include({ amount: 42.1, status: 'PENDING', payeeName: 'City Power & Light' });
      });
  });

  it('Idempotency-Key prevents double charging on retries', () => {
    const headers = { 'Idempotency-Key': `retry-${Date.now()}` };
    const body = { payeeId: 1, amount: '500', effectiveDate: nextWeekday(1) };
    cy.api('POST', '/api/payments', body, { token, headers }).then((first) => {
      expect(first.status).to.eq(201);
      cy.api('POST', '/api/payments', body, { token, headers }).then((retry) => {
        expect(retry.status).to.eq(200);
        expect(retry.body.id).to.eq(first.body.id);
      });
    });
    cy.api('GET', '/api/payments', null, { token }).its('body').should('have.length', 1);
  });

  it('state machine: only PENDING payments can be cancelled', () => {
    cy.createPaymentApi({ payeeId: 1, amount: '15', effectiveDate: nextWeekday(1) }, token).then(({ id }) => {
      cy.api('POST', `/api/payments/${id}/cancel`, null, { token }).its('body.status').should('eq', 'CANCELLED');
      cy.api('POST', `/api/payments/${id}/cancel`, null, { token }).then(({ status, body }) => {
        expect(status).to.eq(409);
        expect(body.message).to.eq('Cannot cancel a CANCELLED payment');
      });
    });
  });

  it('users cannot read or cancel another user\'s payment (authorization)', () => {
    cy.createPaymentApi({ payeeId: 1, amount: '15', effectiveDate: nextWeekday(1) }, token).then(({ id }) => {
      cy.apiToken('low.limit', 'Passw0rd!').then((otherToken) => {
        cy.api('GET', `/api/payments/${id}`, null, { token: otherToken }).its('status').should('eq', 404);
        cy.api('POST', `/api/payments/${id}/cancel`, null, { token: otherToken }).its('status').should('eq', 404);
      });
    });
  });

  it('GET /api/payments?status= filters results', () => {
    cy.createPaymentApi({ payeeId: 1, amount: '1', effectiveDate: nextWeekday(1) }, token).then(({ id }) => {
      cy.api('POST', `/api/payments/${id}/cancel`, null, { token });
    });
    cy.createPaymentApi({ payeeId: 2, amount: '2', effectiveDate: nextWeekday(1) }, token);
    cy.api('GET', '/api/payments?status=cancelled', null, { token }).its('body').should('have.length', 1)
      .its('0.status').should('eq', 'CANCELLED');
  });

  it('unknown payment returns 404', () => {
    cy.api('GET', '/api/payments/99999', null, { token }).its('status').should('eq', 404);
  });
});
