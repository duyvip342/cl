#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# Delta Clone Tool - chạy trong Termux
# Tao N ban clone tu 1 file APK goc (Delta / ZM / Noka deu duoc)

import os
import sys
import re
import json
import time
import random
import string
import struct
import shutil
import base64
import hashlib
import zipfile
import subprocess
import traceback
from pathlib import Path

BASE = Path(__file__).resolve().parent
CLONER = BASE / "cloner"
OUTPUT = CLONER / "output"
KEYDIR = CLONER / "key"

MANIFEST_NAME = "AndroidManifest.xml"

# ---- bundle same-HWID (nhung frida gadget vao APK) ----
GADGET_DIR = BASE / "gadget"
GADGET_SO_XZ = GADGET_DIR / "libgadget.so.xz"
BOOT_DEX = GADGET_DIR / "boot.dex"
GADGET_LIB = "lib/arm64-v8a/libgadget.so"
GADGET_CFG = "lib/arm64-v8a/libgadget.config.so"
GADGET_JS = "lib/arm64-v8a/libhook.js.so"
BOOT_CLASS = "com.zaka.GadgetBoot"

# cac file/thu muc se xoa khi chon LITE
LITE_PREFIX = [
    "assets/ExtraContent/",
]
LITE_EXACT = [
    "assets/shaders/shaders_vulkan_mobile.pack",
]
LITE_EXCLUDE = [
    "assets/gloop/",
    "assets/content/",
    "assets/android/",
    "assets/fonts/",
]

# icon: cac duong dan se bi thay neu co cloner/icon.png
ICON_TARGETS = [
    "res/mipmap-mdpi-v4/ic_launcher.png",
    "res/mipmap-hdpi-v4/ic_launcher.png",
    "res/mipmap-xhdpi-v4/ic_launcher.png",
    "res/mipmap-xxhdpi-v4/ic_launcher.png",
    "res/mipmap-xxxhdpi-v4/ic_launcher.png",
    "res/mipmap-mdpi-v4/ic_launcher_round.png",
    "res/mipmap-hdpi-v4/ic_launcher_round.png",
    "res/mipmap-xhdpi-v4/ic_launcher_round.png",
    "res/mipmap-xxhdpi-v4/ic_launcher_round.png",
    "res/mipmap-xxxhdpi-v4/ic_launcher_round.png",
    "res/mipmap-mdpi-v4/ic_launcher_background.png",
    "res/mipmap-hdpi-v4/ic_launcher_background.png",
    "res/mipmap-xhdpi-v4/ic_launcher_background.png",
    "res/mipmap-xxhdpi-v4/ic_launcher_background.png",
    "res/mipmap-xxxhdpi-v4/ic_launcher_background.png",
]
ICON_FOREGROUND_TARGETS = [
    "res/mipmap-mdpi-v4/ic_launcher_foreground.png",
    "res/mipmap-hdpi-v4/ic_launcher_foreground.png",
    "res/mipmap-xhdpi-v4/ic_launcher_foreground.png",
    "res/mipmap-xxhdpi-v4/ic_launcher_foreground.png",
    "res/mipmap-xxxhdpi-v4/ic_launcher_foreground.png",
]

# PNG 1x1 trong suot
BLANK_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk"
    "YPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)

RES_ATTR = {
    "package": 0,
    "name": 0x01010003,
    "label": 0x01010001,
    "icon": 0x01010002,
    "process": 0x01010011,
    "taskAffinity": 0x01010012,
    "authorities": 0x01010018,
    "targetSdkVersion": 0x01010270,
    "minSdkVersion": 0x0101020C,
}


# ---------------------------------------------------------------- AXML ----
def _rd_len(d, p):
    v = d[p]
    p += 1
    if v & 0x80:
        v = ((v & 0x7F) << 8) | d[p]
        p += 1
    return v, p


def _wr_len(n):
    if n > 0x7F:
        return bytes([0x80 | ((n >> 8) & 0x7F), n & 0xFF])
    return bytes([n])


