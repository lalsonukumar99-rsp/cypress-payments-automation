describe('API | Auth', { tags: ['@api', '@smoke'] }, () => {
  beforeEach(() => cy.resetDb());

  it('POST /api/auth/login returns a token and user profile', () => {
    cy.request('POST', '/api/auth/login', { username: 'ach.tester', password: 'Passw0rd!' }).then(({ status, body, duration }) => {
      expect(status).to.eq(200);
      expect(body.token).to.match(/^[a-f0-9]{48}$/);
      expect(body.user).to.deep.include({ username: 'ach.tester', fullName: 'ACH Tester', dailyLimit: 25000 });
      expect(body.user).not.to.have.property('password_hash');
      expect(duration).to.be.lessThan(1000);
    });
  });

  it('rejects bad credentials with 401 and missing fields with 400', () => {
    cy.request({ method: 'POST', url: '/api/auth/login', body: { username: 'ach.tester', password: 'nope' }, failOnStatusCode: false })
      .its('status').should('eq', 401);
    cy.request({ method: 'POST', url: '/api/auth/login', body: {}, failOnStatusCode: false })
      .its('status').should('eq', 400);
  });

  it('protected endpoints need a valid token; logout invalidates it', () => {
    cy.api('GET', '/api/payments', null, { token: 'invalid' }).its('status').should('eq', 401);
    cy.apiToken().then((token) => {
      cy.api('GET', '/api/payments', null, { token }).its('status').should('eq', 200);
      cy.api('POST', '/api/auth/logout', null, { token }).its('status').should('eq', 204);
      cy.api('GET', '/api/payments', null, { token }).its('status').should('eq', 401);
    });
  });
});
