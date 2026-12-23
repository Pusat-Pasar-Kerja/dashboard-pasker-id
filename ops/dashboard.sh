#!/usr/bin/env bash
# Dashboard Pasker ID - server operations WITHOUT sudo (docs/deploy/vps-deploy.md).
#
#   bash ops/dashboard.sh check                 read-only report of the server (send it to the developer)
#   bash ops/dashboard.sh setup                 first-time setup: data folder, Node.js, settings, cron
#   bash ops/dashboard.sh deploy [ref]          backup -> update code -> build -> migrate -> restart -> smoke
#   bash ops/dashboard.sh rollback [ref]        back to the previous release (code only)
#   bash ops/dashboard.sh start|stop|restart|status
#   bash ops/dashboard.sh logs [lines]          last lines of the API log (default 100)
#   bash ops/dashboard.sh backup [label]        database + data files, kept BACKUP_KEEP_DAYS days;
#                                               views and the tables in BACKUP_SKIP_TABLES stay out
#   bash ops/dashboard.sh restore <dir> [--production]   default: test restore into a scratch database
#   bash ops/dashboard.sh smoke [url]           checks of the public address
#   bash ops/dashboard.sh create-admin --email a@b --name "Nama" [--reset-password]
#   bash ops/dashboard.sh create-admin --email a@b --reset-two-factor
#   bash ops/dashboard.sh protect-admin --email a@b [--release]   permanent Super Admin (server only)
#   bash ops/dashboard.sh maintenance [--dry-run]   clean-up now (the API also runs it daily)
#   bash ops/dashboard.sh cron                  (re)install the cron jobs: watchdog, nightly backup, start at boot
#   bash ops/dashboard.sh watchdog              used by cron: restart the API if it stopped
#
# Run it as root or as the dashboard user: as root it switches to the user "dashboard" itself.
# Data lives in $DASHBOARD_HOME (default ~/dashboard-data of that user, e.g.
# /home/dashboard/dashboard-data), OUTSIDE the public web folder:
#   config/api.env (secrets, 600)  storage/ (data copies, pictures, uploads)  backups/  logs/
#   run/  node/  deploy.conf
# Testboard on the same server has its own user, folder, port, database and cron jobs.
# Secrets are never printed, never passed on a command line, never written into this folder.

set -Eeuo pipefail
umask 022

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SELF="$APP_DIR/ops/dashboard.sh"
SERVICE_USER="${DASHBOARD_USER:-dashboard}"

# Root logins: the administrator may keep working as root, but the dashboard itself never runs
# as root. The script creates a locked Linux account (no password, no outside login) on
# `setup`, hands the application folder to it, and re-runs itself as that account.
# (DASHBOARD_ALLOW_ROOT=1 skips this; not recommended.)
if [ "$(id -u)" = "0" ] && [ "${DASHBOARD_ALLOW_ROOT:-0}" != "1" ]; then
  case "${1:-help}" in
    help | -h | --help) ;;
    *)
      if ! id "$SERVICE_USER" >/dev/null 2>&1; then
        case "${1:-}" in
          setup)
            printf '[dashboard] Membuat user Linux "%s" untuk menjalankan Dashboard (tanpa password, tidak bisa login dari luar)\n' "$SERVICE_USER"
            useradd --create-home --shell /bin/bash "$SERVICE_USER"
            ;;
          check) ;; # read-only; runs as root until setup has created the account
          *)
            printf '[dashboard] User "%s" belum ada. Jalankan dulu: bash ops/dashboard.sh setup\n' "$SERVICE_USER" >&2
            exit 1
            ;;
        esac
      fi
      if id "$SERVICE_USER" >/dev/null 2>&1; then
        # Files pulled or created as root would block updates and builds.
        if [ -n "$(find "$APP_DIR" ! -user "$SERVICE_USER" -print -quit 2>/dev/null)" ]; then
          chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"
        fi
        SERVICE_HOME="$(getent passwd "$SERVICE_USER" | cut -d: -f6)"
        if command -v runuser >/dev/null 2>&1; then
          exec runuser -u "$SERVICE_USER" -- env HOME="$SERVICE_HOME" USER="$SERVICE_USER" bash "$SELF" "$@"
        fi
        exec su -s /bin/bash "$SERVICE_USER" -c "$(printf '%q ' env HOME="$SERVICE_HOME" bash "$SELF" "$@")"
      fi
      ;;
  esac
fi

DASHBOARD_HOME="${DASHBOARD_HOME:-$HOME/dashboard-data}"
DEPLOY_CONF="$DASHBOARD_HOME/deploy.conf"
ENV_FILE="$DASHBOARD_HOME/config/api.env"
NODE_HOME="$DASHBOARD_HOME/node"
LOG_DIR="$DASHBOARD_HOME/logs"
RUN_DIR="$DASHBOARD_HOME/run"
BACKUP_DIR="$DASHBOARD_HOME/backups"
PID_FILE="$RUN_DIR/api.pid"
LOCK_DIR="$RUN_DIR/deploy.lock"
NODE_MAJOR=24
# The port written in .htaccess. Testboard uses another one.
APACHE_PORT=8790
# Always left free on the disk: a full disk would also stop the database and other sites.
DISK_RESERVE_MB=1024
LOCKED=0
PART_DIR=""

# Temporary MySQL client files of this process, an unfinished backup and the deploy lock are
# always removed.
cleanup() {
  rm -f "$RUN_DIR"/*."$$".cnf 2>/dev/null || true
  if [ -n "$PART_DIR" ]; then rm -rf "$PART_DIR"; fi
  if [ "$LOCKED" = "1" ]; then rm -rf "$LOCK_DIR"; fi
}
trap cleanup EXIT

[ -x "$NODE_HOME/bin/node" ] && PATH="$NODE_HOME/bin:$PATH"
export PATH

# ------------------------------------------------------------------------------ output

if [ -t 1 ]; then C_B=$'\033[1;34m' C_G=$'\033[32m' C_Y=$'\033[33m' C_R=$'\033[31m' C_0=$'\033[0m'; else C_B='' C_G='' C_Y='' C_R='' C_0=''; fi
say() { printf '\n%s[dashboard]%s %s\n' "$C_B" "$C_0" "$*"; }
ok() { printf '  %sOK%s     %s\n' "$C_G" "$C_0" "$*"; }
warn() { printf '  %sPERLU%s  %s\n' "$C_Y" "$C_0" "$*"; }
bad() { printf '  %sGAGAL%s  %s\n' "$C_R" "$C_0" "$*"; }
info() { printf '         %s\n' "$*"; }
die() {
  printf '\n%s[dashboard] %s%s\n' "$C_R" "$*" "$C_0" >&2
  exit 1
}

# Folder names and logs carry the time people see on their clock (WIB), whatever the server uses.
now() { TZ=WIB-7 date "$@"; }

# ------------------------------------------------------------------------------ settings

# KEY=VALUE reader (never `source`: the files may contain characters bash would execute).
kv_get() { # kv_get FILE KEY
  local file="$1" key="$2" line=""
  [ -f "$file" ] || return 0
  line="$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 || true)"
  line="${line#*=}"
  line="${line%$'\r'}"
  if [[ "$line" =~ ^\"(.*)\"$ ]] || [[ "$line" =~ ^\'(.*)\'$ ]]; then line="${BASH_REMATCH[1]}"; fi
  printf '%s' "$line"
}
env_get() { kv_get "$ENV_FILE" "$1"; }
conf() { # conf KEY DEFAULT
  local value
  value="$(kv_get "$DEPLOY_CONF" "$1")"
  printf '%s' "${value:-$2}"
}

PUBLIC_URL="${PUBLIC_URL:-$(conf PUBLIC_URL '')}"
GIT_REMOTE="${GIT_REMOTE:-$(conf GIT_REMOTE origin)}"
GIT_BRANCH="${GIT_BRANCH:-$(conf GIT_BRANCH main)}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-$(conf BACKUP_KEEP_DAYS 30)}"
# Tables left out of every backup, separated by spaces: the job vacancies and job seekers from
# the data team. They are large, hold ID numbers and names, and are reloaded from the team's files.
BACKUP_SKIP_TABLES="${BACKUP_SKIP_TABLES:-$(conf BACKUP_SKIP_TABLES 'sumber_kebutuhan_tenaga_kerja sumber_persediaan_tenaga_kerja')}"
MYSQL_BIN_DIR="${MYSQL_BIN_DIR:-$(conf MYSQL_BIN_DIR '')}"
API_PORT="$(env_get API_PORT)"
API_PORT="${API_PORT:-$APACHE_PORT}"
HEALTH_URL="http://127.0.0.1:${API_PORT}/api/v1/health"

base_path() { # https://domain/dashboard/ -> /dashboard/
  local rest="${PUBLIC_URL#*://}"
  case "$rest" in */*) rest="/${rest#*/}" ;; *) rest="/dashboard/" ;; esac
  printf '%s/' "${rest%/}"
}

