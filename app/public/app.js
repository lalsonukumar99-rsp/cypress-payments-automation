/* Shared helpers for the ACH Pay demo UI */
const Api = {
  token: () => localStorage.getItem('token'),
  async call(method, url, body, extraHeaders = {}) {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Api.token()}`, ...extraHeaders },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && !url.includes('/auth/login')) {
      location.href = '/index.html';
      return new Promise(() => {}); // stop the calling page script while the browser redirects
    }
    const data = res.status === 204 ? null : await res.json();
    return { status: res.status, ok: res.ok, data };
  },
};

function requireLogin() {
  if (!Api.token()) location.href = '/index.html';
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const el = document.querySelector('[data-cy=welcome-user]');
  if (el) el.textContent = user.fullName || '';
}

function showAlert(type, message) {
  const el = document.querySelector('[data-cy=alert]');
  el.className = `alert ${type}`;
  el.textContent = message;
}

function clearErrors() {
  document.querySelectorAll('.field-error').forEach((e) => { e.textContent = ''; });
  const alert = document.querySelector('[data-cy=alert]');
  if (alert) alert.className = 'alert hidden';
}

function showFieldErrors(fields = {}) {
  Object.entries(fields).forEach(([field, msg]) => {
    const el = document.querySelector(`[data-cy=error-${field}]`);
    if (el) el.textContent = msg;
  });
}

const formatUsd = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function logout() {
  await Api.call('POST', '/api/auth/logout');
  localStorage.clear();
  location.href = '/index.html';
}

function renderHeader(active) {
  document.body.insertAdjacentHTML('afterbegin', `
    <header>
      <h1>ACH Pay <small style="opacity:.7">demo</small></h1>
      <nav>
        <a href="/payees.html" data-cy="nav-payees" class="${active === 'payees' ? 'active' : ''}">Payees</a>
        <a href="/pay.html" data-cy="nav-pay" class="${active === 'pay' ? 'active' : ''}">Make a payment</a>
        <a href="/history.html" data-cy="nav-history" class="${active === 'history' ? 'active' : ''}">History</a>
        <span data-cy="welcome-user"></span>
        <button class="secondary" style="margin:0 0 0 12px;padding:6px 12px" data-cy="logout" onclick="logout()">Log out</button>
      </nav>
    </header>`);
}
