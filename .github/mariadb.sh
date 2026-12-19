#!/usr/bin/env bash
# A throwaway MariaDB with the version and settings of the server, reachable from this machine
# only. Its password is new for every run and stands in FOLDER/root-client.cnf.
#
#   bash .github/mariadb.sh PORT FOLDER
set -euo pipefail
port="$1" folder="$2"
password="$(openssl rand -hex 16)"
echo "::add-mask::$password"
docker run --detach --name mariadb --network host --env MARIADB_ROOT_PASSWORD="$password" \
  mariadb:10.4 --port="$port" --bind-address=127.0.0.1 \
  --character-set-server=utf8mb4 --collation-server=utf8mb4_general_ci \
  --sql-mode=STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_AUTO_CREATE_USER,NO_ENGINE_SUBSTITUTION
mkdir -p "$folder"
(
  umask 077
  printf '[client]\nhost=127.0.0.1\nport=%s\nuser=root\npassword=%s\n' "$port" "$password" \
    >"$folder/root-client.cnf"
)
for _ in $(seq 1 60); do
  if docker exec mariadb mysql -h 127.0.0.1 -P "$port" -u root -p"$password" -N -e 'SELECT VERSION()' 2>/dev/null; then
    exit 0
  fi
  sleep 1
done
docker logs mariadb 2>&1 | tail -n 20
exit 1
