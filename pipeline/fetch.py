"""HTTP for the pipeline: one User-Agent, redirects rejected, size-capped reads.

A redirect is never followed: EPA's workbook URL is fixed, and a feed token must not be
forwarded to another host. Standard library only.
"""

import urllib.request

USER_AGENT = 'CPN-Seed-Treatment-Catalog/1.0'
MIB = 1024 * 1024
# The EPA workbook is ~100 MB and growing; a provider feed is a JSON export.
WORKBOOK_MAX_BYTES = 300 * MIB
FEED_MAX_BYTES = 100 * MIB


def open_url(url, *, redirect_message, method=None, headers=None, timeout=90):
    """Open `url` with the pipeline's User-Agent; a redirect raises ValueError(redirect_message)."""

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            raise ValueError(redirect_message)

    request = urllib.request.Request(
        url, method=method, headers={'User-Agent': USER_AGENT, **(headers or {})}
    )
    return urllib.request.build_opener(NoRedirect).open(request, timeout=timeout)


def read_capped(response, limit, what, out=None):
    """Read a response in chunks, failing once it passes `limit` bytes. With `out`, the
    chunks are written there and the byte count returned; otherwise the bytes."""
    total = 0
    chunks = []
    while chunk := response.read(MIB):
        total += len(chunk)
        if total > limit:
            raise ValueError(f'{what} exceeds {limit // MIB} MiB download limit')
        if out is None:
            chunks.append(chunk)
        else:
            out.write(chunk)
    return total if out is not None else b''.join(chunks)
