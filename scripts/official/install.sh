#!/bin/bash
# 在已有 ACGN官网 Nginx 主机上安装或更新接收器。使用同目录、已校验的 receiver.py。
set -euo pipefail
cd "$(dirname "$0")"
base=/srv/acgn
root=$base/official
site=/etc/nginx/sites-available/cards-main.conf
python3 -c 'import jwt,cryptography; assert hasattr(jwt, "PyJWKClient")'
test -f "$base/production/index.html"
test -L "$base/production"
nginx -t
if ! id acgn-publish >/dev/null 2>&1; then
  useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin acgn-publish
fi
install -d -m 755 -o acgn-publish -g acgn-publish "$root"
install -d -m 755 /opt/acgn-publish
install -m 644 receiver.py /opt/acgn-publish/receiver.py
if ! test -L "$root/live"; then
  test ! -e "$root/seed"
  runuser -u acgn-publish -- cp -R -L "$base/production" "$root/seed"
  runuser -u acgn-publish -- ln -s seed "$root/live"
fi
if ! test -s "$root/live/acgn-prints.txt"; then
  (cd /opt/acgn-publish; runuser -u acgn-publish -- python3 -B -c 'from receiver import ROOT, inventory; print(len(inventory(ROOT/"live")["files"]))')
fi
cat > /etc/systemd/system/acgn-publish.service <<'UNIT'
[Unit]
Description=ACGN static site publisher
After=network-online.target
[Service]
User=acgn-publish
ExecStart=/usr/bin/python3 -IBu /opt/acgn-publish/receiver.py
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ReadWritePaths=/srv/acgn/official
PrivateTmp=yes
ProtectHome=yes
PrivateDevices=yes
MemoryMax=512M
UMask=0022
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable acgn-publish
systemctl restart acgn-publish
curl --retry 5 --retry-connrefused -sS -o /dev/null http://127.0.0.1:18743/
# 保留现有 www、证书、缓存与预览站。只给官网加只读清单及受验证的发布路径。
cat > /etc/nginx/snippets/acgn-publish.conf <<'NGINX'
location = /acgn-prints.txt {
  add_header Cache-Control no-store;
  try_files $uri =404;
}
location ~ ^/_acgn/publish/(stage|activate|confirm|revert)$ {
  if ($request_method != POST) { return 405; }
  if ($http_authorization !~ "^Bearer [A-Za-z0-9_.-]+$") { return 403; }
  client_max_body_size 2048m;
  proxy_http_version 1.1;
  proxy_request_buffering off;
  proxy_read_timeout 600s;
  proxy_send_timeout 600s;
  proxy_pass http://127.0.0.1:18743;
}
NGINX
prev=$(readlink "$base/production")
backup=$(mktemp "$base/nginx-before-ci.XXXXXXXX")
cp "$site" "$backup"
restore() {
  cp "$backup" "$site"
  ln -s "$prev" "$base/ci-restore.$$"
  mv -Tf "$base/ci-restore.$$" "$base/production"
  nginx -t && systemctl reload nginx
}
trap restore ERR
if ! grep -q 'include /etc/nginx/snippets/acgn-publish.conf;' "$site"; then
  sed -i '\|root /srv/acgn/production;|a\ include /etc/nginx/snippets/acgn-publish.conf;' "$site"
fi
grep -q 'include /etc/nginx/snippets/acgn-publish.conf;' "$site"
nginx -t
ln -s official/live "$base/ci-next.$$"
mv -Tf "$base/ci-next.$$" "$base/production"
systemctl reload nginx
curl --retry 4 --retry-all-errors -fsS --resolve acgncards.com:443:127.0.0.1 https://acgncards.com/acgn-prints.txt | cmp - "$base/production/acgn-prints.txt"
curl -fsS --resolve acgncards.com:443:127.0.0.1 https://acgncards.com/ | cmp - "$base/production/index.html"
trap - ERR
echo 'ACGN publication service ready'
