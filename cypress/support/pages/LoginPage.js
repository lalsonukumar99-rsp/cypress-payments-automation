class LoginPage {
  visit() {
    cy.visit('/index.html');
    return this;
  }

  login(username, password) {
    if (username) cy.getByCy('username').type(username);
    if (password) cy.getByCy('password').type(password, { log: false });
    cy.getByCy('login-submit').click();
    return this;
  }

  alert() {
    return cy.getByCy('alert');
  }
}

export default new LoginPage();
