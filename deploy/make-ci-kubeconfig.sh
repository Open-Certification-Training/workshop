#!/usr/bin/env bash
# Prints a kubeconfig for the workshop-deployer service account. Run it with an
# admin kubeconfig after applying deploy/k8s/deployer/rbac.yaml, and store the
# output as the KUBE_CONFIG secret of the GitHub "production" environment:
#   KUBECONFIG=/path/to/admin.yaml deploy/make-ci-kubeconfig.sh > /tmp/ci.yaml
set -euo pipefail
ns=certprep
server=$(kubectl config view --minify --raw -o jsonpath='{.clusters[0].cluster.server}')
ca=$(kubectl config view --minify --raw -o jsonpath='{.clusters[0].cluster.certificate-authority-data}')
token=$(kubectl -n "$ns" get secret workshop-deployer-token -o jsonpath='{.data.token}' | base64 --decode)
[ -n "$token" ] || { echo "workshop-deployer-token has no token yet" >&2; exit 1; }
cat <<YAML
apiVersion: v1
kind: Config
clusters:
  - name: vke
    cluster:
      server: $server
      certificate-authority-data: $ca
users:
  - name: workshop-deployer
    user:
      token: $token
contexts:
  - name: workshop
    context:
      cluster: vke
      user: workshop-deployer
      namespace: $ns
current-context: workshop
YAML