class AXML:
    """Doc / ghi lai AndroidManifest.xml (binary)."""

    def __init__(self, data):
        self.data = bytearray(data)
        typ, hsz, size = struct.unpack_from("<HHI", self.data, 0)
        if typ != 0x0003:
            raise ValueError("Khong phai AXML")
        self.po = hsz
        ptyp, phsz, pcsz = struct.unpack_from("<HHI", self.data, self.po)
        if ptyp != 0x0001:
            raise ValueError("Khong thay string pool")
        self.phsz = phsz
        self.pcsz = pcsz
        (self.scount, self.stycount, self.flags,
         self.sstart, self.stystart) = struct.unpack_from("<IIIII", self.data, self.po + 8)
        self.utf8 = bool(self.flags & 0x100)
        offs = struct.unpack_from("<%dI" % self.scount, self.data, self.po + phsz)
        self.strings = []
        for o in offs:
            p = self.po + self.sstart + o
            if self.utf8:
                _l1, p = _rd_len(self.data, p)
                l2, p = _rd_len(self.data, p)
                self.strings.append(bytes(self.data[p:p + l2]).decode("utf-8", "replace"))
            else:
                ln = struct.unpack_from("<H", self.data, p)[0]
                p += 2
                self.strings.append(bytes(self.data[p:p + ln * 2]).decode("utf-16-le", "replace"))
        self.style_offsets = []
        self.style_blob = b""
        if self.stycount:
            self.style_offsets = list(struct.unpack_from(
                "<%dI" % self.stycount, self.data, self.po + phsz + 4 * self.scount))
            self.style_blob = bytes(self.data[self.po + self.stystart:self.po + self.pcsz])

    # -- rebuild -------------------------------------------------------
    def build(self):
        blob = bytearray()
        offs = []
        for s in self.strings:
            offs.append(len(blob))
            if self.utf8:
                b = s.encode("utf-8")
                u16 = len(s.encode("utf-16-le")) // 2
                blob += _wr_len(u16) + _wr_len(len(b)) + b + b"\x00"
            else:
                b = s.encode("utf-16-le")
                blob += struct.pack("<H", len(b) // 2) + b + b"\x00\x00"
        while len(blob) % 4:
            blob += b"\x00"
        sc = len(self.strings)
        stc = len(self.style_offsets)
        hsz = 28
        strings_start = hsz + 4 * sc + 4 * stc
        styles_start = (strings_start + len(blob)) if stc else 0
        total = strings_start + len(blob) + len(self.style_blob)
        out = bytearray()
        out += struct.pack("<HHIIIIII", 1, hsz, total, sc, stc,
                           self.flags, strings_start, styles_start)
        if sc:
            out += struct.pack("<%dI" % sc, *offs)
        if stc:
            out += struct.pack("<%dI" % stc, *self.style_offsets)
        out += blob
        out += self.style_blob
        new = bytearray(self.data[:self.po]) + out + self.data[self.po + self.pcsz:]
        struct.pack_into("<I", new, 4, len(new))
        return bytes(new)

    # -- walk ----------------------------------------------------------
    def elements(self, data=None):
        """yield (pos, hdr_size, chunk_size, name, resmap, attr_start, attr_size, attr_count)"""
        d = self.data if data is None else data
        pos = self.po + struct.unpack_from("<I", d, self.po + 4)[0]
        resmap = []
        while pos + 8 <= len(d):
            t, h, s = struct.unpack_from("<HHI", d, pos)
            if s < 8 or pos + s > len(d):
                break
            if t == 0x0180:
                n = (s - h) // 4
                resmap = list(struct.unpack_from("<%dI" % n, d, pos + h))
            elif t == 0x0102:
                nidx = struct.unpack_from("<I", d, pos + 20)[0]
                nm = self.strings[nidx] if nidx < len(self.strings) else ""
                a_st, a_sz, a_ct = struct.unpack_from("<HHH", d, pos + 24)
                yield (pos, h, s, nm, resmap, pos + h + a_st, a_sz, a_ct)
            pos += s

    @staticmethod
    def attrs(data, pos, h, a_start, a_sz, a_ct, strings, resmap):
        """yield (attr_pos, ns, name_idx, raw, dtype, data, resId)"""
        for i in range(a_ct):
            ap = a_start + i * a_sz
            if ap + 20 > len(data):
                return
            ns, nm, raw = struct.unpack_from("<III", data, ap)
            _sz, _r0, dt, dat = struct.unpack_from("<HBBI", data, ap + 12)
            rid = resmap[nm] if nm < len(resmap) else 0
            yield (ap, ns, nm, raw, dt, dat, rid)


# --------------------------------------------------------- manifest ------
PKG_ATTRS = {"authorities", "taskAffinity", "process"}
PKG_ATTR_IDS = {RES_ATTR["authorities"], RES_ATTR["taskAffinity"], RES_ATTR["process"]}


def manifest_info(ax):
    """Tim package, label, targetSdk cua manifest goc."""
    info = {"package": None, "label_attr": None, "pkg_string_idx": None}
    for (pos, h, s, nm, resmap, a_st, a_sz, a_ct) in ax.elements():
        if nm == "manifest":
            for (ap, ns, nmi, raw, dt, dat, rid) in ax.attrs(ax.data, pos, h, a_st, a_sz, a_ct, ax.strings, resmap):
                if dt == 0x03 and raw != 0xFFFFFFFF and nmi < len(ax.strings):
                    if ax.strings[nmi] == "package" and raw < len(ax.strings):
                        info["package"] = ax.strings[raw]
                        info["pkg_string_idx"] = raw
                        break
        elif nm == "application":
            for (ap, ns, nmi, raw, dt, dat, rid) in ax.attrs(ax.data, pos, h, a_st, a_sz, a_ct, ax.strings, resmap):
                if rid == RES_ATTR["label"] or (nmi < len(ax.strings) and ax.strings[nmi] == "label"):
                    info["label_attr"] = (ap, raw, dt, dat)
                    break
    return info


def rewrite_manifest(raw, new_pkg, new_label, force_target_sdk=None):
    ax = AXML(raw)
    info = manifest_info(ax)
    old_pkg = info["package"]
    if not old_pkg:
        raise ValueError("Khong doc duoc package trong manifest")

    # 1) gom cac string index can doi (chi doi o attribute dung nghia)
    edits = {}
    if new_pkg != old_pkg:
        for (pos, h, s, nm, resmap, a_st, a_sz, a_ct) in ax.elements():
            for (ap, ns, nmi, rw, dt, dat, rid) in ax.attrs(ax.data, pos, h, a_st, a_sz, a_ct, ax.strings, resmap):
                if dt != 0x03 or rw == 0xFFFFFFFF or rw >= len(ax.strings):
                    continue
                val = ax.strings[rw]
                aname = ax.strings[nmi] if nmi < len(ax.strings) else ""
                hit = False
                if nm == "manifest" and (aname == "package" or rid == 0):
                    hit = True
                elif aname in PKG_ATTRS or rid in PKG_ATTR_IDS:
                    hit = True
                elif nm == "permission" and (rid == RES_ATTR["name"] or aname == "name"):
                    hit = True
                if not hit:
                    continue
                if old_pkg in val:
                    edits[rw] = val.replace(old_pkg, new_pkg)

    for idx, val in edits.items():
        ax.strings[idx] = val

    # 2) label: them chuoi moi + tro attribute sang literal
    label_idx = None
    if new_label:
        label_idx = len(ax.strings)
        ax.strings.append(new_label)

    data = ax.build()

    # 3) patch attribute (targetSdk / label) tren du lieu moi
    ax2 = AXML(data)
    d = bytearray(data)
    for (pos, h, s, nm, resmap, a_st, a_sz, a_ct) in ax2.elements():
        if nm == "uses-sdk" and force_target_sdk:
            for (ap, ns, nmi, rw, dt, dat, rid) in ax2.attrs(d, pos, h, a_st, a_sz, a_ct, ax2.strings, resmap):
                aname = ax2.strings[nmi] if nmi < len(ax2.strings) else ""
                if rid == RES_ATTR["targetSdkVersion"] or aname == "targetSdkVersion":
                    cur = struct.unpack_from("<I", d, ap + 16)[0]
                    if cur > force_target_sdk:          # chi ha, khong nang
                        struct.pack_into("<I", d, ap + 16, force_target_sdk)
        elif nm == "application" and label_idx is not None:
            for (ap, ns, nmi, rw, dt, dat, rid) in ax2.attrs(d, pos, h, a_st, a_sz, a_ct, ax2.strings, resmap):
                aname = ax2.strings[nmi] if nmi < len(ax2.strings) else ""
                if rid == RES_ATTR["label"] or aname == "label":
                    struct.pack_into("<I", d, ap + 8, label_idx)   # rawValue
                    d[ap + 15] = 0x03                              # dataType = STRING
                    struct.pack_into("<I", d, ap + 16, label_idx)  # data
    return bytes(d), old_pkg


# --------------------------------------------------- same HWID (gadget) ---
ANDROID_NS = "http://schemas.android.com/apk/res/android"


def _sidx(ax, s):
    try:
        return ax.strings.index(s)
    except ValueError:
        ax.strings.append(s)
        return len(ax.strings) - 1


def _start_elem(line, ns, name, attrs):
    out = struct.pack("<HHIIIII", 0x0102, 16, 36 + 20 * len(attrs), line,
                      0xFFFFFFFF, 0xFFFFFFFF, name)
    out += struct.pack("<HHHHHH", 20, 20, len(attrs), 0, 0, 0)
    for (nidx, raw, dtype, dat) in attrs:
        out += struct.pack("<III", ns, nidx, raw)
        out += struct.pack("<HBBI", 8, 0, dtype, dat)
    return out


def _end_elem(line, ns, name):
    return struct.pack("<HHIIIII", 0x0103, 16, 24, line, 0xFFFFFFFF,
                       0xFFFFFFFF, name)


def _walk_chunks(data):
    pos = struct.unpack_from("<H", data, 2)[0]
    while pos + 8 <= len(data):
        t, h, sz = struct.unpack_from("<HHI", data, pos)
        if sz < 8 or pos + sz > len(data):
            return
        if t == 0x0102:
            yield (pos, t, struct.unpack_from("<I", data, pos + 20)[0])
        elif t == 0x0103:
            yield (pos, t, struct.unpack_from("<I", data, pos + 24)[0])
        else:
            yield (pos, t, None)
        pos += sz


def add_provider(raw, class_name, authority, process=None, exported=False):
    """Chen 1 <provider> ngay truoc </application>."""
    ax = AXML(raw)
    ns_idx = _sidx(ax, ANDROID_NS)
    i_prov = _sidx(ax, "provider")
    i_name = _sidx(ax, "name")
    i_auth = _sidx(ax, "authorities")
    i_exp = _sidx(ax, "exported")
    i_proc = _sidx(ax, "process")
    i_cls = _sidx(ax, class_name)
    i_authv = _sidx(ax, authority)
    i_procv = _sidx(ax, process) if process else None

    data = ax.build()
    ax2 = AXML(data)

    depth = 0
    inside = False
    end_pos = None
    line = 1
    for (pos, t, nidx) in _walk_chunks(data):
        if t == 0x0102:
            nm = ax2.strings[nidx] if nidx is not None and nidx < len(ax2.strings) else ""
            if not inside and nm == "application":
                inside = True
                depth = 1
                line = struct.unpack_from("<I", data, pos + 8)[0]
                continue
            if inside:
                depth += 1
        elif t == 0x0103 and inside:
            depth -= 1
            if depth == 0:
                end_pos = pos
                break

    if end_pos is None:
        raise ValueError("khong thay </application>")

    attrs = [(i_name, i_cls, 0x03, i_cls),
             (i_auth, i_authv, 0x03, i_authv),
             (i_exp, 0xFFFFFFFF, 0x12, 1 if exported else 0)]
    if i_procv is not None:
        attrs.append((i_proc, i_procv, 0x03, i_procv))

    blob = (_start_elem(line, ns_idx, i_prov, attrs)
            + _end_elem(line, ns_idx, i_prov))
    out = bytearray(data[:end_pos] + blob + data[end_pos:])
    struct.pack_into("<I", out, 4, len(out))
    return bytes(out)


def manifest_processes(raw):
    """Liet ke cac ten process rieng khai bao trong manifest."""
    ax = AXML(raw)
    procs = []
    for (pos, h, s, nm, resmap, a_st, a_sz, a_ct) in ax.elements():
        for (ap, ns, nmi, rw, dt, dat, rid) in ax.attrs(ax.data, pos, h, a_st, a_sz,
                                                        a_ct, ax.strings, resmap):
            aname = ax.strings[nmi] if nmi < len(ax.strings) else ""
            if (rid == RES_ATTR["process"] or aname == "process") and dt == 0x03:
                if rw != 0xFFFFFFFF and rw < len(ax.strings):
                    v = ax.strings[rw]
                    if v and v not in procs:
                        procs.append(v)
    return procs


def inject_gadget_boot(raw, pkg):
    """Them provider boot gadget vao TAT CA cac process cua app."""
    procs = manifest_processes(raw)
    n = 0
    data = add_provider(raw, BOOT_CLASS, pkg + ".zakainit", None)
    n += 1
    for p in procs[:8]:
        n += 1
        data = add_provider(data, BOOT_CLASS, pkg + ".zakainit%d" % n, p)
    return data, n


# ------------------------------------------------------------- sign ------
def _env():
    e = dict(os.environ)
    cfg = e.get("OPENSSL_CONF")
    if not cfg or not os.path.isfile(cfg):
        e["OPENSSL_CONF"] = "/dev/null"
    return e


def run(cmd, **kw):
    kw.setdefault("env", _env())
    return subprocess.run(cmd, shell=isinstance(cmd, str), capture_output=True, text=True, **kw)


def ensure_key():
    KEYDIR.mkdir(parents=True, exist_ok=True)
    kp = KEYDIR / "key.pem"
    cp = KEYDIR / "cert.pem"
    if kp.exists() and cp.exists():
        return kp, cp
    if not shutil.which("openssl"):
        raise RuntimeError("Thieu openssl -> chay: pkg install openssl")
    r = run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-sha256",
             "-days", "3650", "-nodes", "-keyout", str(kp), "-out", str(cp),
             "-subj", "/CN=Android/O=Android"])
    if r.returncode != 0:
        raise RuntimeError("Tao key that bai: " + r.stderr[-300:])
    return kp, cp


