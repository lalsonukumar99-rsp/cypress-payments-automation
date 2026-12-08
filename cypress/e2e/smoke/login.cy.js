import loginPage from '../../support/pages/LoginPage';
import { USER } from '../../support/constants';

describe('Smoke | Login', { tags: ['@smoke'] }, () => {
  beforeEach(() => cy.resetDb());

  it('valid user signs in and lands on the payment page', () => {
    loginPage.visit().login(USER.username, USER.password);
    cy.location('pathname').should('eq', '/pay.html');
    cy.getByCy('welcome-user').should('have.text', 'ACH Tester');
  });

  it('user can log out and protected pages redirect to sign-in', () => {
    cy.loginByApi();
    cy.visit('/pay.html');
    cy.getByCy('logout').click();
    cy.location('pathname').should('eq', '/index.html');
    cy.visit('/history.html');
    cy.location('pathname').should('eq', '/index.html');
  });
});