need_env() { [ -f "$ENV_FILE" ] || die "Belum ada $ENV_FILE. Jalankan dulu: bash ops/dashboard.sh setup"; }

ensure_dirs() {
  mkdir -p "$DASHBOARD_HOME" "$DASHBOARD_HOME/config" "$LOG_DIR" "$RUN_DIR" "$BACKUP_DIR"
  chmod 700 "$DASHBOARD_HOME" "$DASHBOARD_HOME/config" "$BACKUP_DIR" 2>/dev/null || true
}

# The key that locks the passwords typed for data connections: made once and never changed, or
# every stored password has to be typed again. Its value is never printed or put on a command
# line (other users on the server could read it there), and backups leave api.env out.
connection_key_state() { # -> ok | missing | broken
  local key
  key="$(env_get CONNECTION_PASSWORD_KEY)"
  if [ -z "$key" ]; then printf 'missing'; elif [[ "$key" =~ ^[A-Za-z0-9+/_-]{43}=?$ ]]; then printf 'ok'; else printf 'broken'; fi
}

ensure_connection_key() {
  case "$(connection_key_state)" in
    ok) ok "Kunci kata sandi koneksi ada (isinya tidak ditampilkan)" && return 0 ;;
    broken) die "CONNECTION_PASSWORD_KEY di $ENV_FILE rusak. Jangan dibuat baru: salin lagi dari pengelola kata sandi tim." ;;
  esac
  local key line tmp
  key="$(head -c 32 /dev/urandom | base64 | tr -d '\n')"
  [[ "$key" =~ ^[A-Za-z0-9+/]{43}=$ ]] || die "Kunci kata sandi koneksi tidak bisa dibuat"
  tmp="$(mktemp "$ENV_FILE.XXXXXX")"
  {
    local placed=0
    while IFS= read -r line || [ -n "$line" ]; do
      if [[ "$line" =~ ^[[:space:]]*CONNECTION_PASSWORD_KEY= ]] && [ "$placed" = 0 ]; then
        printf "CONNECTION_PASSWORD_KEY='%s'\n" "$key"
        placed=1
      else printf '%s\n' "$line"; fi
    done <"$ENV_FILE"
    if [ "$placed" = 0 ]; then
      printf '\n# Key that locks the passwords of data connections, made by ops/dashboard.sh. Never change\n'
      printf "# or delete it; keep a copy in the team's password manager.\nCONNECTION_PASSWORD_KEY='%s'\n" "$key"
    fi
  } >"$tmp"
  chmod 600 "$tmp"
  mv -f "$tmp" "$ENV_FILE"
  [ "$(connection_key_state)" = ok ] || die "Kunci kata sandi koneksi tidak tersimpan di $ENV_FILE"
  ok "Kunci kata sandi koneksi dibuat; simpan salinannya di pengelola kata sandi tim"
}

in_app_dir() { case "$1" in "$APP_DIR" | "$APP_DIR"/*) return 0 ;; *) return 1 ;; esac; }

free_mb() { df -Pm "$1" 2>/dev/null | awk 'NR == 2 {print $4}'; }

# Builds and backups give way to everything else on the server.
gently() {
  if command -v ionice >/dev/null 2>&1; then nice -n 10 ionice -c 2 -n 7 "$@"; else nice -n 10 "$@"; fi
}

quiet() { # runs a command and shows what it said only when it fails
  local said
  said="$("$@" 2>&1)" || {
    printf '%s\n' "$said" | tail -n 40
    return 1
  }
}

mysql_tool() { # mysql_tool mysqldump -> path
  local name="$1" dir
  for dir in "$MYSQL_BIN_DIR" /opt/lampp/bin /usr/bin /usr/local/bin /usr/local/mysql/bin; do
    [ -n "$dir" ] || continue
    if [ -x "$dir/$name" ]; then
      printf '%s' "$dir/$name"
      return 0
    fi
  done
  command -v "$name" 2>/dev/null || return 1
}

cnf_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  printf '%s' "$s"
}

# Client option file (600) so passwords never appear in `ps` or shell history.
write_cnf() { # write_cnf FILE USER PASSWORD HOST PORT
  (umask 077 && : >"$1")
  {
    printf '[client]\n'
    printf 'user="%s"\n' "$(cnf_escape "$2")"
    printf 'password="%s"\n' "$(cnf_escape "$3")"
    printf 'host=%s\nport=%s\n' "${4:-127.0.0.1}" "${5:-3306}"
    printf 'default-character-set=utf8mb4\n'
  } >>"$1"
}

app_cnf() { # app_cnf FILE -> client file for the API's own database account
  need_env
  write_cnf "$1" "$(env_get DB_USER)" "$(env_get DB_PASSWORD)" "$(env_get DB_HOST)" "$(env_get DB_PORT)"
}

admin_cnf() { # admin_cnf FILE -> client file for a MySQL admin account (asked, never stored)
  if [ -n "${DASHBOARD_ADMIN_CNF:-}" ]; then
    (umask 077 && cat "$DASHBOARD_ADMIN_CNF" >"$1")
    return
  fi
  [ -t 0 ] || die "Butuh akun admin MySQL; jalankan perintah ini langsung di terminal."
  local user pass
  read -r -p "  User admin MySQL (mis. root): " user
  read -r -s -p "  Password admin MySQL (tidak ditampilkan): " pass
  printf '\n'
  write_cnf "$1" "$user" "$pass" "$(env_get DB_HOST)" "$(env_get DB_PORT)"
}

sql() { # sql CNF [mysql arguments...] -> rows, tab separated
  local cnf="$1"
  shift
  "$(mysql_tool mysql)" --defaults-extra-file="$cnf" -N -B "$@" | tr -d '\r'
}

row_counts() { # row_counts CNF DATABASE [SKIPPED] -> "table<TAB>rows" for every table not in SKIPPED
  local skip="''" table
  # SKIPPED comes from table_names: plain names only.
  # shellcheck disable=SC2086
  for table in ${3:-}; do skip="$skip, '$table'"; done
  sql "$1" "$2" -e "SELECT CONCAT('SELECT \"', table_name, '\", COUNT(*) FROM \`', table_name, '\`;')
    FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND table_name NOT IN ($skip)
    ORDER BY table_name" |
    sql "$1" "$2"
}

# Names from BACKUP_SKIP_TABLES or from a backup's manifest go into SQL and into mysqldump
# options, so only letters, digits and _ pass, separated by spaces or commas.
table_names() { # table_names "NAMES" -> each name once, one space apart; fails on anything else
  local name list="" plain='^[A-Za-z0-9_,[:space:]]*$'
  [[ "$1" =~ $plain ]] || return 1
  # Nothing but names is left, so none of them can be read as a file pattern.
  # shellcheck disable=SC2086
  for name in ${1//,/ }; do
    case " $list " in *" $name "*) ;; *) list="${list:+$list }$name" ;; esac
  done
  printf '%s' "$list"
}

node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)' 2>/dev/null
}

app_version() { grep -m 1 -o '"version": *"[^"]*"' "$APP_DIR/package.json" | cut -d '"' -f 4; }

last_backup() { # newest complete backup folder, empty when there is none
  { ls -1d "$BACKUP_DIR"/20*/ 2>/dev/null || true; } | { grep -v '\.part/$' || true; } | sort | tail -n 1
}

report_backup() {
  local last
  last="$(last_backup)"
  if [ -z "$last" ]; then
    warn "Belum ada backup"
  elif [ -n "$(find "$last" -maxdepth 0 -mtime +1 2>/dev/null)" ]; then
    warn "Backup terakhir sudah lebih dari 2 hari: $(basename "$last"). Lihat $LOG_DIR/backup.log"
  else ok "Backup terakhir: $(basename "$last") ($(du -sh "$last" | cut -f1))"; fi
}