def _wrap(line: bytes, limit: int = 72) -> bytes:
    """JAR: toi da 72 byte/dong, dong tiep theo bat dau bang 1 space."""
    out = b""
    first = True
    while True:
        cap = limit if first else limit - 1
        chunk = line[:cap]
        line = line[cap:]
        out += (chunk if first else b" " + chunk) + b"\r\n"
        first = False
        if not line:
            break
    return out


def sign_apk(apk_path):
    apk_path = Path(apk_path)
    kp, cp = ensure_key()
    zf = zipfile.ZipFile(apk_path, "r")
    entries = [(i.filename, zf.read(i.filename)) for i in zf.infolist()
               if not i.filename.endswith("/")]
    zf.close()

    mf = bytearray(b"Manifest-Version: 1.0\r\nCreated-By: 1.0 (Android)\r\n\r\n")
    blocks = []
    for name, data in entries:
        up = name.upper()
        if up in ("META-INF/MANIFEST.MF",) or up.endswith((".SF", ".RSA", ".DSA", ".EC")):
            continue
        digest = base64.b64encode(hashlib.sha256(data).digest()).decode()
        block = b"Name: " + name.encode() + b"\r\n" + \
                b"SHA-256-Digest: " + digest.encode() + b"\r\n\r\n"
        blocks.append((name, block))
        mf += _wrap(b"Name: " + name.encode())
        mf += _wrap(b"SHA-256-Digest: " + digest.encode())
        mf += b"\r\n"

    sf = bytearray(b"Signature-Version: 1.0\r\nCreated-By: 1.0 (Android)\r\n")
    sf += _wrap(b"SHA-256-Digest-Manifest: " +
                base64.b64encode(hashlib.sha256(bytes(mf)).digest()))
    sf += b"\r\n"
    for name, block in blocks:
        sf += _wrap(b"Name: " + name.encode())
        sf += _wrap(b"SHA-256-Digest: " +
                    base64.b64encode(hashlib.sha256(block).digest()))
        sf += b"\r\n"

    tmp_sf = apk_path.with_suffix(".sf.tmp")
    tmp_rsa = apk_path.with_suffix(".rsa.tmp")
    tmp_sf.write_bytes(bytes(sf))
    r = run(["openssl", "smime", "-sign", "-noattr", "-binary", "-outform", "DER",
             "-in", str(tmp_sf), "-signer", str(cp), "-inkey", str(kp),
             "-out", str(tmp_rsa)])
    if r.returncode != 0:
        tmp_sf.unlink(missing_ok=True)
        raise RuntimeError("Ky that bai: " + r.stderr[-300:])
    rsa = tmp_rsa.read_bytes()
    tmp_sf.unlink(missing_ok=True)
    tmp_rsa.unlink(missing_ok=True)

    with zipfile.ZipFile(apk_path, "a") as z:
        for nm, blob in (("META-INF/MANIFEST.MF", bytes(mf)),
                         ("META-INF/CERT.SF", bytes(sf)),
                         ("META-INF/CERT.RSA", rsa)):
            zi = zipfile.ZipInfo(nm, date_time=time.localtime()[:6])
            zi.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(zi, blob)


