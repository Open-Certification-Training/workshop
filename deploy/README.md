# Deploying workshop.certprep.org

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) deploys every push to `main`, and manual runs work too. It runs the typecheck and unit tests, then builds the image and pushes it to `registry.dev.craftyservers.com/certprep-workshop`. In the `certprep` namespace of the VKE cluster it then:

1. writes the `workshop-env` secret from GitHub secrets
2. applies the `workshop-config` ConfigMap and ensures the `workshop-db` CloudNativePG cluster, which keeps daily volume snapshots
3. runs `npm run migrate` as a one-off Job and stops if it fails
4. rolls out `workshop-web` (2 replicas) and `workshop-worker` (1 replica that owns the `workshop-bank` Git volume) at the pushed image digest

The shared Caddy gateway in `crafty-staging` serves public traffic, the same way it serves `certprep.org` and `app.certprep.org`. DNS for `workshop.certprep.org` already points at the gateway load balancer.

| Path                            | Purpose                                          |
| ------------------------------- | ------------------------------------------------ |
| `Dockerfile`                    | Production image for web, worker and migrations  |
| `deploy/k8s/config`             | Non-secret settings (`APP_URL`, bank repository) |
| `deploy/k8s/database`           | CNPG cluster and daily snapshot schedule         |
| `deploy/k8s/app`                | Web and worker deployments, service, bank volume |
| `deploy/k8s/migrate-job.yaml`   | Migration Job template used by the workflow      |
| `deploy/k8s/deployer/rbac.yaml` | Namespace-scoped CI identity                     |
| `deploy/gateway/workshop.caddy` | Route to merge into the gateway                  |

## One-time setup

### 1. Create the CI identity

CI should not use the cluster-admin kubeconfig. Apply the namespace-scoped deployer with the admin kubeconfig, then generate its kubeconfig:

```sh
KUBECONFIG=/path/to/admin.yaml kubectl apply -f deploy/k8s/deployer/rbac.yaml
KUBECONFIG=/path/to/admin.yaml deploy/make-ci-kubeconfig.sh > ci-kubeconfig.yaml
```

### 2. Add GitHub secrets

Push this repository to GitHub. Create an environment named **production** and add these secrets to it:

| Secret                                                                   | Value                                                                                   |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `KUBE_CONFIG`                                                            | Contents of `ci-kubeconfig.yaml`. Delete the local file afterwards                      |
| `REGISTRY_USERNAME`, `REGISTRY_PASSWORD`                                 | Push credentials for `registry.dev.craftyservers.com`                                   |
| `BETTER_AUTH_SECRET`                                                     | `openssl rand -hex 32`                                                                  |
| `SMTP_URL`, `MAIL_FROM`                                                  | Transactional SMTP                                                                      |
| `MAINTAINER_EMAILS`                                                      | Comma-separated verified maintainer addresses                                           |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                               | Optional. Callback `https://workshop.certprep.org/api/auth/callback/google`             |
| `GH_APP_ID`, `GH_INSTALLATION_ID`, `GH_PRIVATE_KEY`, `GH_WEBHOOK_SECRET` | GitHub App on the bank. Webhook URL `https://workshop.certprep.org/api/github/webhook`  |
| `GH_OAUTH_CLIENT_ID`, `GH_OAUTH_CLIENT_SECRET`                           | Optional co-author credit. Callback `https://workshop.certprep.org/api/github/callback` |

GitHub reserves the `GITHUB_` prefix for secret names, so these use `GH_`. The workflow maps them back to the app's `GITHUB_*` variables. The four required secrets must be set, or the deploy step stops. Until the GitHub App secrets exist, the site serves pages, but the worker logs "Configure the GitHub App installation" and indexes nothing.

### 3. Add the gateway route

Merge [`gateway/workshop.caddy`](gateway/workshop.caddy) into the gateway Caddyfile. That file lives in the `gateway-assistant-*` ConfigMap mounted at `/etc/caddy` by `crafty-staging/gateway`. Follow the gateway's existing process: create a new dated ConfigMap, validate it, then roll the gateway. Caddy obtains the certificate through HTTP ACME, the same way it does for the other certprep.org hosts.

The first deploy can run before this step. Until the route exists, the site is reachable only inside the cluster.

## Operations

```sh
kubectl -n certprep get pods -l app.kubernetes.io/part-of=question-workshop
kubectl -n certprep logs deploy/workshop-worker -f
kubectl -n certprep get backups.postgresql.cnpg.io
```

To change `APP_URL` or the bank repository, edit `deploy/k8s/config/kustomization.yaml`. Changing a secret takes effect on the next workflow run, which restarts pods whenever the config checksum changes. Keep the worker at one replica, because each Git checkout supports one worker.