# ------------------------------------------------------------------------------ check

cmd_check() {
  say "Pemeriksaan server (hanya membaca, tidak mengubah apa pun)"
  local user
  user="$(id -un)"
  if [ "$(id -u)" = "0" ]; then
    ok "Login sebagai root. 'setup' akan membuat user Linux '$SERVICE_USER', dan skrip ini menjalankan Dashboard sebagai user itu; Anda tetap login sebagai root."
  else ok "User: $user"; fi
  [ -r /etc/os-release ] && info "OS: $(. /etc/os-release && echo "${PRETTY_NAME:-?}") $(uname -m)"
  info "glibc: $(ldd --version 2>/dev/null | head -n 1 || echo '?')"
  local memory
  memory="$(free -m 2>/dev/null | awk '/^Mem:/ {print $7}' || true)"
  if [ -z "$memory" ]; then
    info "Memori: tidak terbaca"
  elif [ "$memory" -lt 1500 ]; then
    warn "Memori tersedia hanya $memory MB; build butuh sekitar 1500 MB"
  else ok "Memori tersedia: $memory MB"; fi
  local place
  for place in "$HOME" "$APP_DIR"; do info "Disk $place: $(free_mb "$place") MB kosong"; done

  say "Repo"
  ok "Folder: $APP_DIR"
  if [ -w "$APP_DIR" ]; then ok "Bisa ditulis oleh $user"; else bad "Folder repo tidak bisa ditulis oleh $user"; fi
  if git -C "$APP_DIR" rev-parse --git-dir >/dev/null 2>&1; then
    ok "Git: $(git -C "$APP_DIR" rev-parse --abbrev-ref HEAD) @ $(git -C "$APP_DIR" rev-parse --short HEAD) (versi $(app_version))"
    local changed
    changed="$(git -C "$APP_DIR" status --porcelain --untracked-files=no | wc -l | tr -d ' ')"
    if [ "$changed" = "0" ]; then ok "Tidak ada perubahan lokal pada file Git"; else warn "$changed file Git diubah langsung di server"; fi
  else bad "Bukan checkout Git"; fi

  say "Program"
  local tool
  for tool in git curl tar gzip sha256sum crontab; do
    if command -v "$tool" >/dev/null 2>&1; then ok "$tool"; else bad "$tool tidak ada"; fi
  done
  if node_ok; then ok "Node.js $(node -v) ($(command -v node))"; else warn "Node.js >= 22.12 belum ada (setup akan memasang Node $NODE_MAJOR di $NODE_HOME tanpa sudo)"; fi
  for tool in mysql mysqldump; do
    if mysql_tool "$tool" >/dev/null; then ok "$tool: $(mysql_tool "$tool")"; else warn "$tool tidak ditemukan (isi MYSQL_BIN_DIR di $DEPLOY_CONF)"; fi
  done

  say "Apache"
  local httpd conf module
  httpd="$(ls /opt/lampp/bin/httpd 2>/dev/null || command -v httpd || command -v apache2 || true)"
  conf="$(ls /opt/lampp/etc/httpd.conf 2>/dev/null || true)"
  [ -n "$httpd" ] && info "Program: $httpd ($("$httpd" -v 2>/dev/null | head -n 1 | sed 's/^Server version: //'))"
  if [ -n "$conf" ] && [ -r "$conf" ]; then
    for module in rewrite proxy proxy_http headers; do
      if grep -Eq "^[[:space:]]*LoadModule[[:space:]]+${module}_module" "$conf"; then ok "mod_$module aktif"; else bad "mod_$module tidak aktif di $conf"; fi
    done
    for module in deflate filter; do
      grep -Eq "^[[:space:]]*LoadModule[[:space:]]+${module}_module" "$conf" || warn "mod_$module tidak aktif: halaman tetap jalan, tetapi tidak dimampatkan"
    done
    info "AllowOverride: yang menentukan adalah uji 'smoke' (.htaccess harus terbaca di folder ini)"
  else
    warn "Konfigurasi Apache tidak terbaca (bukan masalah; uji lewat 'smoke' setelah deploy)"
  fi

  say "Port dan data Dashboard"
  [ "$API_PORT" = "$APACHE_PORT" ] || bad "API_PORT di $ENV_FILE adalah $API_PORT, padahal .htaccess memakai $APACHE_PORT"
  if healthy; then
    ok "API sudah berjalan di 127.0.0.1:$API_PORT"
  elif (exec 3<>"/dev/tcp/127.0.0.1/$API_PORT") 2>/dev/null; then
    bad "Port $API_PORT dipakai program lain, atau API sedang bermasalah"
  else info "API belum berjalan; port $API_PORT masih bebas"; fi
  if [ -d "$DASHBOARD_HOME" ]; then
    ok "Folder data: $DASHBOARD_HOME"
    report_backup
  else info "Folder data belum dibuat: $DASHBOARD_HOME (dibuat oleh setup)"; fi
  if in_app_dir "$DASHBOARD_HOME"; then bad "Folder data ada di dalam folder publik! Pindahkan."; fi
  if [ -f "$ENV_FILE" ]; then
    local mode
    mode="$(stat -c %a "$ENV_FILE" 2>/dev/null || echo '?')"
    if [ "$mode" = "600" ]; then ok "Pengaturan rahasia ada, izin 600"; else warn "Izin $ENV_FILE adalah $mode (harus 600)"; fi
    if grep -q '__DB_' "$ENV_FILE"; then warn "Akun database di api.env belum diisi"; else ok "Akun database sudah diisi (isinya tidak ditampilkan)"; fi
    case "$(connection_key_state)" in
      ok) ok "Kunci kata sandi koneksi ada (isinya tidak ditampilkan)" ;;
      missing) info "Kunci kata sandi koneksi belum ada; dibuat otomatis saat deploy" ;;
      *) bad "Kunci kata sandi koneksi di api.env rusak; salin lagi dari pengelola kata sandi tim" ;;
    esac
  fi
  if crontab -l 2>/dev/null | grep -q 'ops/dashboard.sh'; then ok "Cron Dashboard terpasang"; else info "Cron Dashboard belum terpasang"; fi

  if [ -n "$PUBLIC_URL" ]; then cmd_smoke "$PUBLIC_URL" || true; else info "PUBLIC_URL belum diatur; lewati uji alamat publik."; fi
  say "Selesai. Kirimkan seluruh teks di atas ke pengembang (tidak berisi password)."
}

# ------------------------------------------------------------------------------ setup

install_node() {
  local arch tmp base file
  case "$(uname -m)" in x86_64) arch=x64 ;; aarch64 | arm64) arch=arm64 ;; *) die "Arsitektur $(uname -m) tidak didukung" ;; esac
  base="https://nodejs.org/dist/latest-v${NODE_MAJOR}.x"
  tmp="$(mktemp -d "$RUN_DIR/node.XXXXXX")"
  say "Memasang Node.js $NODE_MAJOR (resmi dari nodejs.org) ke $NODE_HOME"
  curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  file="$(grep -oE "node-v${NODE_MAJOR}\.[0-9]+\.[0-9]+-linux-${arch}\.tar\.gz" "$tmp/SHASUMS256.txt" | head -n 1)"
  [ -n "$file" ] || die "Tidak menemukan paket Node untuk linux-$arch"
  curl -fSL --progress-bar "$base/$file" -o "$tmp/$file"
  (cd "$tmp" && grep " ${file}\$" SHASUMS256.txt | sha256sum -c - >/dev/null) || die "Checksum Node.js tidak cocok; unduhan dibatalkan"
  rm -rf "$NODE_HOME.new" && mkdir -p "$NODE_HOME.new"
  tar -xzf "$tmp/$file" -C "$NODE_HOME.new" --strip-components=1
  rm -rf "$NODE_HOME" && mv "$NODE_HOME.new" "$NODE_HOME" && rm -rf "$tmp"
  PATH="$NODE_HOME/bin:$PATH"
  ok "Node.js $(node -v) terpasang"
}

