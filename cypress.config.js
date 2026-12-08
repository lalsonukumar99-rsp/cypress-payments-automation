const path = require('node:path');
const { defineConfig } = require('cypress');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'app', 'data', 'payments.db');

module.exports = defineConfig({
  reporter: 'cypress-mochawesome-reporter',
  reporterOptions: {
    reportDir: 'cypress/reports',
    reportPageTitle: 'ACH Payments - Cypress Report',
    charts: true,
    embeddedScreenshots: true,
    inlineAssets: true,
  },
  retries: { runMode: 2, openMode: 0 },
  video: false,
  viewportWidth: 1280,
  viewportHeight: 800,
  defaultCommandTimeout: 8000,
  e2e: {
    baseUrl: process.env.BASE_URL || 'http://localhost:3000',
    specPattern: 'cypress/e2e/**/*.cy.js',
    // Cypress 16: values safe to expose to the browser go in `expose` (Cypress.env was removed)
    expose: {
      grepFilterSpecs: true,
      grepOmitFiltered: true,
    },
    setupNodeEvents(on, config) {
      require('cypress-mochawesome-reporter/plugin')(on);
      const { plugin: cypressGrepPlugin } = require('@cypress/grep/plugin');
      cypressGrepPlugin(config);

      on('task', {
        /**
         * Runs a read-only SQL query against the app database so specs can
         * verify what was actually persisted (backend data validation).
         */
        queryDb({ sql, params = [] }) {
          const { DatabaseSync } = require('node:sqlite');
          const db = new DatabaseSync(DB_FILE);
          try {
            if (!/^\s*select/i.test(sql)) throw new Error('queryDb only allows SELECT statements');
            return db.prepare(sql).all(...params).map((row) => ({ ...row }));
          } finally {
            db.close();
          }
        },
        log(message) {
          console.log(message);
          return null;
        },
      });
      return config;
    },
  },
});
