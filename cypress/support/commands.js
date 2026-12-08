/* ---------- selectors ---------- */
Cypress.Commands.add('getByCy', (value, options) => cy.get(`[data-cy="${value}"]`, options));

/* ---------- test data management ---------- */
Cypress.Commands.add('resetDb', () => {
  cy.request('POST', '/api/test/reset').its('body.reset').should('eq', true);
});

/* ---------- auth ---------- */
/**
 * Logs in through the API and caches the session with cy.session(),
 * so UI tests skip the login screen and run much faster.
 */
Cypress.Commands.add('loginByApi', (username = Cypress.env('username'), password = Cypress.env('password')) => {
  cy.session(
    [username, password],
    () => {
      cy.request('POST', '/api/auth/login', { username, password }).then(({ body }) => {
        window.localStorage.setItem('token', body.token);
        window.localStorage.setItem('user', JSON.stringify(body.user));
        Cypress.env('token', body.token);
      });
    },
    {
      validate() {
        // Session is valid only if the stored token is still accepted by the API
        cy.window().then((win) =>
          cy.request({
            url: '/api/payees',
            headers: { Authorization: `Bearer ${win.localStorage.getItem('token')}` },
            failOnStatusCode: false,
          }).its('status').should('eq', 200));
      },
      cacheAcrossSpecs: false,
    },
  );
});

/** Returns a fresh API token (for API-level setup / API specs) */
Cypress.Commands.add('apiToken', (username = Cypress.env('username'), password = Cypress.env('password')) =>
  cy.request('POST', '/api/auth/login', { username, password }).its('body.token'));

/** Generic authenticated API call that never fails the test on 4xx so specs can assert on it */
Cypress.Commands.add('api', (method, url, body, { token, headers = {} } = {}) => {
  const doRequest = (t) =>
    cy.request({ method, url, body, headers: { Authorization: `Bearer ${t}`, ...headers }, failOnStatusCode: false });
  return token ? doRequest(token) : cy.apiToken().then(doRequest);
});

Cypress.Commands.add('createPayeeApi', (payee, token) =>
  cy.api('POST', '/api/payees', payee, { token }).then((res) => {
    expect(res.status, 'create payee').to.eq(201);
    return res.body;
  }));

Cypress.Commands.add('createPaymentApi', (payment, token) =>
  cy.api('POST', '/api/payments', payment, { token }).then((res) => {
    expect(res.status, 'create payment').to.eq(201);
    return res.body;
  }));

/* ---------- database ---------- */
Cypress.Commands.add('queryDb', (sql, params = []) => cy.task('queryDb', { sql, params }));
