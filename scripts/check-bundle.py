"""Fail the internal build if the upload candidate is debug-signed or incompatible."""
import re
import struct
import sys
from pathlib import Path
from zipfile import ZipFile

info = Path(sys.argv[2]).read_text()
assert "package: name='com.musnadtech.overback'" in info
assert int(re.search(r"targetSdkVersion:'(\d+)'", info)[1]) >= 36
assert "application-debuggable" not in info
for permission in ('RECORD_AUDIO','READ_MEDIA_IMAGES','READ_MEDIA_VIDEO','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','SYSTEM_ALERT_WINDOW'):
    assert 'android.permission.'+permission+"'" not in info, permission
with ZipFile(sys.argv[1]) as archive:
    assert 'base/manifest/AndroidManifest.xml' in archive.namelist()
    assert not any(re.match(r'META-INF/.*\.(RSA|EC|DSA|SF)$', name, re.I) for name in archive.namelist())
    native = [name for name in archive.namelist() if re.fullmatch(r'base/lib/(arm64-v8a|x86_64)/.+\.so', name)]
    assert any('/arm64-v8a/' in name for name in native)
    for name in native:
        blob = archive.read(name)
        assert blob[:6] == b'\x7fELF\x02\x01', name
        start, = struct.unpack_from('<Q', blob, 32)
        size, count = struct.unpack_from('<HH', blob, 54)
        loads = [struct.unpack_from('<IIQQQQQQ', blob, start+i*size) for i in range(count)]
        assert any(p[0] == 1 for p in loads)
        for p in loads:
            if p[0] == 1:
                assert p[7] >= 16384 and (p[2]-p[3]) % 16384 == 0, name
print('Verified unsigned bundle and', len(native), '64-bit libraries')