# ------------------------------------------------------------- build -----
def make_pkg(used):
    while True:
        segs = []
        for _ in range(2):
            ln = random.randint(2, 5)
            s = random.choice(string.ascii_lowercase)
            s += "".join(random.choice(string.ascii_lowercase + string.digits)
                         for _ in range(ln - 1))
            segs.append(s)
        p = segs[0] + "." + segs[1]
        if p not in used:
            used.add(p)
            return p


def is_lite_skip(name):
    for pre in LITE_EXCLUDE:
        if name.startswith(pre):
            return False
    for pre in LITE_PREFIX:
        if name.startswith(pre):
            return True
    return name in LITE_EXACT


def build_one(src, dst, new_pkg, new_label, lite, force_sdk, icon_bytes,
              gadget=None):
    """gadget = (libgadget.so, boot.dex, hook.js, config.so) hoac None."""
    removed = 0
    saved = 0
    added = 0
    with zipfile.ZipFile(src) as zin:
        infos = zin.infolist()
        names = set(i.filename for i in infos)
        has_icon = icon_bytes is not None and any(i.filename in ICON_TARGETS for i in infos)
        dex_max = 0
        for nm in names:
            if nm == "classes.dex":
                dex_max = max(dex_max, 1)
            elif nm.startswith("classes") and nm.endswith(".dex") and nm[7:-4].isdigit():
                dex_max = max(dex_max, int(nm[7:-4]))
        new_dex = "classes%d.dex" % (dex_max + 1)

        with zipfile.ZipFile(dst, "w") as zout:
            zout.comment = zin.comment
            for it in infos:
                nm = it.filename
                if nm.endswith("/"):
                    continue
                low = nm.upper()
                if low.startswith("META-INF/") and (low.endswith(".SF") or low.endswith(".RSA")
                                                    or low.endswith(".DSA") or low.endswith(".MF")):
                    continue
                if gadget and nm in (GADGET_LIB, GADGET_CFG, GADGET_JS):
                    continue          # ban cu cua gadget -> thay bang bundle cua tool
                if lite and is_lite_skip(nm):
                    removed += 1
                    saved += it.compress_size
                    continue
                if nm == MANIFEST_NAME:
                    raw = zin.read(nm)
                    data, _old = rewrite_manifest(raw, new_pkg, new_label, force_sdk)
                    if gadget:
                        data, nprov = inject_gadget_boot(data, new_pkg)
                        added += nprov
                elif has_icon and nm in ICON_TARGETS:
                    data = icon_bytes or BLANK_PNG
                elif has_icon and nm in ICON_FOREGROUND_TARGETS:
                    data = BLANK_PNG
                else:
                    data = None

                zi = zipfile.ZipInfo(it.filename, date_time=it.date_time)
                zi.compress_type = it.compress_type
                zi.external_attr = it.external_attr
                zi.internal_attr = it.internal_attr
                zi.create_system = it.create_system
                if nm.endswith(".arsc"):
                    zi.compress_type = zipfile.ZIP_STORED
                if data is not None:
                    zout.writestr(zi, data)
                else:
                    with zin.open(it) as fsrc, zout.open(zi, "w") as fdst:
                        shutil.copyfileobj(fsrc, fdst, 1024 * 512)

            if gadget:
                so, dex, js, cfg = gadget
                now = time.localtime()[:6]
                extra = [(GADGET_LIB, so, zipfile.ZIP_STORED),
                         (GADGET_CFG, cfg, zipfile.ZIP_DEFLATED),
                         (GADGET_JS, js, zipfile.ZIP_DEFLATED)]
                if new_dex not in names:
                    extra.append((new_dex, dex, zipfile.ZIP_DEFLATED))
                for nm, blob, comp in extra:
                    zi = zipfile.ZipInfo(nm, date_time=now)
                    zi.compress_type = comp
                    zout.writestr(zi, blob)
    return removed, saved, added


