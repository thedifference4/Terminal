#!/usr/bin/env python3
"""www.tcmb.gov.tr sends its own certificate without the intermediate one, so Python cannot build the chain. bundle(host) reads the
address of the missing certificate from the server's certificate (Authority Information Access), downloads it, checks with openssl that
it is signed by a root of the certifi list and returns a CA file with it added. Verification of the connection stays on."""
import os
import re
import ssl
import subprocess
import tempfile
import urllib.request

_done = {}


def run(*a, data=None):
    return subprocess.run(a, input=data, capture_output=True, timeout=30)


def bundle(host):
    if host in _done:
        return _done[host]
    import certifi
    roots = certifi.where()
    _done[host] = roots
    try:
        leaf, extra = ssl.get_server_certificate((host, 443), timeout=30).encode(), b''
        for _ in range(3):
            t = run('openssl', 'x509', '-noout', '-text', data=leaf).stdout.decode()
            m = re.search(r'CA Issuers - URI:(http://\S+)', t)
            if not m:
                break
            raw = urllib.request.urlopen(m.group(1), timeout=30).read()
            pem = raw if b'-----BEGIN' in raw else run('openssl', 'x509', '-inform', 'DER', '-outform', 'PEM', data=raw).stdout
            d = tempfile.mkdtemp()
            for n, b in (('c.pem', pem), ('x.pem', extra or pem)):
                open(os.path.join(d, n), 'wb').write(b)
            extra += pem
            if run('openssl', 'verify', '-CAfile', roots, '-untrusted', os.path.join(d, 'x.pem'), os.path.join(d, 'c.pem')).returncode == 0:
                out = os.path.join(d, 'ca.pem')
                open(out, 'wb').write(open(roots, 'rb').read() + b'\n' + extra)
                _done[host] = out
                print('chain:', host, 'completed with', m.group(1))
                break
            leaf = pem
    except Exception as e:  # noqa: BLE001
        print('chain:', host, type(e).__name__, str(e)[:160])
    return _done[host]
