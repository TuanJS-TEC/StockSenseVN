// CI cho StockSenseVN: chỉ test và build, KHÔNG deploy.
// Không cần .env, database hay mật khẩu (repo đọc được không đăng nhập).
// Dùng Node của hệ thống (/usr/bin/node); user jenkins không đọc được nvm trong /home/administrator.
pipeline {
  agent any

  options {
    timeout(time: 15, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  // Jenkins nằm trong mạng nội bộ nên GitHub không gọi webhook vào được: hỏi thay đổi khoảng 5 phút một lần.
  // Có hiệu lực sau lần Build Now đầu tiên.
  triggers { pollSCM('H/5 * * * *') }

  environment {
    CI = 'true'
    TZ = 'Asia/Ho_Chi_Minh'
  }

  stages {
    stage('Lấy code') {
      steps {
        git branch: 'feature/tuanhm-work', url: 'https://github.com/TuanJS-TEC/StockSenseVN.git'
      }
    }
    stage('Cài thư viện') {
      steps { sh 'node --version && npm ci' }
    }
    stage('Test') {
      steps { sh 'npm test' }
    }
    stage('Build web') {
      steps { sh 'npm run build:web' }
    }
  }

  post {
    success { archiveArtifacts artifacts: 'apps/web/dist/**' }
  }
}
