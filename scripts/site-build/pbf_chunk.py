"""Cut a .osm.pbf into blob-aligned chunks, so each piece can be processed inside a short call.

A 258 MB extract does not finish a node pass inside the call limit on a small machine. A PBF file is
just a sequence of length-prefixed blobs, so cutting it at a blob boundary leaves every piece a valid
PBF file that pyosmium reads normally.

Usage: python3 scripts/site-build/pbf_chunk.py /path/extract.osm.pbf /tmp/chunks 50
"""
import os, struct, sys


def varint(buf, i):
    shift = 0
    val = 0
    while True:
        b = buf[i]
        i += 1
        val |= (b & 0x7F) << shift
        if not b & 0x80:
            return val, i
        shift += 7


def blob_datasize(header):
    """Field 3 of BlobHeader is the blob's byte length."""
    i = 0
    while i < len(header):
        key, i = varint(header, i)
        field, wire = key >> 3, key & 7
        if wire == 2:
            ln, i = varint(header, i)
            i += ln
        elif wire == 0:
            val, i = varint(header, i)
            if field == 3:
                return val
        else:
            raise ValueError('unexpected wire type %d' % wire)
    raise ValueError('no datasize in blob header')


def main(path, outdir, mb):
    os.makedirs(outdir, exist_ok=True)
    limit = int(mb) * 1024 * 1024
    size = os.path.getsize(path)
    out = []
    with open(path, 'rb') as f:
        head = f.read(4)
        hlen = struct.unpack('>I', head)[0]
        header = f.read(hlen)
        dsize = blob_datasize(header)
        header_blob = head + header + f.read(dsize)
        part = 0
        written = len(header_blob)
        fh = open(os.path.join(outdir, 'part-%03d.osm.pbf' % part), 'wb')
        fh.write(header_blob)
        out.append(fh.name)
        while f.tell() < size:
            head = f.read(4)
            if len(head) < 4:
                break
            hlen = struct.unpack('>I', head)[0]
            header = f.read(hlen)
            dsize = blob_datasize(header)
            blob = f.read(dsize)
            fh.write(head + header + blob)
            written += 4 + hlen + dsize
            if written >= limit:
                fh.close()
                part += 1
                written = 0
                fh = open(os.path.join(outdir, 'part-%03d.osm.pbf' % part), 'wb')
                fh.write(header_blob)
                out.append(fh.name)
        fh.close()
    for p in out:
        print(os.path.basename(p), round(os.path.getsize(p) / 1e6, 1), 'MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
