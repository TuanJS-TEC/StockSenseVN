// CI của StockSenseVN: test, build web, migrate và chạy thử API trên database tạm. KHÔNG deploy.
// Không cần .env hay mật khẩu. Chạy trên agent cô lập (nhãn ci-linux).
// Bản pilot: chưa có khối triggers. Polling được thêm bằng commit riêng sau khi pilot đạt.
pipeline {
  agent { label 'ci-linux' }

  options {
    skipDefaultCheckout()
    timeout(time: 20, unit: 'MINUTES')   // tạm, chốt sau khi đo cold build
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20', artifactNumToKeepStr: '5'))
  }

  environment {
    CI = 'true'
    TZ = 'Asia/Ho_Chi_Minh'   
  }

  stages {
    stage('Lấy code') {
      steps {
        deleteDir()
        script {
          def scmInfo = checkout scm
          echo "repo=${scmInfo.GIT_URL} nhánh=${scmInfo.GIT_BRANCH} sha=${scmInfo.GIT_COMMIT}"
        }
        sh 'git rev-parse HEAD && node --version && npm --version && /usr/lib/postgresql/18/bin/postgres --version'
      }
    }
    stage('Cài thư viện') {
      steps { sh 'npm ci --no-audit --no-fund' }
    }
    stage('Kho tri thức') {
      // Schemas, content hashes, approvals and publication of the chat knowledge store; any error fails the build.
      steps { sh 'npm run kb:validate' }
    }
    stage('Test') {
      steps {
        sh 'npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml'
      }
      post {
        always { junit testResults: 'reports/junit.xml', allowEmptyResults: false }
      }
    }
    stage('Build web') {
      steps { sh 'npm run build:web' }
    }
    stage('Migrate và smoke test') {
      steps { sh 'bash ci/smoke.sh' }
    }
  }

  post {
    success { archiveArtifacts artifacts: 'apps/web/dist/**' }
  }
}
