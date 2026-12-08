pipeline {
  agent {
    docker { image 'cypress/browsers:latest' }
  }

  parameters {
    choice(name: 'SUITE', choices: ['all', 'smoke', 'regression', 'integration', 'api'], description: 'Suite to run')
    choice(name: 'BROWSER', choices: ['chrome', 'firefox', 'electron'], description: 'Browser')
  }

  triggers { cron('H 2 * * 1-5') }
  options { timeout(time: 30, unit: 'MINUTES') }
  environment { CI = 'true' }

  stages {
    stage('Install') { steps { sh 'npm install' } }
    stage('Lint') { steps { sh 'npm run lint' } }
    stage('Test') {
      steps {
        script {
          def spec = params.SUITE == 'all' ? '' : "--spec 'cypress/e2e/${params.SUITE}/**/*.cy.js'"
          sh "npx start-server-and-test start:app http://localhost:3000/api/health \"cypress run --browser ${params.BROWSER} ${spec}\""
        }
      }
    }
  }

  post {
    always {
      publishHTML(target: [reportDir: 'cypress/reports', reportFiles: 'index.html', reportName: 'Cypress Report', keepAll: true, allowMissing: true, alwaysLinkToLastBuild: true])
      archiveArtifacts artifacts: 'cypress/screenshots/**', allowEmptyArchive: true
    }
  }
}