cmd_setup() {
  if in_app_dir "$DASHBOARD_HOME"; then die "DASHBOARD_HOME tidak boleh di dalam folder aplikasi"; fi
  ensure_dirs
  say "Folder data: $DASHBOARD_HOME (di luar folder publik)"
  mkdir -p "$DASHBOARD_HOME/storage" && chmod 700 "$DASHBOARD_HOME/storage"

  if [ -f "$DEPLOY_CONF" ]; then ok "Sudah ada: $DEPLOY_CONF"; else
    if [ -z "$PUBLIC_URL" ] && [ -t 0 ]; then
      read -r -p "  Alamat publik Dashboard (mis. https://domain-anda/dashboard/): " PUBLIC_URL
    fi
    [[ "$PUBLIC_URL" =~ ^https?://[A-Za-z0-9.-]+(:[0-9]+)?/[A-Za-z0-9/_-]+$ ]] ||
      die "Alamat publik harus lengkap, misalnya https://domain-anda/dashboard/"
    PUBLIC_URL="${PUBLIC_URL%/}/"
    {
      printf '# Dashboard deploy settings (no secrets). Edit with: nano %s\n' "$DEPLOY_CONF"
      printf 'PUBLIC_URL=%s\n' "$PUBLIC_URL"
      printf 'GIT_REMOTE=origin\nGIT_BRANCH=main\nBACKUP_KEEP_DAYS=30\nMYSQL_BIN_DIR=\n'
    } >"$DEPLOY_CONF"
    ok "Dibuat: $DEPLOY_CONF"
  fi

  if node_ok; then ok "Node.js $(node -v)"; else install_node; fi

  if [ -f "$ENV_FILE" ]; then ok "Sudah ada: $ENV_FILE"; else
    local origin
    origin="${PUBLIC_URL%%://*}://$(printf '%s' "${PUBLIC_URL#*://}" | cut -d/ -f1)"
    (umask 077 && sed -e "s#__PUBLIC_ORIGIN__#${origin}#" -e "s#__PUBLIC_URL__#${PUBLIC_URL}#" \
      -e "s#__STORAGE_DIR__#${DASHBOARD_HOME}/storage#" "$APP_DIR/ops/env/api.env.example" >"$ENV_FILE")
    chmod 600 "$ENV_FILE"
    ok "Dibuat: $ENV_FILE (izin 600)"
  fi
  ensure_connection_key

  cmd_cron
  say "Setup selesai. Langkah berikutnya:"
  info "1. nano $ENV_FILE   -> isi DB_USER dan DB_PASSWORD (akun aplikasi, bukan root)"
  info "2. bash ops/dashboard.sh deploy"
}

# ------------------------------------------------------------------------------ process

api_pid() {
  local pid
  [ -f "$PID_FILE" ] || return 1
  pid="$(cat "$PID_FILE")"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null || return 1
  # After a reboot the same number may belong to another program.
  if [ -r "/proc/$pid/cmdline" ] && ! tr '\0' ' ' <"/proc/$pid/cmdline" | grep -q 'dist/index.js'; then return 1; fi
  printf '%s' "$pid"
}

healthy() { curl -fsS --max-time 5 "$HEALTH_URL" 2>/dev/null | grep -q '"service":"dashboard-api"'; }

wait_healthy() {
  local i
  for i in $(seq 1 30); do
    healthy && return 0
    sleep 1
  done
  return 1
}

cmd_start() {
  ensure_dirs
  need_env
  if api_pid >/dev/null; then
    ok "API sudah berjalan (pid $(api_pid))"
    return 0
  fi
  node_ok || die "Node.js belum terpasang. Jalankan: bash ops/dashboard.sh setup"
  [ -f "$APP_DIR/apps/api/dist/index.js" ] || die "API belum di-build. Jalankan: bash ops/dashboard.sh deploy"
  # In a session of its own: Node.js forgets what nohup asked for, so without it the API could
  # stop together with the terminal window it was started from.
  local apart=(nohup)
  if command -v setsid >/dev/null 2>&1; then apart=(setsid nohup); fi
  # BACKUP_DIR: the System Health page reads the newest backup there; it never writes to it.
  (
    cd "$APP_DIR/apps/api"
    DASHBOARD_ENV_FILE="$ENV_FILE" BACKUP_DIR="$BACKUP_DIR" "${apart[@]}" node dist/index.js </dev/null >>"$LOG_DIR/api.log" 2>&1 &
    echo $! >"$PID_FILE"
  )
  if wait_healthy; then ok "API berjalan (pid $(cat "$PID_FILE")), sehat"; else
    bad "API tidak sehat dalam 30 detik. 20 baris log terakhir:"
    tail -n 20 "$LOG_DIR/api.log" | sed 's/^/         /'
    return 1
  fi
}

cmd_stop() {
  local pid i
  if ! pid="$(api_pid)"; then
    info "API tidak berjalan"
    rm -f "$PID_FILE"
    return 0
  fi
  kill -TERM "$pid" 2>/dev/null || true
  for i in $(seq 1 20); do
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
  done
  if kill -0 "$pid" 2>/dev/null; then kill -KILL "$pid" 2>/dev/null || true; fi
  rm -f "$PID_FILE"
  ok "API dihentikan"
}

cmd_restart() { cmd_stop && cmd_start; }

cmd_status() {
  local pid
  if pid="$(api_pid)"; then ok "API berjalan (pid $pid)"; else warn "API tidak berjalan"; fi
  if healthy; then ok "Health check: $(curl -fsS --max-time 5 "$HEALTH_URL")"; else warn "Health check tidak menjawab"; fi
  [ -f "$LOG_DIR/releases.log" ] && info "Rilis terakhir: $(tail -n 1 "$LOG_DIR/releases.log")"
  report_backup
  info "Disk: $(free_mb "$DASHBOARD_HOME") MB kosong"
}

cmd_logs() {
  local lines="${1:-100}"
  [[ "$lines" =~ ^[0-9]+$ ]] || die "Pakai: bash ops/dashboard.sh logs [jumlah-baris]"
  [ -f "$LOG_DIR/api.log" ] || die "Belum ada log: API belum pernah dijalankan"
  tail -n "$lines" "$LOG_DIR/api.log"
  info "Log lain ada di $LOG_DIR: deploy-*.log, backup.log, watchdog.log, releases.log"
}

lock_held() { # a lock left behind by a reboot does not count
  local pid
  [ -d "$LOCK_DIR" ] || return 1
  pid="$(cat "$LOCK_DIR/pid" 2>/dev/null || true)"
  [ -n "$pid" ] || return 0
  kill -0 "$pid" 2>/dev/null || return 1
  [ ! -r "/proc/$pid/cmdline" ] || tr '\0' ' ' <"/proc/$pid/cmdline" | grep -q 'dashboard.sh'
}

cmd_watchdog() {
  lock_held && exit 0 # a deploy is running
  [ -f "$ENV_FILE" ] && [ -f "$APP_DIR/apps/api/dist/index.js" ] || exit 0
  local log="$LOG_DIR/api.log" n
  # Log rotation without signals: copy, then truncate (the API appends).
  if [ -f "$log" ] && [ "$(wc -c <"$log")" -gt 20000000 ]; then
    for n in 4 3 2 1; do if [ -f "$log.$n" ]; then mv -f "$log.$n" "$log.$((n + 1))"; fi; done
    cp "$log" "$log.1" && : >"$log"
  fi
  healthy && exit 0
  sleep 5
  healthy && exit 0
  printf '%s watchdog: API tidak sehat, restart\n' "$(now '+%F %T WIB')" >>"$LOG_DIR/watchdog.log"
  cmd_restart >>"$LOG_DIR/watchdog.log" 2>&1 || true
}

# ------------------------------------------------------------------------------ backup / restore

# Retention: older than BACKUP_KEEP_DAYS, but always keep the 3 newest. Runs before a new
# backup, so old ones make room first.
tidy_backups() {
  local old
  find "$BACKUP_DIR" -maxdepth 1 -name '*.part' -mtime +0 -exec rm -rf {} + 2>/dev/null || true
  { ls -1d "$BACKUP_DIR"/20*/ 2>/dev/null || true; } | sort | head -n -3 | while read -r old; do
    if [ -n "$(find "$old" -maxdepth 0 -mtime +"$BACKUP_KEEP_DAYS" 2>/dev/null)" ]; then
      rm -rf "$old" && info "Backup lama dihapus: $(basename "$old")"
    fi
  done
}

cmd_backup() {
  ensure_dirs
  need_env
  local label="${1:-manual}" dir cnf db storage dump needed skipped table view listed views=()
  label="${label//[^A-Za-z0-9_-]/}"
  dir="$BACKUP_DIR/$(now +%Y%m%d-%H%M%S)-${label:-manual}"
  dump="$(mysql_tool mysqldump)" || die "mysqldump tidak ditemukan (isi MYSQL_BIN_DIR di $DEPLOY_CONF)"
  mysql_tool mysql >/dev/null || die "mysql tidak ditemukan (isi MYSQL_BIN_DIR di $DEPLOY_CONF)"
  db="$(env_get DB_NAME)"
  storage="$(env_get STORAGE_DIR)"
  [ -n "$db" ] || die "DB_NAME kosong di $ENV_FILE"
  [ -d "$storage" ] || die "STORAGE_DIR di $ENV_FILE tidak ditemukan"
  skipped="$(table_names "$BACKUP_SKIP_TABLES")" ||
    die "BACKUP_SKIP_TABLES di $DEPLOY_CONF hanya boleh berisi nama tabel, dipisah spasi"
  say "Backup ke $dir"
  tidy_backups
  needed=$(($(du -sm "$storage" | cut -f1) + DISK_RESERVE_MB))
  [ "$(free_mb "$BACKUP_DIR")" -gt "$needed" ] || die "Disk tidak cukup: butuh $needed MB kosong. Backup dibatalkan supaya server tidak penuh."

  PART_DIR="$dir.part" # gets its real name only when everything is in it
  mkdir -p "$PART_DIR" && chmod 700 "$PART_DIR"
  cnf="$RUN_DIR/backup.$$.cnf"
  app_cnf "$cnf"

  # Counted before and after: visitors keep adding rows while the copy is made.
  row_counts "$cnf" "$db" "$skipped" >"$PART_DIR/rows.before" || die "Tidak bisa membaca database (cek akun database di api.env)"
  # Views stay out as well: the data team's scripts make them and can make them again. Copying
  # one needs SHOW VIEW, and a single broken view would stop every backup and every update.
  listed="$(sql "$cnf" "$db" -e "SELECT table_name FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_type = 'VIEW' ORDER BY table_name")" ||
    die "Tidak bisa membaca database (cek akun database di api.env)"
  [ -z "$listed" ] || mapfile -t views <<<"$listed"
  # The skipped tables stay out of the copy; a name the database does not have is no error.
  local options=(--single-transaction --quick --skip-lock-tables --no-tablespaces --skip-triggers --hex-blob
    --default-character-set=utf8mb4)
  # shellcheck disable=SC2086
  for table in $skipped; do options+=("--ignore-table=$db.$table"); done
  for view in "${views[@]}"; do options+=("--ignore-table=$db.$view"); done
  # shellcheck disable=SC2024
  gently "$dump" --defaults-extra-file="$cnf" "${options[@]}" "$db" |
    gzip -6 >"$PART_DIR/db.sql.gz" || die "mysqldump gagal (cek akun database di api.env)"
  row_counts "$cnf" "$db" "$skipped" >"$PART_DIR/rows.after"
  # Both counts must name the same tables, or the numbers below would be paired wrongly; an
  # empty list would make a restore remove every table.
  [ -s "$PART_DIR/rows.before" ] && [ "$(cut -f 1 "$PART_DIR/rows.before")" = "$(cut -f 1 "$PART_DIR/rows.after")" ] ||
    die "Daftar tabel tidak terbaca atau berubah selama backup, jadi backup dibatalkan. Ulangi backup."
  ok "Database: $(du -h "$PART_DIR/db.sql.gz" | cut -f1)"
  [ -z "$skipped" ] || info "Tidak disalin karena bisa dimuat ulang dari berkas tim data: ${skipped// /, }"
  [ "${#views[@]}" = 0 ] || info "Tidak disalin karena bisa dibuat lagi dengan skrip pembuatnya: ${#views[@]} view"

  # After the database: a file it names is still there, newer ones do no harm. Exit code 1
  # means that a file came or went while tar was reading, which is normal on a live system.
  gently tar --force-local -czf "$PART_DIR/storage.tar.gz" -C "$storage" --exclude=./tmp --exclude='*.tmp' . ||
    [ $? -eq 1 ] || die "Menyalin berkas data gagal"
  ok "Berkas data: $(du -h "$PART_DIR/storage.tar.gz" | cut -f1)"

  {
    printf 'created=%s\nlabel=%s\napp_version=%s\ngit_commit=%s\ndatabase=%s\n' \
      "$(now '+%F %T WIB')" "$label" "$(app_version)" "$(git -C "$APP_DIR" rev-parse HEAD 2>/dev/null || echo '?')" "$db"
    # Tells restore which tables are missing on purpose, so that it leaves them as they are.
    # shellcheck disable=SC2086
    for table in $skipped; do printf 'skip.%s=dimuat ulang dari berkas tim data\n' "$table"; done
    # Views are left out on purpose too; restore leaves the ones in the database as they are.
    for view in "${views[@]}"; do printf 'view.%s=dibuat lagi dengan skrip pembuatnya\n' "$view"; done
    paste "$PART_DIR/rows.before" "$PART_DIR/rows.after" |
      awk -F '\t' '{ printf "rows.%s=%s-%s\n", $1, ($2 < $4 ? $2 : $4), ($2 < $4 ? $4 : $2) }'
    printf 'storage_files=%s\n' "$(tar --force-local -tzf "$PART_DIR/storage.tar.gz" | grep -vc '/$' || true)"
  } >"$PART_DIR/manifest.txt"
  rm -f "$PART_DIR/rows.before" "$PART_DIR/rows.after" "$cnf"
  (cd "$PART_DIR" && sha256sum db.sql.gz storage.tar.gz manifest.txt >SHA256SUMS)
  chmod 600 "$PART_DIR"/*
  mv "$PART_DIR" "$dir"
  PART_DIR=""
  ok "Backup lengkap: $dir ($(du -sh "$dir" | cut -f1))"
}

cmd_restore() {
  local dir="${1:-}" mode="${2:---check}" cnf db target skipped views
  [ -n "$dir" ] && [ -f "$dir/db.sql.gz" ] || die "Pakai: bash ops/dashboard.sh restore <folder-backup> [--production]"
  case "$mode" in --check | --production) ;; *) die "Pilihan tidak dikenal: $mode" ;; esac
  need_env
  dir="$(cd "$dir" && pwd)"
  say "Memeriksa checksum $dir"
  (cd "$dir" && sha256sum -c SHA256SUMS) || die "Checksum tidak cocok; backup rusak"
  # The tables this backup left out on purpose stay as they are: never counted, never removed.
  # Its own list counts, not today's BACKUP_SKIP_TABLES; older backups have none.
  skipped="$(table_names "$(awk -F '=' '/^skip[.]/ { print substr($1, 6) }' "$dir/manifest.txt")")" ||
    die "Daftar tabel yang tidak disalin di $dir/manifest.txt tidak terbaca"
  # Restore removes every table the manifest does not name, so a table list that lost its
  # names would empty the database. Such a backup is refused before anything changes.
  awk '/^rows[.]/ { n++; if ($0 !~ /^rows[.][^=]+=[0-9]+-[0-9]+$/) broken++ } END { exit !(n > 0 && !broken) }' \
    "$dir/manifest.txt" || die "Daftar tabel di $dir/manifest.txt rusak, jadi backup ini tidak dipulihkan. Pakai backup lain."
  mysql_tool mysql >/dev/null || die "mysql tidak ditemukan (isi MYSQL_BIN_DIR di $DEPLOY_CONF)"
  db="$(env_get DB_NAME)"
  cnf="$RUN_DIR/restore.$$.cnf"
  admin_cnf "$cnf"

  if [ "$mode" = "--production" ]; then
    [ -t 0 ] || die "Restore produksi harus dijalankan langsung di terminal"
    local answer
    printf '\n  %sPERHATIAN%s: database "%s" dan berkas data akan DIGANTI dengan isi backup ini.\n' "$C_R" "$C_0" "$db"
    read -r -p "  Ketik nama database ($db) untuk melanjutkan: " answer
    [ "$answer" = "$db" ] || die "Dibatalkan"
    step backup before-restore
    cmd_stop
    target="$db"
  else
    target="${db}_restore_check"
    say "Uji restore ke database sementara $target (data aktif tidak disentuh)"
    sql "$cnf" -e "DROP DATABASE IF EXISTS \`$target\`; CREATE DATABASE \`$target\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci"
  fi

  gzip -dc "$dir/db.sql.gz" | sql "$cnf" "$target"
  ok "Database dipulihkan ke $target"
  if [ -n "$skipped" ]; then
    if [ "$mode" = "--production" ]; then
      info "Tidak ikut di backup ini, jadi dibiarkan seperti sekarang dan tidak dihitung: ${skipped// /, }"
    else info "Tidak ikut di backup ini, jadi tidak dihitung: ${skipped// /, }"; fi
  fi
  # Newer backups leave views out (cmd_backup); the ones in the database stay as they are.
  views="$(grep -c '^view[.]' "$dir/manifest.txt" || true)"
  if [ "$views" != 0 ]; then
    if [ "$mode" = "--production" ]; then
      info "View tidak ikut di backup ini, jadi dibiarkan seperti sekarang: $views view"
    else info "View tidak ikut di backup ini, jadi tidak diuji: $views view"; fi
  fi

  # Tables of a newer release are not in an older backup. Left in place they would make that
  # release fail when it is installed again ("table already exists"). The skipped tables are
  # not in the list at all.
  local table rows wanted mismatch=0
  while IFS=$'\t' read -r table rows; do
    wanted="$(kv_get "$dir/manifest.txt" "rows.$table")"
    if [ -z "$wanted" ]; then
      sql "$cnf" "$target" -e "SET FOREIGN_KEY_CHECKS = 0; DROP TABLE \`$table\`" </dev/null
      info "Tabel $table tidak ada di backup ini, jadi dihapus (salinannya ada di backup before-restore)"
    elif [ "$rows" -lt "${wanted%-*}" ] || [ "$rows" -gt "${wanted#*-}" ]; then
      bad "$table: $rows baris, seharusnya $wanted"
      mismatch=1
    fi
  done < <(row_counts "$cnf" "$target" "$skipped")
  wanted="$(grep -c '^rows\.' "$dir/manifest.txt")"
  rows="$(row_counts "$cnf" "$target" "$skipped" | wc -l | tr -d ' ')"
  if [ "$rows" != "$wanted" ]; then
    bad "$rows tabel, seharusnya $wanted"
    mismatch=1
  fi
  if [ "$mismatch" = "0" ]; then ok "$rows tabel lengkap dan jumlah barisnya cocok"; fi

  local out
  if [ "$mode" = "--production" ]; then
    out="$(env_get STORAGE_DIR)"
    if [ -d "$out" ]; then mv "$out" "$out.before-restore-$(now +%Y%m%d-%H%M%S)"; fi
  else
    out="$DASHBOARD_HOME/restore-check/storage"
    rm -rf "$out"
  fi
  mkdir -p "$out" && chmod 700 "$out"
  tar --force-local -xzf "$dir/storage.tar.gz" -C "$out"
  rows="$(find "$out" -type f | wc -l | tr -d ' ')"
  wanted="$(kv_get "$dir/manifest.txt" storage_files)"
  if [ "$rows" = "$wanted" ]; then ok "$rows berkas data dipulihkan ke $out"; else
    bad "$rows berkas data, seharusnya $wanted"
    mismatch=1
  fi

  if [ "$mode" = "--production" ]; then
    cmd_start
    [ "$mismatch" = "0" ] || die "Restore selesai, tetapi ada perbedaan di atas. Hubungi pengembang."
    say "Restore selesai"
    if [ "$(kv_get "$dir/manifest.txt" app_version)" != "$(app_version)" ]; then
      warn "Backup ini dari versi $(kv_get "$dir/manifest.txt" app_version), aplikasinya versi $(app_version). Jalankan ./update.sh supaya tabelnya disesuaikan lagi."
    fi
    info "Berkas data sebelumnya masih ada di $out.before-restore-*; hapus bila sudah yakin"
  else
    sql "$cnf" -e "DROP DATABASE \`$target\`"
    rm -rf "$DASHBOARD_HOME/restore-check"
    [ "$mismatch" = "0" ] || die "Uji restore menemukan perbedaan"
    ok "Uji restore BERHASIL; database dan folder sementara sudah dihapus lagi"
  fi
}

# ------------------------------------------------------------------------------ deploy

install_packages() { # in $APP_DIR, only when the list of packages changed
  local want stamp=node_modules/.dashboard-installed
  # Without the release number, which is in the same file and changes every time.
  want="$(grep -v "\"version\": \"$(app_version)\"" package-lock.json | sha256sum | cut -d ' ' -f 1) $(node -v)"
  if [ "$(cat "$stamp" 2>/dev/null || true)" = "$want" ]; then
    ok "Paket tidak berubah, tidak dipasang ulang"
    return 0
  fi
  say "npm ci (memasang paket persis sesuai package-lock)"
  # The old packages stay until the new ones are complete: without internet the running
  # version must still be able to start again.
  rm -rf node_modules.prev
  if [ -d node_modules ]; then mv node_modules node_modules.prev; fi
  if ! gently npm ci --include=dev --no-audit --no-fund --loglevel=error; then
    rm -rf node_modules
    if [ -d node_modules.prev ]; then mv node_modules.prev node_modules; fi
    die "Paket gagal dipasang; paket lama dikembalikan. Periksa koneksi internet server."
  fi
  echo "$want" >"$stamp"
  rm -rf node_modules.prev
}

# Dashboards stay open for days in an iframe or on a screen in an office. The files of the
# release that ends now stay two more weeks, so those pages keep working after an update.
keep_open_pages() { # keep_open_pages OLD_BUILD NEW_BUILD
  local old="$1" new="$2" file name
  ls "$new/assets" >"$new/.files"
  [ -d "$old/assets" ] || return 0
  for file in "$old"/assets/*; do
    name="${file##*/}"
    if [ ! -e "$file" ] || [ -e "$new/assets/$name" ]; then continue; fi
    if grep -qxF -- "$name" "$old/.files" 2>/dev/null; then
      cp "$file" "$new/assets/" # of the release that ends now: its two weeks start today
    elif [ -n "$(find "$file" -mtime -14)" ]; then
      cp -p "$file" "$new/assets/"
    fi
  done
}

build_all() {
  local web="$APP_DIR/apps/web" base
  base="$(base_path)"
  cd "$APP_DIR"
  install_packages
  say "Build shared + API"
  quiet gently npm run build -w @dashboard/shared
  quiet gently npm run build -w @dashboard/api
  say "Build web untuk $base"
  rm -rf "$web/dist.next"
  # VITE_SITE_URL: the full address for link previews (WhatsApp needs https://...).
  VITE_BASE_PATH="$base" VITE_API_BASE_URL="${base}api/v1" VITE_SITE_URL="$PUBLIC_URL" \
    quiet gently npm run build -w @dashboard/web -- --outDir dist.next --emptyOutDir
  [ -f "$web/dist.next/index.html" ] && [ -f "$web/dist.next/.htaccess" ] || die "Hasil build web tidak lengkap"
  keep_open_pages "$web/dist" "$web/dist.next"
  # Switch the files Apache serves in one rename (the old build stays as dist.prev).
  rm -rf "$web/dist.prev"
  if [ -d "$web/dist" ]; then mv "$web/dist" "$web/dist.prev"; fi
  mv "$web/dist.next" "$web/dist"
  ok "Build selesai"
}

run_migrations() { # run_migrations USER PASSWORD ARGS...
  local user="$1" pass="$2"
  shift 2
  (cd "$APP_DIR" && MIGRATION_DB_HOST="$(env_get DB_HOST)" MIGRATION_DB_PORT="$(env_get DB_PORT)" \
    MIGRATION_DB_USER="$user" MIGRATION_DB_PASSWORD="$pass" MIGRATION_DB_NAME="$(env_get DB_NAME)" \
    node scripts/migrate.mjs "$@")
}

migrate_as_admin() {
  [ -t 0 ] || die "Ada migrasi database; jalankan deploy langsung di terminal (butuh akun admin MySQL)."
  local user pass
  read -r -p "  User admin MySQL untuk migrasi (mis. root): " user
  read -r -s -p "  Password (tidak ditampilkan, tidak disimpan): " pass
  printf '\n'
  run_migrations "$user" "$pass" --yes
}

release_log() { printf '%s %s -> %s v%s %s\n' "$(now +%FT%T+07:00)" "$1" "$2" "$(app_version)" "$3" >>"$LOG_DIR/releases.log"; }

switch_code() { # switch_code REF [branch]
  if [ -n "${2:-}" ]; then
    git -C "$APP_DIR" checkout -q "$2" 2>/dev/null || git -C "$APP_DIR" checkout -q -b "$2" "$1"
    git -C "$APP_DIR" merge -q --ff-only "$1" || die "Branch $2 di server menyimpang dari $1; hubungi pengembang"
  else
    git -C "$APP_DIR" checkout -q --detach "$1"
  fi
}

acquire_lock() {
  if [ -d "$LOCK_DIR" ] && ! lock_held; then rm -rf "$LOCK_DIR"; fi
  mkdir "$LOCK_DIR" 2>/dev/null || die "Deploy lain sedang berjalan (hapus $LOCK_DIR bila yakin tidak)"
  LOCKED=1
  echo "$$" >"$LOCK_DIR/pid"
}

# Steps that must stop at their first error run as a separate process: bash ignores
# `set -e` inside functions called from `if`/`||`, which would hide a failed build.
step() { bash "$SELF" "$@"; }

back_to() { # back_to COMMIT: the release that worked, built again
  switch_code "$1" "" && step __build && cmd_restart || true
  if healthy; then ok "Versi sebelumnya tetap berjalan"; else bad "Versi sebelumnya juga tidak berjalan; lihat: bash ops/dashboard.sh logs"; fi
}

cmd_deploy() {
  ensure_dirs
  need_env
  acquire_lock
  local log
  log="$LOG_DIR/deploy-$(now +%Y%m%d-%H%M%S).log"
  exec > >(tee -a "$log") 2>&1
  say "Deploy Dashboard (log: $log)"
  [ -n "$PUBLIC_URL" ] || die "PUBLIC_URL di $DEPLOY_CONF belum diisi"
  [ "$(stat -c %a "$ENV_FILE" 2>/dev/null || echo 600)" = "600" ] || chmod 600 "$ENV_FILE"
  if grep -q '__DB_' "$ENV_FILE"; then die "Akun database di $ENV_FILE belum diisi"; fi
  node_ok || die "Node.js belum terpasang. Jalankan: bash ops/dashboard.sh setup"
  [ "$(free_mb "$APP_DIR")" -gt $((DISK_RESERVE_MB + 1024)) ] || die "Disk hampir penuh; deploy dihentikan"
  [ -z "$(git -C "$APP_DIR" status --porcelain --untracked-files=no)" ] || die "Ada file Git yang diubah langsung di server; deploy dihentikan"

  local prev target new branch=""
  prev="$(git -C "$APP_DIR" rev-parse HEAD)"
  git -C "$APP_DIR" fetch -q --prune --tags "$GIT_REMOTE"
  if [ -n "${1:-}" ]; then target="$1"; else
    target="$GIT_REMOTE/$GIT_BRANCH"
    branch="$GIT_BRANCH"
  fi
  new="$(git -C "$APP_DIR" rev-parse --verify -q "${target}^{commit}")" || die "Versi '$target' tidak ditemukan"
  ok "Sekarang: $(git -C "$APP_DIR" log -1 --format='%h %s' "$prev")"
  ok "Target:   $(git -C "$APP_DIR" log -1 --format='%h %s' "$new")"

  if [ "${SKIP_BACKUP:-0}" != "1" ]; then
    step backup pre-deploy || die "Backup sebelum deploy gagal; deploy dihentikan"
  fi

  switch_code "$target" "$branch"
  if ! step __build; then
    bad "Build gagal; kembali ke versi sebelumnya"
    back_to "$prev"
    die "Deploy dibatalkan"
  fi

  say "Migrasi database"
  local status pending
  status="$(run_migrations "$(env_get DB_USER)" "$(env_get DB_PASSWORD)" --status --yes)" ||
    die "Tidak bisa membaca status migrasi (cek akun database di api.env)"
  printf '%s\n' "$status" | sed 's/^/         /'
  pending="$(printf '%s\n' "$status" | sed -n 's/.*pending: \([0-9][0-9]*\).*/\1/p')"
  if [ "${pending:-0}" != "0" ]; then
    local answer=""
    if [ -t 0 ]; then read -r -p "  Terapkan $pending migrasi di atas sekarang? Backup sudah dibuat. (ketik YA): " answer; fi
    if [ "$answer" != "YA" ]; then
      back_to "$prev"
      die "Migrasi tidak disetujui; deploy dibatalkan"
    fi
    migrate_as_admin || die "Migrasi gagal. Lihat log; pulihkan dari backup pre-deploy bila perlu."
  fi
  ensure_connection_key

  say "Restart API"
  if ! cmd_restart; then
    bad "Versi baru tidak sehat; kembali ke versi sebelumnya"
    back_to "$prev"
    release_log "$new" "$prev" "auto-rollback"
    die "Deploy gagal (database tidak dikembalikan otomatis)"
  fi
  release_log "$prev" "$new" "deploy"
  ok "Versi $(app_version) aktif"

  # A new process, so the checks come from the version just pulled: this running shell
  # still holds the script as it was when the deploy started.
  step smoke "$PUBLIC_URL" || warn "Uji alamat gagal. Jangan dibagikan ke publik sebelum diperbaiki."
}

cmd_rollback() {
  ensure_dirs
  need_env
  acquire_lock
  local target="${1:-}" current
  current="$(git -C "$APP_DIR" rev-parse HEAD)"
  if [ -z "$target" ]; then
    target="$(grep ' deploy$' "$LOG_DIR/releases.log" 2>/dev/null | tail -n 1 | awk '{print $2}')" || true
    [ -n "$target" ] || die "Tidak ada riwayat rilis; sebutkan versi, mis.: rollback v1.0.0"
  fi
  say "Rollback kode ke $target (database tidak diubah)"
  switch_code "$target" ""
  step __build || die "Build versi rollback gagal"
  cmd_restart || die "Versi rollback juga tidak sehat; lihat: bash ops/dashboard.sh logs"
  release_log "$current" "$(git -C "$APP_DIR" rev-parse HEAD)" "rollback"
  ok "Rollback selesai"
}

api_script() { # api_script NAME ARGS... with the server's settings
  local name="$1"
  shift
  need_env
  (cd "$APP_DIR" && DASHBOARD_ENV_FILE="$ENV_FILE" npm run -s "$name" -w @dashboard/api -- "$@")
}

# ------------------------------------------------------------------------------ smoke

cmd_smoke() {
  local url="${1:-$PUBLIC_URL}" fails=0
  [ -n "$url" ] || die "Sebutkan alamat, mis.: bash ops/dashboard.sh smoke https://domain-anda/dashboard/"
  url="${url%/}/"
  say "Uji alamat $url"

  # HTTP status as exactly three digits; 000 = no answer (curl prints 000 itself on failure).
  status_of() {
    local c
    c="$(curl -s --path-as-is -o /dev/null -w '%{http_code}' --max-time 15 "$@" 2>/dev/null)" || true
    c="${c:0:3}"
    printf '%s' "${c:-000}"
  }
  check() { # check LABEL PASSED "good" "bad"
    if [ "$2" = "1" ]; then ok "$3 ($1)"; else
      bad "$4 ($1)"
      fails=$((fails + 1))
    fi
  }
  has() { if grep -q -- "$1" <<<"$2"; then echo 1; else echo 0; fi; }

  # Page, deep link, shared pages and API through Apache, no folder listing.
  check_app() { # check_app LABEL BASE_URL [extra curl args...]
    local label="$1" base="$2" body code loc
    shift 2
    body="$(curl -s --max-time 15 "$@" "$base" 2>/dev/null)" || true
    check "$label" "$(has 'id="root"' "$body")" "Halaman utama tampil" "Halaman utama tidak tampil"
    # Link preview (WhatsApp and others): the card in the page, its picture, and the address
    # without the final slash going straight to https (no http:// detour).
    check "$label" "$(has 'property="og:image" content="https://' "$body")" "Pratinjau tautan WhatsApp ada" "Pratinjau tautan tidak ada"
    for path in og-image.jpg embed.js panduan ruang; do
      code="$(status_of "$@" "$base$path")"
      check "$label" "$([ "$code" = "200" ] && echo 1 || echo 0)" "$path tampil" "$path -> $code"
    done
    loc="$(curl -s -o /dev/null -w '%{redirect_url}' --max-time 15 "$@" "${base%/}" 2>/dev/null)" || true
    check "$label" "$([[ "$loc" == https://*/ ]] && echo 1 || echo 0)" "Alamat tanpa / di akhir langsung ke https" "Alamat tanpa / di akhir -> ${loc:-tidak dialihkan}"
    body="$(curl -s --max-time 15 "$@" "${base}api/v1/health" 2>/dev/null)" || true
    check "$label" "$(has '"status":"ok"' "$body")" "API sehat lewat Apache" "API lewat Apache tidak menjawab"
    body="$(curl -s --max-time 15 "$@" "${base}sitemap.xml" 2>/dev/null)" || true
    check "$label" "$(has '<urlset' "$body")" "Daftar halaman untuk mesin pencari ada" "sitemap.xml tidak tampil"
    # An iframe page answers even when the dashboard does not exist; only its headers count.
    body="$(curl -s -o /dev/null -D - --max-time 15 "$@" "${base}embed/uji-alamat" 2>/dev/null | tr 'A-Z' 'a-z')" || true
    check "$label" "$(has 'frame-ancestors' "$body")" "Halaman iframe dijawab API" "Halaman iframe tidak sampai ke API"
    if grep -q '^x-frame-options' <<<"$body"; then check "$label" 0 "" "Ada X-Frame-Options di halaman iframe, jadi tidak akan tampil di website lain"; fi
    body="$(curl -s --max-time 15 "$@" "${base}assets/" 2>/dev/null)" || true
    check "$label" "$([ "$(has 'Index of' "$body")" = "0" ] && echo 1 || echo 0)" "Daftar isi folder tidak bisa dilihat" "Daftar isi folder assets/ terbuka"
  }

  # None of these may ever be downloadable. Only a 2xx answer means "open": a firewall in
  # front of the site may answer blocked paths with its own 403/500 page.
  local secrets=(.git/HEAD .git/config .env .htaccess .gitignore apps/api/.env apps/api/src/index.ts
    apps/api/dist/index.js apps/web/src/main.tsx apps/web/dist/.htaccess package.json package-lock.json
    database/01_tabel.sql database/03_akun_contoh.sql ops/dashboard.sh ops/env/api.env.example update.sh
    scripts/migrate.mjs node_modules/hono/package.json docs/deploy/vps-deploy.md .private-storage/
    %2egit/HEAD .%67it/HEAD apps/web/dist/../../../.git/HEAD)
  probe_secrets() { # probe_secrets LABEL BASE_URL [extra curl args...]
    local label="$1" base="$2" code path
    shift 2
    for path in "${secrets[@]}"; do
      code="$(status_of "$@" "${base}${path}")"
      case "$code" in
        2??) check "$label" 0 "" "TERBUKA ($code): $path" ;;
        000) check "$label" 0 "" "Tidak terjawab: $path" ;;
        *) ok "Tertutup ($code, $label): $path" ;;
      esac
    done
  }

  # Find this server's own Apache first (bypassing any firewall in front): the full sweep
  # of secret paths runs there. Through the public address only the app checks and one
  # harmless probe run, because a firewall treats a burst of .git/.env requests as an
  # attack and may block the testing computer's IP. Tries the site's own scheme/port, then
  # plain HTTP (a firewall may terminate HTTPS); a redirect-only listener is skipped.
  local rest="${url#*://}" scheme="${url%%://*}" hostport host port path_part candidate
  local s p base code path local_base="" local_args=()
  hostport="${rest%%/*}"
  path_part="/${rest#*/}"
  host="${hostport%:*}"
  port="${hostport##*:}"
  if [ "$port" = "$hostport" ]; then if [ "$scheme" = "https" ]; then port=443; else port=80; fi; fi
  for candidate in "$scheme:$port" "http:80"; do
    s="${candidate%%:*}"
    p="${candidate##*:}"
    base="$s://$host:$p$path_part"
    code="$(status_of -k --resolve "$host:$p:127.0.0.1" "$base")"
    case "$code" in 000 | 3??) continue ;; esac
    local_base="$base"
    local_args=(-k --resolve "$host:$p:127.0.0.1")
    break
  done

  local tested=0
  if [ "$(status_of "$url")" = "000" ]; then
    warn "Alamat publik tidak terjangkau dari server ini (biasa bila ada firewall di depan situs); diuji langsung ke Apache. Uji publik bisa dijalankan dari komputer lain."
  else
    check_app "publik" "$url"
    local all=("${secrets[@]}")
    secrets=(package.json)
    probe_secrets "publik" "$url"
    secrets=("${all[@]}")
    [ -n "$local_base" ] || info "Uji lengkap path rahasia hanya langsung ke Apache: jalankan 'smoke' di server itu sendiri."
    tested=1
  fi
  if [ -n "$local_base" ]; then
    check_app "Apache server ini" "$local_base" "${local_args[@]}"
    probe_secrets "Apache server ini" "$local_base" "${local_args[@]}"
    tested=1
  fi
  if [ "$tested" = "0" ]; then
    bad "Tidak ada yang bisa diuji: alamat publik dan Apache di server ini sama-sama tidak menjawab"
    fails=$((fails + 1))
  fi

  if [ "$fails" = "0" ]; then
    say "Semua uji alamat LULUS"
    return 0
  fi
  printf '\n%s[dashboard] %s uji gagal%s\n' "$C_R" "$fails" "$C_0"
  return 1
}