def verify(apk, expect_pkg, expect_label, same=False):
    with zipfile.ZipFile(apk) as z:
        raw = z.read(MANIFEST_NAME)
        names = set(z.namelist())
        if same:
            if GADGET_LIB not in names:
                return False, "THIEU libgadget", expect_pkg
            try:
                if BOOT_CLASS not in AXML(raw).strings:
                    return False, "THIEU provider boot", expect_pkg
            except Exception:
                return False, "manifest hong", expect_pkg
    ax = AXML(raw)
    info = manifest_info(ax)
    ok_pkg = info["package"] == expect_pkg
    label = None
    la = info["label_attr"]
    if la:
        raw_idx = la[1]
        if raw_idx != 0xFFFFFFFF and raw_idx < len(ax.strings):
            label = ax.strings[raw_idx]
    return ok_pkg, label, info["package"]


# -------------------------------------------------------------- hook -----
HOOK_JS = r"""// same-HWID hook  (chay bang frida-server tren cloud phone)
// frida -U -f __PKG__ -l hook_same_hwid.js
var FIX_ID = "__ID__";
var FIX_SERIAL = "__SER__";

function hookAll() {
  try {
    var SS = Java.use('android.provider.Settings$Secure');
    SS.getString.overload('android.content.ContentResolver', 'java.lang.String')
      .implementation = function (cr, name) {
        if (name === 'android_id') return FIX_ID;
        return this.getString(cr, name);
      };
    SS.getStringForUser.overload('android.content.ContentResolver', 'java.lang.String', 'int')
      .implementation = function (cr, name, uid) {
        if (name === 'android_id') return FIX_ID;
        return this.getStringForUser(cr, name, uid);
      };
  } catch (e) {}

  try {
    var B = Java.use('android.os.Build');
    try { B.SERIAL.value = FIX_SERIAL; } catch (e) {}
    try { B.getSerial.overload().implementation = function () { return FIX_SERIAL; }; } catch (e) {}
  } catch (e) {}

  try {
    var SP = Java.use('android.os.SystemProperties');
    try {
      SP.get.overload('java.lang.String').implementation = function (k) {
        if (k === 'ro.serialno' || k === 'ro.boot.serialno') return FIX_SERIAL;
        return this.get(k);
      };
    } catch (e) {}
  } catch (e) {}
}

Java.perform(hookAll);
"""


