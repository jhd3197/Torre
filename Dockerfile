# syntax=docker/dockerfile:1.7

# Pinned, optional chess move predictor for large indexed downloads.
FROM rust:1.90-slim-bookworm AS jdm
WORKDIR /codec
ADD --checksum=sha256:4e3bd212c3ce9f1e1aa0042aaa02f17337a7fc09fda273a01b080f514e3a3dbf \
    https://codeload.github.com/jhd3197/JDM/tar.gz/366893641b958b01b3738924a42703a2d178da9b /tmp/jdm.tar.gz
RUN tar -xzf /tmp/jdm.tar.gz --strip-components=1 \
    && cargo build --release --locked

FROM node:22-bookworm-slim AS web
WORKDIR /src
COPY web/package.json web/package-lock.json web/
RUN npm ci --prefix web --no-audit --no-fund
COPY web/ web/
COPY torre/ torre/
RUN apt-get update && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/*
ADD --checksum=sha256:fc49eea1e09ac7be3b132389a0475d99926c63441d67ec31da05818e5457cbe1 \
    https://github.com/jhd3197/Torre/releases/download/art-2026-12-25/art-built.zip /tmp/art-built.zip
RUN unzip -q /tmp/art-built.zip -d web/public \
    && test -f web/public/art/logo/app-icon-64.png \
    && npm --prefix web run build

# Stockfish 19, the same pinned build the desktop app carries (desktop/scripts/build_runtime.py). It
# picks the fastest instructions the processor has; Debian's package is built for none of them.
FROM debian:bookworm-slim AS engine-amd64
ADD --checksum=sha256:9defc0d4e55d49c65a6d042f3e571a39fcea499ade6dbe741b53b8c65e03611f \
    https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-linux-x86-64-universal.tar.gz /tmp/stockfish.tar.gz
RUN mkdir /opt/stockfish && cd /opt/stockfish \
    && tar -xzf /tmp/stockfish.tar.gz --strip-components=1 --no-same-owner \
        stockfish/stockfish-linux-x86-64-universal stockfish/Copying.txt stockfish/AUTHORS \
    && mv stockfish-linux-x86-64-universal stockfish

FROM debian:bookworm-slim AS engine-arm64
RUN apt-get update && apt-get install -y --no-install-recommends stockfish \
    && mkdir /opt/stockfish && cp /usr/games/stockfish /opt/stockfish/stockfish \
    && cp /usr/share/doc/stockfish/copyright /opt/stockfish/Copying.txt

FROM engine-${TARGETARCH} AS engine

FROM python:3.12-slim-bookworm
COPY --from=engine /opt/stockfish /opt/stockfish
COPY --from=jdm /codec/jdm.py /codec/indexed.py /codec/LICENSE /opt/jdm/
COPY --from=jdm /codec/target/release/jdm /opt/jdm/target/release/jdm
ENV TORRE_JDM=/opt/jdm/jdm.py
ARG TORRE_VERSION=""
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY LICENSE ./
COPY torre/ torre/
RUN if [ -n "$TORRE_VERSION" ]; then \
      sed -i "s/^__version__ = .*/__version__ = '$TORRE_VERSION'/" torre/__init__.py; \
    fi
COPY --from=web /src/torre/ui torre/ui/
LABEL org.opencontainers.image.source="https://github.com/jhd3197/Torre" \
      org.opencontainers.image.licenses="GPL-3.0-only"
ENV STOCKFISH_PATH=/opt/stockfish/stockfish \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
RUN useradd --create-home --uid 10001 torre \
    && mkdir /data && chown torre:torre /data
USER torre
VOLUME /data
EXPOSE 1886
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:1886/', timeout=3)"
CMD ["python", "-m", "torre.server.studio", "--host", "0.0.0.0", "--port", "1886", "--data-dir", "/data"]
