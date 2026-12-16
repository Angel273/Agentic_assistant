FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci
COPY index.html tsconfig.json style.css wave.js ./
COPY src ./src
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export PIP_CERT=/run/secrets/ca; fi; pip install --no-cache-dir -r requirements.txt && useradd -m lumen && mkdir /data && chown lumen /data
COPY --from=build /app/dist ./dist
COPY --chown=lumen:lumen server ./server
ENV LUMEN_DATA=/data
USER lumen
CMD ["sh","-c","exec uvicorn server.app:app --host 0.0.0.0 --port ${PORT:-3100}"]
