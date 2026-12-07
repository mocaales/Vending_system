FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
# Brez root: lastnik /data (lokalna CA in certifikati) in /config je uporabnik caddy.
RUN addgroup -S caddy && adduser -S -G caddy caddy && chown -R caddy:caddy /data /config
USER caddy
EXPOSE 8443 5443
