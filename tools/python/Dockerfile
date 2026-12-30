FROM python:3.13-slim-trixie
WORKDIR /bridge
COPY requirements.txt ./
RUN apt-get update && apt-get install -y --no-install-recommends default-jre-headless libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && python -m pip install --no-cache-dir -r requirements.txt
COPY oil_pixels_bridge.py ./
ENV JAVA_HOME=/usr/lib/jvm/default-java MPLCONFIGDIR=/tmp/mpl OPENBLAS_NUM_THREADS=1
USER 65534:65534
ENTRYPOINT ["python", "-B", "oil_pixels_bridge.py", "--trusted-dir", "/data"]