# ------------------------------------------------------------------------------ cron

cmd_cron() {
  command -v crontab >/dev/null 2>&1 || {
    warn "crontab tidak tersedia; watchdog dan backup malam harus dijalankan manual"
    return 0
  }
  local env="DASHBOARD_HOME=$DASHBOARD_HOME" current block
  current="$(crontab -l 2>/dev/null | sed '/^# >>> dashboard /,/^# <<< dashboard /d' || true)"
  block="# >>> dashboard (managed by ops/dashboard.sh cron) >>>
@reboot $env /bin/bash $SELF start >>$LOG_DIR/cron.log 2>&1
*/5 * * * * $env /bin/bash $SELF watchdog >>$LOG_DIR/cron.log 2>&1
45 2 * * * $env /bin/bash $SELF backup nightly >>$LOG_DIR/backup.log 2>&1
# <<< dashboard <<<"
  if printf '%s\n%s\n' "$current" "$block" | sed '/./,$!d' | crontab -; then
    ok "Cron terpasang: start saat boot, watchdog tiap 5 menit, backup tiap malam 02.45"
  else warn "Cron ditolak; izinkan user $(id -un) memakai crontab, lalu jalankan: bash ops/dashboard.sh cron"; fi
}

# ------------------------------------------------------------------------------ main

command="${1:-help}"
shift || true
case "$command" in
  check) cmd_check ;;
  setup) cmd_setup ;;
  deploy) cmd_deploy "$@" ;;
  rollback) cmd_rollback "$@" ;;
  start) cmd_start ;;
  stop) cmd_stop ;;
  restart) cmd_restart ;;
  status) cmd_status ;;
  logs) cmd_logs "$@" ;;
  watchdog) cmd_watchdog ;;
  backup) cmd_backup "$@" ;;
  restore) cmd_restore "$@" ;;
  smoke) cmd_smoke "$@" || exit 1 ;;
  # An update from v0.1.1 runs that release's deploy, which never makes the key and only calls
  # __build of the new code; making a missing key here keeps typed passwords from being refused.
  __build) build_all && { [ "$(connection_key_state)" != missing ] || ensure_connection_key; } ;;
  cron) cmd_cron ;;
  create-admin) api_script admin:create-super "$@" ;;
  protect-admin) api_script admin:protect "$@" ;;
  maintenance) api_script maintenance "$@" ;;
  help | -h | --help) sed -n '2,/^# Secrets/p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' ;;
  *) die "Perintah tidak dikenal: $command. Daftar perintah: bash ops/dashboard.sh help" ;;
esac