GADGET_JS_SRC = r"""// Zaka clone - same HWID hook (nhung san trong APK)
var FIX_ID = "__ID__";
var FIX_SER = "__SER__";

function hookJava() {
  try {
    var SS = Java.use('android.provider.Settings$Secure');
    SS.getString.overload('android.content.ContentResolver', 'java.lang.String')
      .implementation = function (cr, name) {
        if (name === 'android_id') return FIX_ID;
        return this.getString(cr, name);
      };
    SS.getStringForUser.overload('android.content.ContentResolver', 'java.lang.String', 'int')
      .implementation = function (cr, name, uid) {
        if (name === 'android_id') return FIX_ID;
        return this.getStringForUser(cr, name, uid);
      };
  } catch (e) {}
  try {
    var B = Java.use('android.os.Build');
    try { B.SERIAL.value = FIX_SER; } catch (e) {}
    try {
      B.getSerial.overload().implementation = function () { return FIX_SER; };
    } catch (e) {}
  } catch (e) {}
  try {
    var SP = Java.use('android.os.SystemProperties');
    SP.get.overload('java.lang.String').implementation = function (k) {
      if (k === 'ro.serialno' || k === 'ro.boot.serialno') return FIX_SER;
      return this.get(k);
    };
  } catch (e) {}
}

function hookNative() {
  try {
    var p = Module.findExportByName('libc.so', '__system_property_get');
    if (!p) return;
    Interceptor.attach(p, {
      onEnter: function (a) {
        try { this.k = a[0].readCString(); } catch (e) { this.k = ''; }
        this.buf = a[1];
      },
      onLeave: function (ret) {
        if (this.k === 'ro.serialno' || this.k === 'ro.boot.serialno') {
          try {
            this.buf.writeUtf8String(FIX_SER);
            ret.replace(FIX_SER.length);
          } catch (e) {}
        }
      }
    });
  } catch (e) {}
}

hookNative();
Java.perform(hookJava);
"""

GADGET_CFG_SRC = ('{\n  "interaction": {\n    "type": "script",\n'
                  '    "path": "libhook.js.so",\n    "on_change": "reload"\n  }\n}\n')


def load_gadget(fix_id, fix_ser):
    """Doc bundle -> (libgadget.so, boot.dex, hook.js, config.so)."""
    if not (GADGET_SO_XZ.exists() and BOOT_DEX.exists()):
        return None
    import lzma
    so = lzma.decompress(GADGET_SO_XZ.read_bytes())
    js = GADGET_JS_SRC.replace("__ID__", fix_id).replace("__SER__", fix_ser).encode("utf-8")
    return so, BOOT_DEX.read_bytes(), js, GADGET_CFG_SRC.encode("utf-8")


# -------------------------------------------------------------- menu -----
def clear():
    os.system("clear 2>/dev/null || cls 2>/dev/null")


