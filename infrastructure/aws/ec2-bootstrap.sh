#!/usr/bin/env bash
# EC2 bootstrap script for Amazon Linux 2023 (t4g.small / ARM64 or t3.micro / t3.small x86_64)
# Installs Docker Engine, Docker Compose plugin, AWS CLI v2, and bounded log rotation.
set -euo pipefail

echo "==> Installing Docker, Docker Compose plugin, and AWS CLI v2..."
dnf update -y
dnf install -y docker awscli git jq
systemctl enable docker
systemctl start docker
usermod -aG docker ec2-user || true

# Install Docker Compose v2 CLI plugin cleanly for target CPU arch
ARCH="$(uname -m)"
if [ "$ARCH" = "aarch64" ]; then
  COMPOSE_ARCH="aarch64"
else
  COMPOSE_ARCH="x86_64"
fi
mkdir -p /usr/local/lib/docker/cli-plugins
curl -sSL "https://github.com/docker/compose/releases/download/v2.32.4/docker-compose-linux-${COMPOSE_ARCH}" \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

# Enforce log rotation so container logs never fill small EBS Free Tier volumes
mkdir -p /etc/docker
cat <<'EOF' > /etc/docker/daemon.json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF
systemctl restart docker

# Add 1 GB swap guard ONLY on <= 1.8 GB RAM instances (e.g. t3.micro) to prevent Node/Docker OOM
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 1800 ] && [ ! -f /swapfile ]; then
  echo "==> Detected ${MEM_MB} MB RAM (< 1.8 GB); creating 1 GB swapfile..."
  fallocate -l 1G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=1024
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# Verify SSM agent active for SSH-free Session Manager & GitHub OIDC remote deployment
systemctl enable amazon-ssm-agent || true
systemctl start amazon-ssm-agent || true

# Prepare application directory
mkdir -p /opt/busgo/infrastructure/nginx/certs
chown -R ec2-user:ec2-user /opt/busgo

echo "==> EC2 bootstrap complete (arch=${ARCH}, ram=${MEM_MB}MB)."
docker --version
docker compose version
aws --version
