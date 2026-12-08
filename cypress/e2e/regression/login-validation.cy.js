import loginPage from '../../support/pages/LoginPage';

describe('Regression | Login validation', { tags: ['@regression'] }, () => {
  beforeEach(() => {
    cy.resetDb();
    loginPage.visit();
  });

  const cases = [
    { name: 'wrong password', user: 'ach.tester', pass: 'wrong', msg: 'Invalid username or password' },
    { name: 'unknown user', user: 'nobody', pass: 'Passw0rd!', msg: 'Invalid username or password' },
    { name: 'empty username', user: '', pass: 'Passw0rd!', msg: 'Username and password are required' },
    { name: 'empty password', user: 'ach.tester', pass: '', msg: 'Username and password are required' },
  ];

  cases.forEach(({ name, user, pass, msg }) => {
    it(`shows an error for ${name}`, () => {
      loginPage.login(user, pass);
      loginPage.alert().should('be.visible').and('have.text', msg);
      cy.location('pathname').should('eq', '/index.html');
    });
  });

  it('password is masked in the UI', () => {
    cy.getByCy('password').should('have.attr', 'type', 'password');
  });
});