def find_base():
    if not CLONER.exists():
        return None
    apks = [p for p in CLONER.glob("*.apk") if p.is_file()]
    if not apks:
        return None
    apks.sort(key=lambda p: p.stat().st_size, reverse=True)
    return apks[0]


def human(n):
    return "%.1f MB" % (n / 1024 / 1024)


def main():
    CLONER.mkdir(exist_ok=True)
    OUTPUT.mkdir(exist_ok=True)

    cfg = {"qty": 5, "name": "Delta Clone", "same": False, "lite": False}

    while True:
        clear()
        base = find_base()
        print("=" * 46)
        print("   DELTA CLONE TOOL  -  Termux")
        print("=" * 46)
        print("Thu muc :", CLONER)
        if base:
            print("APK goc :", base.name, "(%s)" % human(base.stat().st_size))
        else:
            print("APK goc : (chua co)")
        print("-" * 46)
        print("  1 - So luong clone        : %d" % cfg["qty"])
        print("  2 - Ten app               : %s" % cfg["name"])
        print("  3 - Same HWID (nhung vao APK): %s" % ("BAT" if cfg["same"] else "TAT"))
        print("  4 - Lite                  : %s" % ("BAT" if cfg["lite"] else "TAT"))
        print("  5 - BAT DAU TAO")
        print("  6 - Thoat")
        print("-" * 46)
        if not base:
            print(">> Hay copy 1 file .apk goc vao:")
            print("   %s" % CLONER)
            print("   roi mo lai tool (hoac an r de tai lai).")
        print("  0 - Quay lai / Huy")
        try:
            c = input("\nChon: ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            return 0

        if c in ("0", "6"):
            return 0
        elif c == "r":
            continue
        elif c == "1":
            try:
                n = int(input("Nhap so luong clone (1-50): ").strip())
                cfg["qty"] = max(1, min(50, n))
            except Exception:
                print("Sai so, bo qua.")
                time.sleep(1)
        elif c == "2":
            v = input("Nhap ten app: ").strip()
            if v:
                cfg["name"] = v
        elif c == "3":
            cfg["same"] = not cfg["same"]
        elif c == "4":
            cfg["lite"] = not cfg["lite"]
        elif c == "5":
            if not base:
                print("\nChua co APK goc trong cloner/. Copy vao roi thu lai.")
                input("Enter...")
                continue
            ok = run_batch(base, cfg)
            if ok:
                input("\nEnter de ve menu...")
    return 0



def self_check(outdir, base_pkg):
    """Kiem tra lai toan bo file vua tao."""
    print("\n" + "-" * 46)
    print(" TU KIEM TRA LAI")
    print("-" * 46)
    good = 0
    apks = sorted(outdir.glob("*.apk"))
    seen = set()
    for apk in apks:
        problems = []
        try:
            with zipfile.ZipFile(apk) as z:
                bad = z.testzip()
                if bad:
                    problems.append("zip hong: " + bad)
                names = set(z.namelist())
                if MANIFEST_NAME not in names:
                    problems.append("thieu AndroidManifest.xml")
                if "META-INF/CERT.RSA" not in names or "META-INF/MANIFEST.MF" not in names:
                    problems.append("thieu chu ky")
                raw = z.read(MANIFEST_NAME)
            ax = AXML(raw)
            info = manifest_info(ax)
            pkg = info["package"]
            if not pkg:
                problems.append("khong doc duoc package")
            elif pkg == base_pkg:
                problems.append("package chua doi")
            elif pkg in seen:
                problems.append("package trung")
            else:
                seen.add(pkg)
            la = info["label_attr"]
            label = None
            if la and la[1] != 0xFFFFFFFF and la[1] < len(ax.strings):
                label = ax.strings[la[1]]
            if not any(s.startswith("lib/") for s in names):
                problems.append("thieu thu vien native")
        except Exception as e:
            problems.append("loi doc: %s" % e)
            label = None
        if problems:
            print("  [!] %-34s %s" % (apk.name, "; ".join(problems)))
        else:
            print("  [ok] %-33s %-20s ten: %s" % (apk.name, pkg, label))
            good += 1
    print("-" * 46)
    print(" Ket qua: %d/%d file dat" % (good, len(apks)))
    return good == len(apks) and len(apks) > 0


def run_batch(base, cfg):
    clear()
    print("=" * 46)
    print(" BAT DAU TAO %d BAN CLONE" % cfg["qty"])
    print("=" * 46)
    print(" Ten app :", cfg["name"])
    print(" Same HWID:", "BAT" if cfg["same"] else "TAT")
    print(" Lite     :", "BAT" if cfg["lite"] else "TAT")
    print("-" * 46)

    need = base.stat().st_size * cfg["qty"]
    free = shutil.disk_usage(str(OUTPUT)).free
    if need > free * 0.95:
        print("\n KHONG DU BO NHO: can ~%s, con trong %s" % (human(need), human(free)))
        print(" Hay giam so luong hoac xoa bot file trong cloner/output.")
        return False

    # base da qua App Cloner chua?
    try:
        with zipfile.ZipFile(base) as _z:
            _raw = _z.read(MANIFEST_NAME)
        _ax = AXML(_raw)
        _has_ac = any("applisto" in x for x in _ax.strings)
    except Exception:
        _has_ac = False
    if not _has_ac:
        print(" [!] Base nay chua qua App Cloner (la APK goc).")
        print("     Ban clone van tao binh thuong, nhung neu tren cloud phone bi crash")
        print("     ngay khi mo thi hay dung 1 file clone cua ZM lam base.")

    icon = CLONER / "icon.png"
    icon_bytes = icon.read_bytes() if icon.exists() else None
    if icon_bytes:
        print(" Icon     : cloner/icon.png")

    ts = time.strftime("%Y%m%d_%H%M%S")
    outdir = OUTPUT / ("batch_" + ts)
    outdir.mkdir(parents=True, exist_ok=True)

    force_sdk = 28
    print(" Ky       : v1 (openssl)  |  targetSdk ha xuong 28 de Android 11+ cai duoc")

    idfile = CLONER / "same_id.txt"
    if idfile.exists():
        parts = idfile.read_text(encoding="utf-8", errors="replace").split()
        same_id = parts[0] if parts else "ZakaSame01"
        same_ser = parts[1] if len(parts) > 1 else "006b274e"
    else:
        same_id = "Zaka" + "".join(random.choice(string.ascii_uppercase + string.digits)
                                   for _ in range(8))
        same_ser = "".join(random.choice("0123456789abcdef") for _ in range(8))
        try:
            idfile.write_text("%s %s\n" % (same_id, same_ser), encoding="utf-8")
        except Exception:
            pass

    gadget = None
    if cfg["same"]:
        try:
            gadget = load_gadget(same_id, same_ser)
        except Exception as e:
            gadget = None
            print(" [!] Khong doc duoc bundle gadget: %s" % e)
        if gadget is None:
            print(" [!] Thieu gadget/libgadget.so.xz hoac gadget/boot.dex")
            print("     -> Same HWID khong nhung duoc vao APK.")
        else:
            print(" Same HWID: nhung gadget | ID = %s | serial = %s" % (same_id, same_ser))

    used = set()
    results = []
    t0 = time.time()
    for i in range(1, cfg["qty"] + 1):
        pkg = make_pkg(used)
        safe = re.sub(r"[^A-Za-z0-9_.-]+", "_", cfg["name"]).strip("_") or "Clone"
        dst = outdir / ("%s_%02d.apk" % (safe, i))
        print("\n[%d/%d] %s  ->  %s" % (i, cfg["qty"], pkg, dst.name))
        try:
            t1 = time.time()
            removed, saved, nprov = build_one(base, dst, pkg, cfg["name"], cfg["lite"],
                                              force_sdk, icon_bytes, gadget)
            sign_apk(dst)

            ok_pkg, label, got = verify(dst, pkg, cfg["name"], gadget is not None)
            size = dst.stat().st_size
            note = ""
            if cfg["lite"]:
                note = " | bo %d file (~%s)" % (removed, human(saved))
            if gadget:
                note += " | same-HWID: %d provider" % nprov
            print("        OK  %s  %s%s" % (human(size), "package ok" if ok_pkg else "PACKAGE SAI!", note))
            print("        ten hien thi: %s" % label)
            print("        xong sau %.1fs" % (time.time() - t1))
            results.append((i, pkg, dst.name, size, ok_pkg))
        except Exception as e:
            print("        LOI: %s" % e)
            results.append((i, pkg, dst.name, 0, False))
            if os.environ.get("CLONE_DEBUG"):
                traceback.print_exc()

    if cfg["same"]:
        hook = outdir / "hook_same_hwid.js"
        hook.write_text(HOOK_JS.replace("__PKG__", results[0][1] if results else "com.x.y")
                        .replace("__ID__", same_id).replace("__SER__", same_ser),
                        encoding="utf-8")
        print("\n[Hook same-HWID] " + hook.name)

    print("\n" + "=" * 46)
    okn = sum(1 for r in results if r[4])
    print(" XONG: %d/%d ban" % (okn, len(results)))
    print(" Tong thoi gian: %.0fs" % (time.time() - t0))
    print(" Thu muc: %s" % outdir)
    print("=" * 46)
    for (i, pkg, name, size, ok) in results:
        print("  %02d  %-28s %-22s %s" % (i, name, pkg, human(size) if size else "LOI"))
    if cfg["same"]:
        if gadget:
            print("\n Same HWID: DA NHUNG vao tung APK (gadget + hook).")
            print("   ID  = %s" % same_id)
            print("   Serial = %s" % same_ser)
            print("   -> 10 ban tren may nao cung bao cung 1 HWID.")
            print("   Doi ID: sua file cloner/same_id.txt roi tao lai.")
        else:
            print("\n Same HWID: chua nhung duoc (thieu bundle).")
        print(" Du phong (may root): hook_same_hwid.js + frida-server")
    try:
        with zipfile.ZipFile(base) as _z:
            _base_pkg = manifest_info(AXML(_z.read(MANIFEST_NAME)))["package"]
    except Exception:
        _base_pkg = ""
    self_check(outdir, _base_pkg)

    print("\n Tai thu muc: %s" % outdir)
    return okn > 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nDa huy.")
        sys.exit(0)
