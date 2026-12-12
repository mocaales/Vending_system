#!/bin/sh
# Zažene RabbitMQ in ob zagonu iz okolja ustvari uporabnike (gesel ni v repozitoriju):
#   admin     - samo management UI
#   publisher - piše v exchange vending.logs in ga sme (idempotentno) deklarirati; nobenega branja
#   consumer  - bere samo vrsto vending.logs.q (nobenega pisanja ali konfiguracije)
# Privzeti uporabnik guest se izbriše. Skripta je idempotentna (volumen ohrani uporabnike med zagoni).
set -eu

: "${RABBITMQ_ADMIN_USER:?RABBITMQ_ADMIN_USER ni nastavljen}"
: "${RABBITMQ_ADMIN_PASSWORD:?RABBITMQ_ADMIN_PASSWORD ni nastavljen}"
: "${RABBITMQ_LOG_USER:?RABBITMQ_LOG_USER ni nastavljen}"
: "${RABBITMQ_LOG_PASSWORD:?RABBITMQ_LOG_PASSWORD ni nastavljen}"
: "${RABBITMQ_LOG_CONSUMER_USER:?RABBITMQ_LOG_CONSUMER_USER ni nastavljen}"
: "${RABBITMQ_LOG_CONSUMER_PASSWORD:?RABBITMQ_LOG_CONSUMER_PASSWORD ni nastavljen}"

user_exists() { rabbitmqctl -q list_users | cut -f1 | grep -qxF "$1"; }

# upsert_user <ime> <geslo> <tag|""> <configure> <write> <read>
upsert_user() {
  if user_exists "$1"; then
    rabbitmqctl -q change_password "$1" "$2"
  else
    rabbitmqctl -q add_user "$1" "$2"
  fi
  rabbitmqctl -q set_user_tags "$1" $3
  rabbitmqctl -q set_permissions -p / "$1" "$4" "$5" "$6"
}

init_users() {
  # Vozlišče se zažene šele čez nekaj sekund; await_startup do takrat odpove, zato ponavljamo.
  i=0
  until rabbitmqctl -q await_startup --timeout 10 >/dev/null 2>&1; do
    i=$((i + 1))
    if [ "$i" -ge 30 ]; then echo "rabbitmq-init: broker se ni zagnal" >&2; return 1; fi
    sleep 2
  done
  if user_exists guest; then rabbitmqctl -q delete_user guest; fi
  upsert_user "$RABBITMQ_ADMIN_USER" "$RABBITMQ_ADMIN_PASSWORD" administrator '.*' '.*' '.*'
  upsert_user "$RABBITMQ_LOG_USER" "$RABBITMQ_LOG_PASSWORD" "" '^vending\.logs$' '^vending\.logs$' '^$'
  upsert_user "$RABBITMQ_LOG_CONSUMER_USER" "$RABBITMQ_LOG_CONSUMER_PASSWORD" "" '^$' '^$' '^vending\.logs\.q$'
  echo "rabbitmq-init: uporabniki ustvarjeni"
}

init_users &
exec docker-entrypoint.sh rabbitmq-server
