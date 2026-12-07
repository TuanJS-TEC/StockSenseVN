// CI của StockSenseVN: test, build web, migrate và chạy thử API trên database tạm. KHÔNG deploy.
// Không cần .env hay mật khẩu. Chạy trên agent cô lập (nhãn ci-linux).
// Trigger: SCM polling (Jenkins chạy nội bộ, GitHub không gọi webhook vào được). Mỗi stage có timeout riêng; timeout tổng
// chỉ là chốt chặn. Dọn PostgreSQL/API/thư mục tạm trong post { always } nên cả build bị abort hay timeout cũng sạch.
pipeline {
  agent { label 'ci-linux' }

  options {
    skipDefaultCheckout()
    timeout(time: 5, unit: 'MINUTES')    // chốt chặn cả pipeline; Mốc 1 đo 22 s (cold) và 14,5 s
    timestamps()
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '30', artifactNumToKeepStr: '10'))
  }

  triggers { pollSCM('H/5 * * * *') }

  environment {
    CI = 'true'
    TZ = 'Asia/Ho_Chi_Minh'   
  }

  stages {
    stage('Lấy code') {
      options { timeout(time: 2, unit: 'MINUTES') }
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
      options { timeout(time: 3, unit: 'MINUTES') }   // đủ cho npm ci khi máy ảo mất cache
      steps { sh 'npm ci --no-audit --no-fund' }
    }
    stage('Kho tri thức') {
      // Schemas, content hashes, approvals and publication of the chat knowledge store; any error fails the build.
      options { timeout(time: 1, unit: 'MINUTES') }
      steps { sh 'npm run kb:validate' }
    }
    stage('Kiểm script CI') {
      // ci/pg.sh and ci/cleanup.sh delete directories and kill processes: prove what they will and will not touch.
      options { timeout(time: 2, unit: 'MINUTES') }
      steps { sh 'bash ci/pg.test.sh' }
    }
    stage('Test') {
      options { timeout(time: 3, unit: 'MINUTES') }
      steps {
        sh 'npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml'
      }
      post {
        always { junit testResults: 'reports/junit.xml', allowEmptyResults: false }
      }
    }
    stage('Build web') {
      options { timeout(time: 2, unit: 'MINUTES') }
      steps { sh 'npm run build:web' }
    }
    stage('Migrate và smoke test') {
      options { timeout(time: 3, unit: 'MINUTES') }
      steps { sh 'bash ci/smoke.sh' }
    }
  }

  post {
    always {
      script {
        // Checkout failed: nothing of this build ran; the next build's smoke test still cleans older leftovers.
        if (fileExists('ci/cleanup.sh')) { sh 'bash ci/cleanup.sh' } else { echo 'Không có ci/cleanup.sh (checkout chưa xong): bỏ qua dọn dẹp' }
      }
    }
    success { archiveArtifacts artifacts: 'apps/web/dist/**' }
    cleanup { cleanWs() }   // workspace + node_modules; the next build starts with deleteDir() anyway
  }
}
