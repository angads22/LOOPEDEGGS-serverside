#!/usr/bin/env bash
# ================================================================
#  LifeLoop Hub — deploy / update
#  Run from /opt/lifeloop:  sudo ./deploy.sh
#
#  Pulls the latest commit on the tracked branch, installs prod
#  dependencies, builds the landing page (web/ -> public/), fixes
#  ownership, and restarts the systemd unit.
#
#  Safety: the pull is a `git reset --hard`, so the script refuses to
#  run while tracked files have uncommitted changes, or while the
#  checkout is on a different branch than $BRANCH (resetting would
#  move that branch). To discard local changes anyway:
#    FORCE=1 sudo ./deploy.sh
# ================================================================
set -euo pipefail

APP_DIR="/opt/lifeloop"
SERVICE="lifeloop"
# The account the systemd unit runs as (its User=); set APP_USER to override
APP_USER="${APP_USER:-$(systemctl show -p User --value "$SERVICE")}"
BRANCH="${BRANCH:-main}"

GRN='\033[0;32m'; YLW='\033[1;33m'; RED='\033[0;31m'; BLU='\033[0;34m'; NC='\033[0m'
log()  { echo -e "${GRN}[deploy]${NC} $*"; }
warn() { echo -e "${YLW}[ warn]${NC} $*"; }
die()  { echo -e "${RED}[error]${NC} $*" >&2; exit 1; }
hdr()  { echo -e "\n${BLU}═══ $* ═══${NC}"; }

[[ "$EUID" -eq 0 ]] || die "Run as root: sudo $0"
[[ -n "$APP_USER" ]] || die "Can't tell which user the $SERVICE unit runs as; set APP_USER"
[[ -d "$APP_DIR/.git" ]] || die "$APP_DIR is not a git checkout — run setup.sh first"

cd "$APP_DIR"

hdr "Safety checks"
CURRENT_BRANCH="$(sudo -u "$APP_USER" git rev-parse --abbrev-ref HEAD)"
DIRTY="$(sudo -u "$APP_USER" git status --porcelain --untracked-files=no)"
if [[ "${FORCE:-0}" != "1" ]]; then
  if [[ -n "$DIRTY" ]]; then
    warn "Uncommitted changes to tracked files:"
    echo "$DIRTY" | sed 's/^/    /'
    die "Refusing to deploy: 'git reset --hard' would discard these. Commit them first, or run with FORCE=1 to discard them."
  fi
  if [[ "$CURRENT_BRANCH" != "$BRANCH" ]]; then
    die "Checkout is on '$CURRENT_BRANCH' but BRANCH=$BRANCH; resetting would move '$CURRENT_BRANCH' to origin/$BRANCH. Run with BRANCH=$CURRENT_BRANCH (after pushing it), or FORCE=1."
  fi
else
  warn "FORCE=1: local changes to tracked files will be discarded"
fi
log "OK to deploy branch $BRANCH"

hdr "Pull"
BEFORE="$(git rev-parse --short HEAD)"
sudo -u "$APP_USER" git fetch origin "$BRANCH"
sudo -u "$APP_USER" git reset --hard "origin/$BRANCH"
AFTER="$(git rev-parse --short HEAD)"

if [[ "$BEFORE" == "$AFTER" ]]; then
  log "Already up to date at $AFTER"
else
  log "Updated $BEFORE → $AFTER"
  echo ""
  git --no-pager log --oneline "$BEFORE..$AFTER" | sed 's/^/  /'
  echo ""
fi

hdr "Dependencies"
sudo -u "$APP_USER" npm ci --omit=dev

hdr "Landing page"
if [[ -f "$APP_DIR/web/package.json" ]]; then
  # Needs devDependencies (Vite, Tailwind) to build; output lands in public/
  sudo -u "$APP_USER" npm --prefix "$APP_DIR/web" ci --no-audit --no-fund
  sudo -u "$APP_USER" npm --prefix "$APP_DIR/web" run build
  log "Built web/ into public/"
else
  warn "No web/ project in this commit; serving public/ as-is"
fi

hdr "Permissions"
chown -R "$APP_USER":"$APP_USER" "$APP_DIR"

hdr "Restart"
systemctl restart "$SERVICE"
sleep 2
if systemctl is-active --quiet "$SERVICE"; then
  log "$SERVICE is running"
else
  warn "$SERVICE failed to start — check: journalctl -u $SERVICE -n 50"
  exit 1
fi

hdr "Done"
echo ""
echo -e "  ${GRN}Deployed $AFTER${NC}"
echo -e "  Logs: ${BLU}journalctl -u $SERVICE -f${NC}"
echo ""
