// Deploys the Complaint Management System to its server. New commits on main deploy by themselves;
// a release tag (VERSION) can be deployed by hand. Jenkins builds the images and sends them over SSH;
// the server only loads them and restarts. See docs/deployment/README.md, "Jenkins".
pipeline {
    // The Jenkins node that has Docker and internet access
    agent { label 'docker' }

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 45, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '30'))
    }

    parameters {
        string(name: 'VERSION', defaultValue: '', trim: true, description: 'Release tag to deploy, e.g. v1.0.0. Empty: the latest main.')
    }

    // Check GitHub every 5 minutes; new commits on main deploy on their own.
    // Every deploy backs up the database first.
    triggers {
        pollSCM('H/5 * * * *')
    }

    environment {
        DEPLOY_HOST = '10.10.20.152'
        DEPLOY_USER = 'moagym'
        APP_DIR     = '/home/moagym/cms'
        STAGING_DIR = '/home/moagym/cms-staging'
        APP_IMAGES  = 'cms-backend:latest cms-nginx:latest'
        SSH_OPTS    = '-o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30'
        // docker-compose.yml requires these even to build; the real values are in the server's .env
        POSTGRES_PASSWORD = 'build-only'
        JWT_SECRET        = 'build-only-not-used-build-only-not-used'
    }

    stages {
        // A release tag when VERSION is given (e.g. to go back to an earlier release); otherwise the latest main
        stage('Select Version') {
            steps {
                script {
                    def version = (params.VERSION ?: '').trim()
                    if (version && !version.matches(/v\d+\.\d+\.\d+/)) {
                        error("VERSION must look like v1.0.0, not '${version}'.")
                    }
                    if (version) {
                        sh 'git fetch --tags --force origin'
                        if (sh(returnStatus: true, script: "git rev-parse -q --verify 'refs/tags/${version}^{commit}' >/dev/null") != 0) {
                            error("Release ${version} doesn't exist on GitHub: publish it first, or check the spelling.")
                        }
                        sh "git checkout -q --detach 'refs/tags/${version}^{commit}'"
                    }
                    env.RELEASE = version ?: 'main'
                    currentBuild.displayName = "#${env.BUILD_NUMBER} ${env.RELEASE}"
                }
            }
        }

        stage('Build Images') {
            steps {
                sh '''
                    # Version and commit end up in /api/health, so you can see what the server runs
                    export APP_COMMIT=$(git rev-parse --short HEAD)
                    if [ "$RELEASE" != main ]; then export APP_VERSION=${RELEASE#v}; fi
                    echo "Building $RELEASE ($APP_COMMIT)"
                    docker compose -p cms-ci build --pull
                    docker image ls --format '{{.Repository}}:{{.Tag}}  {{.Size}}' | grep '^cms-'
                '''
            }
        }

        // Start-up brings the database tables up to date, so keep a copy from just before every deploy
        stage('Backup Database') {
            steps {
                sshagent(['moa-ams-deploy-ssh']) {
                    sh '''
                        ssh $SSH_OPTS "$DEPLOY_USER@$DEPLOY_HOST" "
                            cd $APP_DIR && mkdir -p backups &&
                            if docker compose ps --services --status running | grep -qx db; then
                                set -a && . ./.env && set +a &&
                                f=backups/pre-deploy-\\$(date +%F_%H%M%S).dump &&
                                docker compose exec -T db pg_dump -U \\${POSTGRES_USER:-cms_user} -Fc \\${POSTGRES_DB:-cms_db} > \\$f &&
                                ls -lh \\$f &&
                                find backups -name 'pre-deploy-*.dump' -mtime +30 -delete;
                            else
                                echo 'Database not running (first deploy): no backup taken';
                            fi
                        "
                    '''
                }
            }
        }

        stage('Send Images') {
            steps {
                sshagent(['moa-ams-deploy-ssh']) {
                    sh '''
                        TARGET_SSH="$DEPLOY_USER@$DEPLOY_HOST"

                        # Keep the running version as :previous, for a quick rollback
                        ssh $SSH_OPTS "$TARGET_SSH" '
                            for i in cms-backend cms-nginx; do
                                docker image inspect $i:latest >/dev/null 2>&1 && docker tag $i:latest $i:previous || true
                            done
                        '

                        docker save $APP_IMAGES | gzip -1 | ssh $SSH_OPTS "$TARGET_SSH" 'gunzip | docker load'

                        # The database and virus-scanner images rarely change: send them only when the server lacks them
                        for img in $(docker compose config --images | grep -E '^(postgres|clamav)'); do
                            if ! ssh $SSH_OPTS "$TARGET_SSH" "docker image inspect $img" >/dev/null 2>&1; then
                                docker pull "$img"
                                docker save "$img" | gzip -1 | ssh $SSH_OPTS "$TARGET_SSH" 'gunzip | docker load'
                            fi
                        done

                        scp $SSH_OPTS docker-compose.yml "$TARGET_SSH:$APP_DIR/docker-compose.yml"
                    '''
                }
            }
        }

        // Replaces only the containers whose image changed; the database keeps running
        stage('Deploy') {
            steps {
                sshagent(['moa-ams-deploy-ssh']) {
                    sh '''
                        ssh $SSH_OPTS "$DEPLOY_USER@$DEPLOY_HOST" "
                            cd $APP_DIR &&
                            docker compose up -d --no-build --remove-orphans &&
                            docker image prune -f
                        "
                    '''
                }
            }
        }

        // The API answers once the database is ready; the first start can take a minute.
        // -k: the certificate is self-signed for now.
        stage('Health Check') {
            steps {
                sshagent(['moa-ams-deploy-ssh']) {
                    sh '''
                        ssh $SSH_OPTS "$DEPLOY_USER@$DEPLOY_HOST" '
                            for i in $(seq 1 24); do
                                if curl -skf https://localhost/api/health; then echo; echo Healthy; exit 0; fi
                                sleep 5
                            done
                            echo "No healthy answer after 2 minutes"
                            exit 1
                        '
                    '''
                }
            }
        }

        // The QA copy (~/cms-staging, port 8443) runs the same images with its own data, so it
        // follows each production deploy. Skipped until it is set up; a problem there never fails
        // the production deploy.
        stage('Update Staging') {
            steps {
                sshagent(['moa-ams-deploy-ssh']) {
                    sh '''
                        TARGET_SSH="$DEPLOY_USER@$DEPLOY_HOST"
                        if ssh $SSH_OPTS "$TARGET_SSH" "test -f $STAGING_DIR/.env"; then
                            scp $SSH_OPTS docker-compose.yml docker-compose.staging.yml "$TARGET_SSH:$STAGING_DIR/" &&
                            ssh $SSH_OPTS "$TARGET_SSH" "
                                cd $STAGING_DIR &&
                                docker compose -f docker-compose.yml -f docker-compose.staging.yml up -d --no-build --remove-orphans
                            " || echo "Staging was not updated; production is not affected."
                        else
                            echo "No staging copy on the server yet: skipped."
                        fi
                    '''
                }
            }
        }
    }

    post {
        success {
            echo "Deployment of ${env.RELEASE} to ${env.DEPLOY_HOST} succeeded."
        }
        failure {
            sshagent(['moa-ams-deploy-ssh']) {
                sh 'ssh $SSH_OPTS "$DEPLOY_USER@$DEPLOY_HOST" "cd $APP_DIR && docker compose logs --tail=100 backend nginx" || true'
            }
            echo "Deployment FAILED. Check the logs above. If it failed at Deploy or Health Check, the previous version is tagged :previous and the database copy from before this deploy is in ${env.APP_DIR}/backups. If it failed before Deploy, the running app was not changed."
        }
        always {
            sshagent(['moa-ams-deploy-ssh']) {
                sh 'ssh $SSH_OPTS "$DEPLOY_USER@$DEPLOY_HOST" "cd $APP_DIR && docker compose ps" || true'
            }
            cleanWs()
        }
    }
}
